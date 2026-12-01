import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createOpenClawGateway } from '../src/openclaw-gateway.mjs';
import { prospect } from '../src/prospect.mjs';
import { relationshipModelError } from '../src/relationship.mjs';

async function fixture(t, fetcher, options = {}) {
  const state = await mkdtemp(join(tmpdir(), 'sales-gateway-test-'));
  await writeFile(join(state, 'openclaw.json'), JSON.stringify({
    gateway: { mode: 'local', bind: 'loopback', port: 19181, auth: { mode: 'token', token: 'test-token' },
      http: { endpoints: { chatCompletions: { enabled: true } } } },
    agents: { defaults: { timeoutSeconds: 90 } }
  }));
  const gateway = createOpenClawGateway({
    SALES_OPENCLAW_ENTRY: process.execPath, SALES_OPENCLAW_STATE_DIR: state
  }, { fetcher, launch: () => assert.fail('não deve iniciar outro Gateway'), ...options });
  t.after(async () => {
    gateway.close();
    await rm(state, { recursive: true, force: true });
  });
  return gateway;
}

test('Gateway indisponível bloqueia a rodada antes de tocar no banco ou no modelo', async t => {
  const routes = [];
  const gateway = await fixture(t, async (url, options) => {
    routes.push([new URL(url).pathname, options.method]);
    return Response.json({ failing: ['startup-sidecars'], agentDatabases: [
      { agentId: 'sales-research', code: 'agent-database-inspection-pending' }
    ] }, { status: 503 });
  }, { startupMs: 0 });
  await assert.rejects(prospect(null, gateway), /Nenhuma pesquisa foi enviada.*startup-sidecars.*agent-database-inspection-pending/);
  assert.deepEqual(routes, [['/readyz', undefined]]);
});

test('Gateway reutiliza o serviço pronto e separa o prazo da inferência', async t => {
  const routes = [];
  const gateway = await fixture(t, (url, options) => {
    const target = new URL(url);
    assert.equal(target.hostname, '127.0.0.1');
    assert.equal(options.headers.authorization, 'Bearer test-token');
    assert.equal(options.redirect, 'error');
    routes.push(target.pathname);
    if (target.pathname === '/readyz') return new Response(null);
    if (target.pathname === '/v1/models') return Response.json({ data: [{ id: 'openclaw/sales-research' }] });
    assert.equal(options.method, 'POST');
    assert.equal(JSON.parse(options.body).model, 'openclaw/sales-research');
    return new Promise((_, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
  }, { turnMs: 5 });
  const hold = setTimeout(() => {}, 100);
  try {
    await assert.rejects(gateway.complete('Pesquisa fictícia', 'run-1'), { code: 'provider_timeout' });
  } finally {
    clearTimeout(hold);
  }
  assert.deepEqual(routes, ['/readyz', '/v1/models', '/v1/chat/completions']);
});

test('aquecimento concorrente inicia um Gateway e encerra somente o processo iniciado pelo Copilot', async t => {
  const child = new EventEmitter();
  let launches = 0;
  let stops = 0;
  child.kill = () => { stops++; child.emit('exit', 0); };
  const gateway = await fixture(t, async url => {
    if (!launches) throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    if (url.endsWith('/readyz')) return new Response(null);
    assert.ok(url.endsWith('/v1/models'));
    return Response.json({ data: [{ id: 'openclaw/sales-research' }] });
  }, {
    launch: (_file, args, options) => {
      assert.deepEqual(args.slice(-2), ['gateway', 'run']);
      assert.equal(options.env.OPENCLAW_NO_RESPAWN, '1');
      launches++;
      return child;
    }
  });
  await Promise.all([gateway.ready(), gateway.ready()]);
  assert.equal(launches, 1);
  gateway.close();
  assert.equal(stops, 1);
});

test('falha de autenticação identifica o login do agente de relacionamento', async t => {
  const agent = 'sales-relationship';
  const gateway = await fixture(t, async (url, options) => {
    if (url.endsWith('/readyz')) return new Response(null);
    if (url.endsWith('/v1/models')) return Response.json({ data: [{ id: `openclaw/${agent}` }] });
    assert.equal(JSON.parse(options.body).model, `openclaw/${agent}`);
    return Response.json({ error: { message: 'No route-compatible authentication source is configured for openai.' } }, { status: 401 });
  });
  await assert.rejects(gateway.complete('Mensagem fictícia', 'run-1', {}, agent), error => {
    assert.equal(error.code, 'provider_auth');
    assert.match(relationshipModelError(error, agent).message, /--method oauth --agent sales-relationship/);
    return true;
  });
});
