import { spawn } from 'node:child_process';
import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { InputError, requireInput } from './input.mjs';
import { openClawProcess, parseAgentJson } from './research.mjs';

export class GatewayError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

export function createOpenClawGateway(env, {
  fetcher = fetch, launch = spawn, startupMs = 180_000, turnMs = 105_000
} = {}) {
  const launcher = openClawProcess(env);
  const state = launcher.env.OPENCLAW_STATE_DIR;
  const shutdown = new AbortController();
  const defaultAgent = env.SALES_OPENCLAW_AGENT || 'sales-research';
  let child;
  let pending;
  let startupAttempted = false;

  async function configuration() {
    let config;
    try {
      config = JSON.parse(await readFile(launcher.env.OPENCLAW_CONFIG_PATH, 'utf8'));
    } catch {
      throw new InputError('Não consegui ler a configuração do Gateway local do OpenClaw.');
    }
    const gateway = config?.gateway;
    requireInput(gateway?.bind === 'loopback' && gateway.mode === 'local' &&
      Number.isInteger(gateway.port) && gateway.port >= 1024 && gateway.port <= 65535 &&
      gateway.auth?.mode === 'token' && typeof gateway.auth.token === 'string' && gateway.auth.token.trim() &&
      gateway.http?.endpoints?.chatCompletions?.enabled === true,
    'Configure o Gateway local em loopback com token e chatCompletions habilitado.');
    const turnTimeout = config.agents?.defaults?.timeoutSeconds;
    requireInput(Number.isInteger(turnTimeout) && turnTimeout > 0 && turnTimeout <= 90,
      'Aplique a configuração de prazo do Gateway do Copilot.');
    return { url: `http://127.0.0.1:${gateway.port}`, headers: { authorization: `Bearer ${gateway.auth.token}` } };
  }

  async function request(config, route, ms, options = {}) {
    return fetcher(config.url + route, {
      ...options, redirect: 'error', headers: { ...config.headers, ...options.headers },
      signal: AbortSignal.any([shutdown.signal, AbortSignal.timeout(ms)])
    });
  }

  async function probe(config, agent) {
    try {
      const health = await request(config, '/readyz', 1800);
      await health.body?.cancel();
      if (health.status === 503) return 'starting';
      if (!health.ok) throw new InputError(`Gateway respondeu HTTP ${health.status} na checagem de prontidão.`);
      const response = await request(config, '/v1/models', 1800);
      if (!response.ok) {
        await response.body?.cancel();
        throw new InputError(`Gateway respondeu HTTP ${response.status} ao validar a configuração local.`);
      }
      const { data } = await response.json();
      requireInput(Array.isArray(data) && data.some(item => item.id === `openclaw/${agent}`),
        'O agente selecionado não aparece no Gateway local.');
      return 'ready';
    } catch (error) {
      if (error instanceof InputError) throw error;
      if (error.cause?.code === 'ECONNREFUSED') return 'offline';
      if (error.name === 'TimeoutError') return 'starting';
      throw new InputError('Falha ao verificar o Gateway local do OpenClaw.');
    }
  }

  async function startAndWait(agent) {
    const config = await configuration();
    const initial = await probe(config, agent);
    if (initial === 'ready') return config;
    let exited = false;
    if (initial === 'offline' && !child) {
      requireInput(!startupAttempted, 'O Gateway saiu. Confira copilot-gateway.log e reinicie o Copilot.');
      startupAttempted = true;
      const log = await open(join(state, 'copilot-gateway.log'), 'a');
      try {
        shutdown.signal.throwIfAborted();
        child = launch(launcher.file, [...launcher.args, 'gateway', 'run'], {
          env: { ...launcher.env, OPENCLAW_NO_RESPAWN: '1' }, cwd: state,
          stdio: ['ignore', log.fd, log.fd], windowsHide: true
        });
        const owned = child;
        const release = () => {
          exited = true;
          if (child === owned) child = undefined;
        };
        child.once('error', release);
        child.once('exit', release);
      } finally {
        await log.close();
      }
    }
    const deadline = Date.now() + startupMs;
    while (!shutdown.signal.aborted && Date.now() < deadline) {
      const result = await probe(config, agent);
      if (result === 'ready') return config;
      if (exited && result === 'offline') break;
      await sleep(1500, null, { signal: shutdown.signal });
    }
    child?.kill();
    throw new InputError('O Gateway não ficou pronto. Nenhuma pesquisa foi enviada. Veja copilot-gateway.log.');
  }

  function ready(agent = defaultAgent) {
    requireInput(/^[a-z0-9-]+$/i.test(agent), 'Informe um ID de agente válido.');
    if (!pending) pending = startAndWait(agent).finally(() => { pending = undefined; });
    return pending;
  }

  return {
    ready,
    async complete(prompt, runId, _env, agent = defaultAgent) {
      const config = await ready(agent);
      let response;
      let body;
      try {
        response = await request(config, '/v1/chat/completions', turnMs, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: `openclaw/${agent}`, user: `sales-${runId}`, messages: [{ role: 'user', content: prompt }] })
        });
        body = await response.json();
      } catch (error) {
        if (error.name === 'TimeoutError') throw new GatewayError('provider_timeout');
        if (shutdown.signal.aborted) throw new GatewayError('provider_cancelled');
        if (response?.ok) throw new GatewayError('invalid_response');
        throw new GatewayError('gateway_transport');
      }
      if (!response.ok || body?.error) {
        const message = String(body?.error?.message ?? '');
        if (response.status === 429 || /quota|rate.limit|usage.limit/i.test(message)) throw new GatewayError('quota');
        if (/timed?\s*out|timeout/i.test(message)) throw new GatewayError('provider_timeout');
        if (/auth|credential|api.key|sign.in/i.test(message) || [401, 403].includes(response.status)) {
          throw new GatewayError('provider_auth');
        }
        throw new GatewayError('provider_http_error');
      }
      const text = body?.choices?.[0]?.message?.content;
      requireInput(typeof text === 'string' && text.length <= 512_000, 'Resposta do Gateway fora do contrato.');
      return parseAgentJson(text);
    },
    close() {
      shutdown.abort();
      child?.kill();
    }
  };
}
