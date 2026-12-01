import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { command } from '../src/crm.mjs';
import { database, migrate, row, transaction } from '../src/db.mjs';
import { acceptDiscordCommand, discordSettings } from '../src/discord.mjs';
import { businessUrl, instant, localDay } from '../src/input.mjs';
import { prospect } from '../src/prospect.mjs';
import { createCampaign, importResearch, parseAgentJson, research, runOpenClaw } from '../src/research.mjs';
import { draftMessage, interpretationText, processInterpretation, queueInterpretation } from '../src/relationship.mjs';
import { acceptUpdate, telegramApi } from '../src/telegram.mjs';
import { deliverOne, enqueue, queueReminders } from '../src/outbox.mjs';
import { scheduleTick } from '../src/worker.mjs';

test('datas precisam de calendário válido e fuso, URLs precisam de HTTPS público', () => {
  assert.equal(instant('2026-12-05T09:00-03:00'), '2026-12-05T12:00:00.000Z');
  assert.equal(localDay(new Date('2026-12-05T02:59:00Z')), '2026-12-04');
  for (const value of ['sexta', '2026-12-05T09:00', '2026-02-30T09:00Z', '2026-12-05T24:00Z']) {
    assert.throws(() => instant(value));
  }
  for (const url of ['https://127.0.0.1/', 'https://[::1]/', 'https://admin.local/', 'https://a.example.com:8080/', 'http://example.com/']) {
    assert.throws(() => businessUrl(url));
  }
});

test('bot envia apenas ao operador e saneia falhas de transporte', async () => {
  const settings = { token: '989:token-secreto', owner: '123' };
  const api = telegramApi(settings, async (url, init) => {
    assert.equal(new URL(url).hostname, 'api.telegram.org');
    assert.equal(JSON.parse(init.body).chat_id, settings.owner);
    assert.equal(init.redirect, 'error');
    return { json: async () => ({ ok: true, result: true }) };
  });
  assert.equal(await api.send('Lembrete'), true);
  const failed = telegramApi(settings, async () => { throw new Error(settings.token); });
  await assert.rejects(failed.poll(), { message: 'telegram_network_error' });
});

test('runner interpreta o envelope JSON do OpenClaw sem passar credenciais do CRM', async () => {
  const entry = new URL('./fixtures/openclaw.mjs', import.meta.url);
  const { fileURLToPath } = await import('node:url');
  const output = await runOpenClaw('Pesquisa fictícia', randomUUID(), {
    ...process.env, SALES_OPENCLAW_ENTRY: fileURLToPath(entry), SALES_TELEGRAM_TOKEN: 'not-for-agent'
  });
  assert.deepEqual(output, { candidates: [] });
});

test('lê o JSON mesmo quando a busca hospedada anexa os links citados', () => {
  const json = '{"companies":[{"name":"Empresa"}]}';
  assert.deepEqual(parseAgentJson(json + '\n\n[Empresa](https://empresa.example/) [Home \\-](https://home.example/)'),
    { companies: [{ name: 'Empresa' }] });
  assert.throws(() => parseAgentJson(json + '\n\nOutra resposta sem relação com as fontes.'), SyntaxError);
});

test('a análise não confirma datas ambíguas e trata possível opt-out antes de sugerir retorno', () => {
  const now = new Date('2026-11-30T16:00:00Z');
  assert.match(interpretationText('lead', { optOut: true }, now), /\/parar lead/);
  assert.match(interpretationText('lead', {
    summary: 'Pediu retorno na sexta', draft: 'Qual horário seria melhor?', requiresDateConfirmation: true, dueAt: 'sexta'
  }, now), /Confirme o dia e o horário/);
});

function discordInteraction(settings, overrides = {}) {
  return {
    isChatInputCommand: () => true,
    guildId: settings.guild,
    channelId: settings.channel,
    user: { id: settings.owner },
    channel: { type: 0, id: settings.channel, guildId: settings.guild, guild: { roles: { everyone: {} } },
      permissionsFor: () => ({ has: () => false }) },
    ...overrides
  };
}

test('Discord ignora outro usuário, outro canal e canal público antes de tocar no banco', async () => {
  const settings = discordSettings({ SALES_DISCORD_TOKEN: 'fixture', SALES_DISCORD_GUILD_ID: '100000000000000001',
    SALES_DISCORD_CHANNEL_ID: '100000000000000002', SALES_DISCORD_OWNER_ID: '100000000000000003' });
  assert.equal(await acceptDiscordCommand(null, discordInteraction(settings, { channelId: 'different' }), settings), false);
  assert.equal(await acceptDiscordCommand(null, discordInteraction(settings, { user: { id: 'different' } }), settings), false);
  const publicChannel = discordInteraction(settings);
  publicChannel.channel.permissionsFor = () => ({ has: () => true });
  assert.equal(await acceptDiscordCommand(null, publicChannel, settings), false);
});

test('Discord confirma /prospectar antes da busca e mostra o resultado ao operador', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const steps = [];
  const interaction = discordInteraction(settings, {
    commandName: 'prospectar',
    deferReply: async ({ flags }) => { assert.equal(flags, 64); steps.push('defer'); },
    editReply: async ({ content }) => { steps.push(content); }
  });
  await acceptDiscordCommand(null, interaction, settings, null, new Date(), async () => {
    steps.push('busca');
    return 'Uma oportunidade para revisar';
  });
  assert.deepEqual(steps, ['defer', 'busca', 'Uma oportunidade para revisar']);
});

test('Discord oferece guia e usa primeiro contato como padrão em /mensagem', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const replies = [];
  const overrides = {
    deferReply: async ({ flags }) => assert.equal(flags, 64),
    editReply: async ({ content }) => replies.push(content),
    options: { get: name => name === 'id' ? { value: 'lead' } : null }
  };
  await acceptDiscordCommand(null, discordInteraction(settings, { ...overrides, commandName: 'guia' }), settings);
  await acceptDiscordCommand(null, discordInteraction(settings, { ...overrides, commandName: 'mensagem' }), settings,
    null, new Date(), null, async (...args) => {
      assert.deepEqual(args, ['lead', 'inicial', undefined]);
      return 'Mensagem para revisar';
    });
  assert.match(replies[0], /\*\*Aprovar\*\*.*\*\*Mensagem\*\*/s);
  assert.equal(replies[1], 'Mensagem para revisar');
});

test('cards do Discord aprovam a evidência exibida, geram mensagem e rejeitam na própria fila', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const leads = ['lead-a', 'lead-b'].map(id => ({ id, stage: 'needs_review', canonical_name: id, offer_type: 'Site',
    evidence_id: `0123456789-evidence-${id}`, claim: 'Fato publicado.', source_url: 'https://example.com/' }));
  let selected;
  let verified;
  const query = async (sql, params) => {
    if (sql.includes('LEFT JOIN LATERAL')) return { rows: leads.filter(lead => lead.stage !== 'discarded') };
    if (params?.[0]?.startsWith?.('lead-')) selected = leads.find(lead => lead.id === params[0]);
    if (sql.includes('left(id,10)')) {
      return { rows: selected?.evidence_id.startsWith(params[1]) ? [{ id: selected.evidence_id }] : [] };
    }
    if (sql.includes('SELECT organization_id')) return { rows: [{ organization_id: 'org' }] };
    if (sql.includes('SELECT stage,organization_id')) return { rows: [selected] };
    if (sql.includes('UPDATE evidence')) { verified = params[0]; return { rowCount: 1 }; }
    if (sql.includes('UPDATE opportunities SET stage=$2')) selected.stage = params[1];
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  let shown;
  let drafted;
  const draft = async (...args) => { drafted = args; return { text: 'Texto para revisar', canRegisterContact: true }; };
  const click = customId => discordInteraction(settings, {
    customId, id: 'click-id', isChatInputCommand: () => false, isButton: () => true,
    deferUpdate: async () => {}, deferReply: async () => {}, editReply: async payload => { shown = payload; }
  });
  const run = interaction => acceptDiscordCommand(pool, interaction, settings, null, new Date(), null, draft);
  const buttons = () => shown.components.flatMap(card => card.components?.flatMap(row => row.components ?? []) ?? []);
  await run(discordInteraction(settings, { commandName: 'leads', options: { get: () => null },
    deferReply: async () => {}, editReply: async payload => { shown = payload; } }));
  assert.equal(shown.flags, 32768);
  assert.equal(buttons().find(button => button.label === 'Fonte').url, 'https://example.com/');
  const approve = buttons().find(button => button.label === 'Aprovar').custom_id;
  assert.equal(await run({ ...click(approve), user: { id: 'other' } }), false);
  const staleReject = buttons().find(button => button.label === 'Rejeitar').custom_id;
  await run(click(approve));
  assert.equal(verified, leads[0].evidence_id);
  assert.equal(leads[0].stage, 'ready_for_contact');
  await run(click(staleReject));
  assert.equal(leads[0].stage, 'ready_for_contact');
  const message = buttons().find(button => button.label === 'Mensagem').custom_id;
  const reject = buttons().find(button => button.label === 'Rejeitar').custom_id;
  await run(click(message));
  assert.deepEqual(drafted, ['lead-a', 'inicial', null]);
  assert.equal(shown.content, 'Texto para revisar');
  assert.equal(shown.components[0].components[0].custom_id, 'sc:sentmsg:all:1:lead-a');
  await run(click(reject));
  assert.equal(leads[1].stage, 'discarded');
  assert.equal(buttons().some(button => button.custom_id?.includes('lead-b')), false);
});

test('/prospectar pagina a própria rodada e o botão Mensagem abre a situação e o contexto', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const round = '550e8400-e29b-41d4-a716-446655440000';
  const leadId = '48de3f3d-05eb-4d92-a14d-82021dabce88';
  let shown;
  let drafted;
  const pool = { query: async (sql, params) => {
    assert.match(sql, /generated_by_run_id/);
    assert.equal(params[2], round);
    const leads = [{ id: leadId, stage: 'contacted', canonical_name: 'Lead', offer_type: 'Site' }];
    return { rows: params[1] === 0 ? Array.from({ length: 5 }, (_, index) => ({ ...leads[0], id: `lead-${index}` })) : leads };
  } };
  const save = async payload => { shown = payload; };
  const draft = async (...args) => { drafted = args; return 'Mensagem de teste.'; };
  const handle = overrides => acceptDiscordCommand(pool, discordInteraction(settings, {
    deferReply: async () => {}, deferUpdate: async () => {}, editReply: save, reply: save, showModal: save, ...overrides
  }), settings, null, new Date(), async () => ({ runId: round, reviewSummary: 'Novas oportunidades\nResumo.' }), draft);
  await handle({ commandName: 'prospectar' });
  const next = shown.components.at(-1).components.find(item => item.label === 'Próxima');
  await handle({ customId: next.custom_id, isChatInputCommand: () => false, isButton: () => true });
  assert.match(shown.components[0].content, /Página 2/);
  const message = shown.components[1].components[1].components.find(item => item.label === 'Mensagem');
  await handle({ customId: message.custom_id, isChatInputCommand: () => false, isButton: () => true });
  const select = shown.components[0].components[0];
  await handle({ customId: select.custom_id, isChatInputCommand: () => false, isStringSelectMenu: () => true, values: ['preco'] });
  assert.ok(shown.custom_id.length <= 100);
  assert.equal(shown.components[0].component.required, true);
  await handle({ customId: shown.custom_id, isChatInputCommand: () => false, isModalSubmit: () => true,
    fields: { getTextInputValue: () => 'Perguntou o preço' } });
  assert.deepEqual(drafted, [leadId, 'preco', 'Perguntou o preço']);
});

test('botões registram envio com data local, habilitam ações da conversa e pedem confirmação de bloqueio', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const lead = { id: 'lead', stage: 'ready_for_contact', organization_id: 'org', canonical_name: 'Ateliê', offer_type: 'Site' };
  const updates = new Set();
  const interactions = [];
  let due;
  let shown;
  const query = async (sql, params) => {
    if (sql.includes('AS diagnosis_version') || sql.startsWith('SELECT o.stage,g.canonical_name') ||
      sql.startsWith('SELECT o.id,o.stage,g.canonical_name')) return { rows: [lead] };
    if (sql.startsWith('SELECT organization_id') || sql.startsWith('SELECT stage,organization_id')) return { rows: [lead] };
    if (sql.startsWith('INSERT INTO inbox_updates')) {
      if (updates.has(params[1])) return { rowCount: 0 };
      updates.add(params[1]);
      return { rowCount: 1 };
    }
    if (sql.startsWith('INSERT INTO interactions')) interactions.push(params);
    if (sql.startsWith('INSERT INTO tasks')) due = params[4];
    if (sql.startsWith('UPDATE opportunities SET stage=$2')) lead.stage = params[1];
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  const save = async payload => { shown = payload; };
  const handle = (overrides, now = new Date('2026-12-01T12:00:00Z')) => acceptDiscordCommand(pool, discordInteraction(settings, {
    deferReply: async () => {}, deferUpdate: async () => {}, editReply: save, showModal: save, update: save, ...overrides
  }), settings, null, now);
  const click = customId => handle({ customId, isChatInputCommand: () => false, isButton: () => true });
  await handle({ commandName: 'leads', options: { get: () => null } });
  const sent = shown.components[1].components[1].components.find(item => item.label === 'Registrar contato');
  await click(sent.custom_id);
  assert.equal(shown.components[0].component.custom_id, 'nota');
  assert.equal(shown.components[1].component.required, false);
  const submit = { customId: shown.custom_id, id: 'sent-event', applicationId: 'app', isChatInputCommand: () => false,
    isModalSubmit: () => true, fields: { getTextInputValue: field => field === 'data' ? '05/12/2026 09:30' : 'Enviei a apresentação.' } };
  await handle(submit);
  assert.equal(lead.stage, 'contacted');
  assert.equal(due, '2026-12-05T12:30:00.000Z');
  await handle(submit);
  assert.equal(interactions.length, 1);
  await click('sc:actions:all:1:lead');
  const actions = shown.components[1].components[0];
  assert.deepEqual(actions.options.map(item => item.value), ['contato', 'resposta', 'proposta', 'ganho', 'perdido', 'followup', 'descartar', 'parar']);
  await handle({ customId: actions.custom_id, isChatInputCommand: () => false, isStringSelectMenu: () => true, values: ['parar'] });
  assert.match(shown.components[0].content, /Confirmar pedido/);
  assert.equal(shown.components[1].components[0].label, 'Confirmar bloqueio');
  assert.equal(lead.stage, 'contacted');
  assert.equal(updates.size, 1);
  await click('sc:sentmsg:all:1:lead');
  assert.equal(shown.custom_id, 'sc:recordmsg:all:1:lead:contato');
  await handle({ ...submit, id: 'sent-from-draft', customId: shown.custom_id,
    fields: { getTextInputValue: field => field === 'data' ? '' : 'Enviei a apresentação.' },
    deferReply: async ({ flags }) => assert.equal(flags, 64),
    deferUpdate: async () => assert.fail('O rascunho deve permanecer visível') }, new Date('2026-12-04T15:00:00Z'));
  assert.equal(interactions.length, 2);
  assert.equal(due, '2026-12-09T12:00:00.000Z');
  assert.match(shown.components[0].content, /Atualizado/);
  const options = { id: 'lead', resumo: 'Enviei um retorno.' };
  await handle({ commandName: 'contato', id: 'sent-from-slash', applicationId: 'app',
    options: { get: name => options[name] ? { value: options[name] } : null } });
  assert.equal(interactions.length, 3);
  assert.equal(due, '2026-12-04T12:00:00.000Z');
  await handle({ ...submit, id: 'reply-event', customId: 'sc:record:all:1:lead:resposta',
    fields: { getTextInputValue: field => field === 'data' ? '05/12/2026 09:30' : 'Pediu para retomar no sábado.' } });
  assert.equal(lead.stage, 'nurture');
  assert.match(shown.components[1].components[0].content, /Resposta registrada · Retorno agendado/);
  await click('sc:actions:all:1:lead');
  assert.equal(shown.components[1].components[0].options.find(item => item.value === 'resposta').label, 'Registrar nova resposta');
});

test('menu abre avaliação e permite analisar uma resposta passando pelo card de tarefas', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const task = { opportunity_id: 'lead', canonical_name: 'Ateliê', stage: 'contacted', offer_type: 'Site',
    title: 'Retomar conversa', due_at: '2026-12-05T12:00:00Z' };
  const query = async sql => {
    if (sql.includes('FROM tasks t')) return { rows: [task, task] };
    if (sql.startsWith('SELECT o.stage,g.canonical_name')) return { rows: [task] };
    if (sql.includes('INSERT INTO inbox_updates')) return { rowCount: 1 };
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  let shown;
  let target;
  let analysis;
  const save = async payload => { shown = payload; };
  const fixed = new Date('2026-12-05T12:00:00Z');
  const handle = overrides => acceptDiscordCommand(pool, discordInteraction(settings, {
    deferReply: async () => {}, deferUpdate: async () => {}, editReply: save, showModal: save, ...overrides
  }), settings, async (_db, ...args) => { analysis = args; return 'Resumo em análise.'; }, fixed,
  async input => { target = input; return 'Avaliação concluída.'; });
  const click = customId => handle({ customId, isChatInputCommand: () => false, isButton: () => true });
  await handle({ commandName: 'menu' });
  assert.deepEqual(shown.components[1].components.map(item => item.label),
    ['Prospectar', 'Avaliar negócio', 'Fila de leads', 'Tarefas de hoje', 'Resumo']);
  await click('sc:home:evaluate');
  assert.equal(shown.components.length, 2);
  await handle({ customId: shown.custom_id, isChatInputCommand: () => false, isModalSubmit: () => true,
    fields: { getTextInputValue: key => key === 'negocio' ? 'Ateliê' : 'https://example.com/' } });
  assert.deepEqual(target, { name: 'Ateliê', url: 'https://example.com/' });
  await click('sc:home:today');
  assert.equal(shown.components.filter(item => item.type === 17).length, 1);
  await click('sc:actions:today:1:lead');
  const menu = shown.components[1].components[0];
  assert.ok(menu.options.some(item => item.value === 'interpretar'));
  await handle({ customId: menu.custom_id, isChatInputCommand: () => false, isStringSelectMenu: () => true,
    values: ['interpretar'] });
  await handle({ customId: shown.custom_id, isChatInputCommand: () => false, isModalSubmit: () => true,
    fields: { getTextInputValue: () => 'Pediu retorno em janeiro.' } });
  assert.deepEqual(analysis, ['lead', 'Pediu retorno em janeiro.', 'owner_discord']);
  assert.match(shown.components[0].content, /Resumo em análise/);
});

test('gerador usa fato aprovado, valida a saída e trata pedido de não contato', async () => {
  let available = true;
  const pool = { query: async (sql, params) => {
    if (sql.includes('g.canonical_name')) {
      assert.deepEqual(params, ['lead']);
      return { rows: [{
        canonical_name: 'Associação Exemplo', offer_type: 'Site institucional',
        fact: 'A página explica que a equipe recebe inscrições por mensagem.',
        strategy: { benefit: 'Deixar claro o caminho da inscrição.' },
        recent_interactions: [{ direction: 'prospect_to_operator', summary: 'Já usa planilha para inscrições.' }]
      }] };
    }
    assert.deepEqual(params, ['lead', null]);
    return { rows: available ? [{ id: 'lead' }] : [] };
  } };
  const env = { SALES_RELATIONSHIP_AGENT: 'sales-relationship' };
  const invoke = async (prompt, _session, _env, agent) => {
    assert.equal(agent, 'sales-relationship');
    assert.match(prompt, /recebe inscrições por mensagem/);
    assert.match(prompt, /um único convite no conjunto/);
    assert.match(prompt, /qualquer empresa trocando só o nome/);
    assert.match(prompt, /dois ou três blocos curtos/);
    assert.match(prompt, /Formação em Engenharia de Software/);
    assert.match(prompt, /Maceió, AL/);
    assert.match(prompt, /Deixar claro o caminho da inscrição/);
    assert.doesNotMatch(prompt, /Já usa planilha para inscrições/);
    return { optOut: false, draft: 'Oi! Vi que vocês recebem inscrições por mensagem.\n\nComo vocês orientam quem está fazendo a primeira inscrição?' };
  };
  const initial = await draftMessage(pool, 'lead', 'inicial', null, env, invoke);
  assert.match(initial, /Primeiro contato.*Mensagem 1.*Mensagem 2.*\/contato/s);
  await assert.rejects(draftMessage(pool, 'lead', 'preco', null, env, invoke), /Escreva em contexto/);
  await assert.rejects(draftMessage(pool, 'lead', 'preco', 'Perguntou valores', env,
    async () => ({ optOut: false, draft: 'Custa R$ 500.' })), /preço/);
  await draftMessage(pool, 'lead', 'objecao', 'Equipe já acompanha inscrições em planilha', env, async prompt => {
    assert.match(prompt, /"direction":"prospect_to_operator"/);
    assert.match(prompt, /Já usa planilha para inscrições/);
    return { optOut: false, draft: 'A planilha já organiza os pedidos. O que costuma acontecer quando chega uma inscrição incompleta?' };
  });
  assert.match(await draftMessage(pool, 'lead', 'recusa', 'Pediu que não entre em contato', env,
    async () => ({ optOut: true, draft: 'Não deve aparecer.' })), /^Possível pedido.*\/parar lead\.$/);
  assert.equal((await draftMessage(pool, 'lead', 'recusa', 'Pediu que não entre em contato', env,
    async () => ({ optOut: true }), { withActions: true })).canRegisterContact, false);
  available = false;
  await assert.rejects(draftMessage(pool, 'lead', 'inicial', null, env, invoke), /situação ou o diagnóstico mudou/);
});

test('corrige diagnóstico já aprovado pelo card e usa a nova versão na mensagem', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  const approvedAt = new Date('2026-12-01T09:00:00Z');
  const dossiers = [{ version: 1, approved_at: approvedAt, content_json: { scope: 'Refazer o site' } }];
  const lead = { id: 'lead', canonical_name: 'Clínica', offer_type: 'Site', stage: 'ready_for_contact' };
  let shown;
  const query = async (sql, params) => {
    const latest = dossiers.at(-1);
    if (sql.startsWith('SELECT o.offer_type,COALESCE')) return { rows: [{
      offer_type: lead.offer_type, version: latest.version, observation: 'Site atual', source_url: 'https://example.com/'
    }] };
    if (sql.startsWith('SELECT o.offer_type,o.stage')) return { rows: [lead] };
    if (sql.startsWith('SELECT id,version,content_json,approved_at')) return { rows: [latest] };
    if (sql.startsWith('INSERT INTO dossiers')) {
      dossiers.push({ version: params[2], content_json: JSON.parse(params[3]), approved_at: params[4] });
    }
    if (sql.startsWith('UPDATE opportunities SET offer_type')) lead.offer_type = params[1];
    if (sql.includes('AS diagnosis_version')) return { rows: [{ ...lead, diagnosis_version: latest.version,
      claim: latest.content_json.manualDiagnosis?.observation }] };
    if (sql.includes('AS manual_diagnosis')) return { rows: [{ ...lead, version: latest.version,
      manual_diagnosis: latest.content_json.manualDiagnosis.observation, fact: null,
      strategy: { benefit: 'Refazer o site' } }] };
    if (sql.includes('IS NOT DISTINCT FROM')) return { rows: params[1] === latest.version ? [lead] : [] };
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  const save = async payload => { shown = payload; };
  const handle = overrides => acceptDiscordCommand(pool, discordInteraction(settings, {
    deferUpdate: async () => {}, editReply: save, showModal: save, isChatInputCommand: () => false, ...overrides
  }), settings, null, new Date(), null, async () => 'Rascunho');
  await handle({ customId: 'sc:correct:all:1:lead', isButton: () => true });
  assert.equal(shown.components[0].component.value, 'Site');
  const form = { customId: shown.custom_id, isModalSubmit: () => true, fields: { getTextInputValue: name => ({
    oferta: 'Automação', diagnostico: 'A equipe recebe orçamentos por mensagem.', fonte: ''
  })[name] } };
  await handle(form);
  assert.equal(lead.stage, 'ready_for_contact');
  assert.equal(lead.offer_type, 'Automação');
  assert.equal(dossiers.length, 2);
  assert.equal(dossiers[1].approved_at, approvedAt);
  assert.equal(dossiers[1].content_json.manualDiagnosis.sourceUrl, null);
  assert.match(JSON.stringify(shown), /Seu diagnóstico.*Mensagem/);
  await handle(form);
  assert.equal(dossiers.length, 2);
  assert.match(shown.components[0].content, /já mudou/);
  await draftMessage(pool, 'lead', 'inicial', null, {}, async prompt => {
    assert.match(prompt, /orçamentos por mensagem/);
    assert.match(prompt, /Entender o fluxo atual antes de falar de soluções/);
    assert.doesNotMatch(prompt, /"offer":"Automação"/);
    assert.doesNotMatch(prompt, /Refazer o site/);
    return { optOut: false, draft: 'Oi! Como vocês organizam os pedidos de orçamento que chegam por mensagem?' };
  });
});

test('primeiro contato sobre processo interno reescreve soluções e exemplos antecipados', async () => {
  const pool = { query: async sql => ({ rows: sql.includes('g.canonical_name') ? [{
    canonical_name: 'Empresa de serviços', offer_type: 'Sistema sob medida',
    fact: 'Oferece visita gratuita para orçamento.',
    strategy: { benefit: 'Reunir pedidos de visita em um painel.' }
  }] : [{ id: 'lead' }] }) };
  for (const premature of ['Pensei em um sistema sob medida para os orçamentos.', 'Posso te mandar um exemplo de como isso ficaria?']) {
    let turns = 0;
    const message = await draftMessage(pool, 'lead', 'inicial', null, {}, async prompt => {
      assert.doesNotMatch(prompt, /Reunir pedidos de visita em um painel/);
      assert.match(prompt, /"goal":"Entender o fluxo atual antes de falar de soluções."/);
      if (++turns === 1) return { optOut: false, draft: premature };
      assert.match(prompt, /Reescreva a abordagem/);
      return { optOut: false, draft: 'Oi! Vi que vocês oferecem visita gratuita para orçamento.\n\nComo a equipe organiza os pedidos de visita hoje?' };
    });
    assert.equal(turns, 2);
    assert.match(message, /Como a equipe organiza os pedidos de visita hoje/);
    assert.doesNotMatch(message, /sistema sob medida|mandar um exemplo/);
  }
});

test('prospecção registra descoberta e grava o candidato válido mesmo se outro falhar', async () => {
  const campaign = { id: 'maceio', offers_json: ['Automação de processos', 'Site institucional'], max_daily_businesses: 1 };
  const audit = [];
  const writtenEvidence = [];
  let writtenDossier;
  const query = async (sql, params) => {
    if (sql.includes('FROM campaigns')) return { rows: [campaign] };
    if (sql.includes('INSERT INTO agent_runs')) return { rows: [{ id: params[0] }] };
    if (sql.includes('INSERT INTO organizations')) return { rows: [{ id: 'company' }] };
    if (sql.includes('INSERT INTO opportunities')) return { rows: [{ id: 'lead' }] };
    if (sql.includes('INSERT INTO evidence')) writtenEvidence.push(params);
    if (sql.includes('INSERT INTO dossiers')) writtenDossier = JSON.parse(params[2]);
    if (sql.includes("'agent_run'")) audit.push([params[2], JSON.parse(params[3])]);
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  const now = new Date('2026-11-30T20:30:00Z');
  const stages = [];
  const proposal = { offer: 'Automação de processos', signal: 'atrito', scope: 'Avaliar a rotina de agendamento',
    outreach: 'A recepção precisa conciliar horários manualmente?', questions: ['Qual o volume?', 'Como é a rotina?', 'Onde há retrabalho?'],
    objection: 'Se o volume for baixo, mantenha o fluxo atual.',
    strategy: { businessModel: 'Pré-avaliação seguida de consulta.', positioning: null, audience: 'Pacientes buscando pré-avaliação.',
      benefit: 'A recepção pode receber o pedido com as informações de que precisa.',
      validation: 'Confirmar se os pedidos chegam com informações incompletas.',
      complements: [{ offer: 'Site institucional', benefit: 'Explicar como se preparar para a pré-avaliação.' }] } };
  const result = await research(pool, 'maceio', async (prompt, session) => {
    stages.push(session.split('-').at(-1));
    if (stages.length === 1) return { queries: ['agendar clínica Maceió'], companies: [
      { name: 'Clínica A', websiteUrl: 'https://clinic-a.example/', sourceUrl: 'https://clinic-a.example/agendar',
        observation: 'A página indica que a consulta é marcada por mensagem.' },
      { name: 'Clínica B', websiteUrl: 'https://clinic-b.example/', sourceUrl: 'https://clinic-b.example/agendar',
        observation: 'A página direciona pré-avaliações para a recepção.',
        businessContext: { sourceUrl: 'https://clinic-b.example/consulta', observation: 'A clínica descreve duas etapas da consulta.' } }
    ] };
    assert.match(prompt, /clinic-b\.example/);
    assert.equal(audit[0][0], 'prospect_discovered');
    return { candidates: [{ ...proposal, id: 1, signal: 'demanda_publica', offer: 'Oferta inválida' },
      { ...proposal, id: 2, sourceUrl: 'https://nao-e-fonte.example/' }] };
  }, now, true);

  assert.deepEqual(stages, ['discovery', 'qualification']);
  assert.deepEqual(result, { status: 'succeeded', written: ['lead'], reviewed: 2, submitted: 1,
    rejected: 1, discoveryRejected: 0, repeated: 0, incomplete: 0, runId: result.runId });
  assert.equal(writtenEvidence[0][4], 'https://clinic-b.example/agendar');
  assert.equal(writtenEvidence[1][4], 'https://clinic-b.example/consulta');
  assert.deepEqual(writtenDossier.strategy, proposal.strategy);
  assert.deepEqual(audit[1][1].rejected, [{ id: 1, reason: 'Oferta fora do catálogo.' }]);

  let turns = 0;
  const empty = await research(pool, 'maceio', async () => {
    turns++;
    return { queries: [], companies: [] };
  }, now, true);
  assert.deepEqual(empty, { status: 'search_inconclusive', written: [], reviewed: 0, rejected: 0,
    repeated: 0, incomplete: 0, runId: empty.runId });
  assert.equal(turns, 1);
});

test('descoberta reúne segmentos, aceita associação sem site e exclui registros repetidos de outras fontes', async () => {
  const campaign = { id: 'maceio', city: 'Maceió', region: 'AL', offers_json: ['Site institucional'], max_daily_businesses: 24 };
  let discovered;
  const query = async (sql, params) => {
    if (sql.includes('FROM campaigns')) return { rows: [campaign] };
    if (sql.includes('INSERT INTO agent_runs')) return { rows: [{ id: params[0] }] };
    if (sql.includes('SELECT g.canonical_name')) {
      return { rows: [{ canonical_name: 'Oficina São-José', primary_source_url: 'https://oficina.example/', official_domain: 'oficina.example' }] };
    }
    if (params?.[2] === 'prospect_discovered') discovered = JSON.parse(params[3]);
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  const segments = [{ id: 'social' }, { id: 'servicos' }, { id: 'indisponivel' }];
  const result = await research(pool, campaign.id, async (_prompt, session) => {
    if (session.endsWith('-indisponivel-discovery')) throw new Error('Fonte temporariamente indisponível');
    if (session.endsWith('-social-discovery')) return { companies: [
      { name: 'Associação de Equoterapia Exemplo', sourceUrl: 'https://cnes2.datasus.gov.br/Mod_Conjunto.asp?VCo_Unidade=123' },
      { name: 'Ateliê Exemplo', sourceUrl: 'https://instagram.com/atelie.exemplo/?igsh=1' }
    ] };
    return { companies: [
      { name: 'Oficina Sao Jose', sourceUrl: 'https://instagram.com/oficinajose/' },
      { name: 'Atelie de Artes Exemplo', sourceUrl: 'https://www.instagram.com/atelie.exemplo' }
    ] };
  }, new Date(), true, true, segments);

  assert.equal(result.status, 'succeeded');
  assert.equal(result.reviewed, 2);
  assert.equal(result.repeated, 2);
  assert.equal(result.incomplete, 1);
  assert.deepEqual(discovered.companies.map(company => company.name), ['Associação de Equoterapia Exemplo', 'Ateliê Exemplo']);
});

test('/leads informa quando há outras páginas no funil', async () => {
  const db = { query: async (_sql, values) => {
    assert.deepEqual(values, [16, 15]);
    return { rows: Array.from({ length: 16 }, (_, index) => ({ id: `lead-${index}`, canonical_name: 'Negócio',
      stage: 'needs_review', offer_type: 'Site institucional' })) };
  } };
  const message = await command(db, '/leads 2');
  assert.match(message, /\/leads pagina:3/);
  assert.doesNotMatch(message, /lead-15/);
});

test('campanha padrão descobre 48 negócios em quatro lotes e grava até 24 dossiês', async () => {
  const campaign = { id: 'prospect-maceio-al', city: 'Maceió', region: 'AL',
    offers_json: ['Site institucional'], max_daily_businesses: 5 };
  let organizations = 0;
  const query = async (sql, params) => {
    if (sql.startsWith('UPDATE campaigns')) campaign.max_daily_businesses = params[1];
    if (sql.includes('FROM campaigns')) return { rows: [campaign] };
    if (sql.includes('INSERT INTO agent_runs')) return { rows: [{ id: params[0] }] };
    if (sql.includes('INSERT INTO organizations')) return { rows: [{ id: `org-${++organizations}` }] };
    if (sql.includes('INSERT INTO opportunities')) return { rows: [{ id: `lead-${organizations}` }] };
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  let turns = 0;
  const gateway = { ready: async () => {}, complete: async (prompt, session) => {
    turns++;
    if (session.endsWith('-discovery')) return { companies: Array.from({ length: 12 }, (_, index) => {
      const key = `${session}-${index}`;
      const site = `https://${key}.example/`;
      return { name: key, websiteUrl: site, sourceUrl: site, observation: 'A página descreve a solicitação manual de orçamento.' };
    }) };
    const data = JSON.parse(prompt.split('\nDados: ')[1].split('\n')[0]);
    return { candidates: data.companies.map(company => ({ id: company.id, offer: 'Site institucional', signal: 'atrito',
      scope: 'Avaliar página de orçamento', outreach: 'Como vocês recebem orçamentos?',
      questions: ['Qual o volume?', 'Qual o prazo?', 'Como organizam os pedidos?'], objection: 'Compare o fluxo antes de investir.' })) };
  } };
  const result = await prospect(pool, gateway, null, true);
  assert.equal(turns, 8);
  assert.equal(result.reviewed, 48);
  assert.equal(result.submitted, 24);
  assert.equal(result.written.length, 24);
});

test('/avaliar encaminha o negócio e o link e devolve os botões de revisão', async () => {
  const settings = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
  let reply;
  const interaction = discordInteraction(settings, { commandName: 'avaliar', deferReply: async () => {},
    editReply: async payload => { reply = payload; },
    options: { get: name => ({ value: name === 'negocio' ? 'Ateliê Exemplo' : 'https://atelier.example/' }) } });
  const pool = { query: async (_sql, params) => {
    assert.equal(params[2], 'run-target');
    return { rows: [{ id: 'lead', stage: 'needs_review', canonical_name: 'Ateliê Exemplo', offer_type: 'Site',
      evidence_id: '1234567890', source_url: 'https://atelier.example/' }] };
  } };
  await acceptDiscordCommand(pool, interaction, settings, null, new Date(), async target => {
    assert.deepEqual(target, { name: 'Ateliê Exemplo', url: 'https://atelier.example/' });
    return { runId: 'run-target', reviewSummary: 'Negócio avaliado.' };
  });
  assert.match(JSON.stringify(reply), /Ateliê Exemplo.*Aprovar.*Rejeitar/);
});

test('avaliação direcionada só grava o alvo e reapresenta uma oportunidade já cadastrada', async () => {
  const campaign = { id: 'prospect-maceio-al', city: 'Maceió', region: 'AL',
    offers_json: ['Site institucional'], max_daily_businesses: 24 };
  const known = [];
  let organizations = 0;
  const query = async (sql, params) => {
    if (sql.includes('FROM campaigns')) return { rows: [campaign] };
    if (sql.includes('INSERT INTO agent_runs')) return { rows: [{ id: params[0] }] };
    if (sql.includes('FROM organizations g') && sql.includes('AS active_id')) return { rows: known };
    if (sql.includes('INSERT INTO organizations')) {
      known.push({ canonical_name: params[1], official_domain: params[4], primary_source_url: params[5], active_id: 'lead' });
      return { rows: [{ id: `org-${++organizations}` }] };
    }
    if (sql.includes('INSERT INTO opportunities')) return { rows: [{ id: 'lead' }] };
    if (sql.includes('WHERE o.id=ANY')) return { rows: [{ id: 'lead', canonical_name: 'Ateliê Exemplo' }] };
    return { rows: [] };
  };
  const pool = { query, connect: async () => ({ query, release() {} }) };
  let turns = 0;
  let unrelated = true;
  const gateway = { ready: async () => {}, complete: async (prompt, id) => {
    turns++;
    if (id.endsWith('-target-discovery')) {
      assert.match(prompt, /Pesquise apenas o negócio indicado/);
      assert.match(prompt, /"target":\{"name":"Ateliê Exemplo","url":null\}/);
      return { companies: [{ name: unrelated ? 'Outra Loja' : 'Atelie Exemplo',
        websiteUrl: 'https://atelier.example/', sourceUrl: 'https://atelier.example/',
        observation: 'O catálogo explica que as peças são feitas por encomenda.' }] };
    }
    assert.match(id, /-target-qualification$/);
    return { candidates: [{ id: 1, offer: 'Site institucional', signal: 'atrito', scope: 'Avaliar a página de encomendas.',
      outreach: 'Posso mostrar um exemplo?', questions: ['Como pede?', 'Qual o prazo?', 'Quais opções?'],
      objection: 'Se o fluxo atual atende, mantenha-o.' }] };
  } };
  const target = { name: 'Ateliê Exemplo' };
  assert.equal((await prospect(pool, gateway, null, true, target)).status, 'search_inconclusive');
  assert.equal(turns, 1);
  unrelated = false;
  assert.deepEqual((await prospect(pool, gateway, null, true, target)).written, ['lead']);
  assert.equal(turns, 3);
  const duplicate = await prospect(pool, gateway, null, true, target);
  assert.equal(duplicate.existingId, 'lead');
  assert.equal(organizations, 1);
  assert.equal(turns, 3);
});

const testUrl = process.env.SALES_TEST_DATABASE_URL;
test('Neon: pesquisa, revisão, replay, transação, restart, lembrete e opt-out', { skip: !testUrl }, async () => {
  let pool = database(testUrl);
  const fixture = randomUUID();
  const now = new Date();
  const past = new Date(+now - 600_000);
  const due = new Date(+now + 600_000).toISOString();
  const owner = '123456';
  const bot = fixture;
  const commandIn = (text, when = now) => transaction(pool, db => command(db, text, when));
  let campaign;
  let id;
  try {
    await migrate(pool);
    campaign = await createCampaign(pool, {
      name: `Teste ${fixture}`, segment: 'Barbearias', city: 'Maceió', region: 'AL',
      offers: ['Agendamento'], sources: ['https://example.com', 'https://www.openstreetmap.org'], limit: 2
    });
    const sample = {
      name: `Barbearia de teste ${fixture}`, sourceUrl: 'https://www.openstreetmap.org/node/999999999999', websiteUrl: null,
      offer: 'Agendamento', evidence: [{ claim: 'Horário exibido no diretório fictício', url: 'https://www.openstreetmap.org/node/999999999999',
        observedAt: past.toISOString(), status: 'hypothesis' }],
      scope: 'Página de agendamento', outreach: 'Posso apresentar uma página para agendamentos?',
      questions: ['Como recebem pedidos?', 'Quais os horários?', 'Quem confirma?'],
      objection: 'Prazo de revisão pode ser combinado.'
    };
    await assert.rejects(importResearch(pool, campaign.id, { candidates: [sample, { ...sample, sourceUrl: 'https://other.example.com/' }] }), /fora da lista/);
    await assert.rejects(importResearch(pool, campaign.id, { candidates: [{ ...sample,
      websiteUrl: 'https://www.google.com/maps', signal: 'atrito', priority: 65
    }] }, now, null, true), /domínio institucional/);
    await assert.rejects(importResearch(pool, campaign.id, { candidates: [{ ...sample,
      websiteUrl: 'https://example.com/', signal: 'atrito', priority: 90
    }] }, now, null, true), /prioridade compatível/);
    assert.equal((await row(pool, 'SELECT count(*) AS total FROM opportunities WHERE campaign_id=$1', [campaign.id])).total, '0');
    const outcome = await research(pool, campaign.id, async prompt => {
      assert.match(prompt, /Agendamento/);
      return { candidates: [{ ...sample, signal: 'atrito', priority: 60 }] };
    }, past, true);
    assert.equal(outcome.status, 'succeeded');
    [id] = outcome.written;
    assert.ok(id);
    assert.equal((await row(pool, 'SELECT priority_score FROM opportunities WHERE id=$1', [id])).priority_score, 60);
    await assert.rejects(pool.query('UPDATE opportunities SET next_action_at=NULL WHERE id=$1', [id]), { code: '23514' });
    assert.equal((await research(pool, campaign.id, () => assert.fail('não deve repetir'), past)).status, 'already_attempted');
    assert.deepEqual(await importResearch(pool, campaign.id, { candidates: [sample] }), []);
    const simulatedTomorrow = new Date(+now + 86_400_000);
    const blocked = await research(pool, campaign.id, () => { throw new Error('quota exhausted'); }, simulatedTomorrow);
    assert.equal(blocked.status, 'quota');
    assert.equal((await row(pool, "SELECT status FROM agent_runs WHERE campaign_id=$1 AND failure_code='quota'", [campaign.id])).status, 'blocked');
    assert.match(await commandIn(`/lead ${id}`), /Site ainda não verificado/);
    await assert.rejects(commandIn(`/contato ${id} ${due} Contato fictício`), /Aprove/);
    const ev = await row(pool, 'SELECT id FROM evidence WHERE opportunity_id=$1', [id]);
    await assert.rejects(commandIn(`/aprovar ${id} ${ev.id} 105`), /0 a 100/);
    await commandIn(`/aprovar ${id} ${ev.id} 80`);
    assert.match(await commandIn(`/lead ${id}`), /80\/100/);
    const update = (updateId, text, from = Number(owner), extra = {}) => ({
      update_id: updateId, message: { text, from: { id: from }, chat: { id: Number(owner), type: 'private' }, ...extra }
    });
    assert.equal(await acceptUpdate(pool, owner, bot, update(1, `/parar ${id}`, 77), now), false);
    assert.equal(await acceptUpdate(pool, owner, bot, update(1, `/parar ${id}`, Number(owner), { forward_origin: {} }), now), true);
    const contact = update(2, `/contato ${id} ${due} Contato fictício`);
    assert.deepEqual((await Promise.all([acceptUpdate(pool, owner, bot, contact, now), acceptUpdate(pool, owner, bot, contact, now)])).sort(), [false, true]);
    await acceptUpdate(pool, owner, bot, update(3, `/resposta ${id} sexta Pediu retorno`), now);
    assert.equal((await row(pool, 'SELECT stage FROM opportunities WHERE id=$1', [id])).stage, 'contacted');
    assert.equal((await row(pool, 'SELECT count(*) AS total FROM interactions WHERE opportunity_id=$1', [id])).total, '1');
    assert.equal((await row(pool, "SELECT status FROM tasks WHERE opportunity_id=$1 AND kind='initial_contact'", [id])).status, 'completed');
    assert.equal((await row(pool, 'SELECT payload_json FROM outbox WHERE dedup_key=$1', [`telegram:${bot}:3`])).payload_json.text.includes('Confirme a data'), true);
    assert.match(await commandIn(`/resposta ${id} ${due} Pediu retorno`), /\/mensagem/);
    await assert.rejects(commandIn(`/ganho ${id} 1200`), /Confirme/);
    const discord = { guild: '100000000000000001', channel: '100000000000000002', owner: '100000000000000003' };
    const discordReplies = [];
    const discordFollowup = discordInteraction(discord, {
      id: fixture, applicationId: fixture, commandName: 'followup',
      options: { get: name => ({ value: { id, data: due }[name] }) },
      deferReply: async ({ flags }) => assert.equal(flags, 64),
      editReply: async payload => { discordReplies.push(payload); }
    });
    assert.equal(await acceptDiscordCommand(pool, discordFollowup, discord, null, now), true);
    assert.equal(await acceptDiscordCommand(pool, discordFollowup, discord, null, now), true);
    assert.match(discordReplies[0].content, /Atualizado/);
    assert.deepEqual(discordReplies[0].allowedMentions.parse, []);
    assert.match(discordReplies[1].content, /já foi processado/);
    assert.equal((await row(pool, "SELECT count(*) AS total FROM audit_events WHERE entity_id=$1 AND action='followup'", [id])).total, '1');
    const discordNotice = `Aviso do Discord ${fixture}`;
    await enqueue(pool, 'digest', `discord-fixture:${fixture}`, discordNotice, now, { destination: 'owner_discord' });
    const routed = [];
    assert.equal(await deliverOne(pool, async text => { routed.push(text); }, now, 'owner_discord'), true);
    assert.deepEqual(routed, [discordNotice]);
    assert.equal((await row(pool, "SELECT count(*) AS total FROM outbox WHERE dedup_key LIKE $1 AND status='sent'", [`telegram:${bot}:%`])).total, '0');
    await pool.end();
    pool = database(testUrl);
    assert.equal((await row(pool, 'SELECT stage FROM opportunities WHERE id=$1', [id])).stage, 'nurture');
    const later = new Date(+now + 660_000);
    await Promise.all([queueReminders(pool, later), queueReminders(pool, later)]);
    assert.equal((await row(pool, `SELECT count(*) AS total FROM outbox o JOIN tasks t ON o.task_id=t.id WHERE t.opportunity_id=$1`, [id])).total, '1');
    await deliverOne(pool, async () => { throw new Error('falha simulada'); }, later);
    assert.ok(await row(pool, "SELECT id FROM outbox WHERE dedup_key LIKE $1 AND attempts=1 AND status='pending'", [`telegram:${bot}:%`]));
    const sent = [];
    for (let count = 0; count < 10 && await deliverOne(pool, async text => { sent.push(text); }, later); count++) { /* drain */ }
    assert.equal(sent.filter(text => text.includes(`/lead ${id}`)).length, 1);
    const monday = new Date('2060-04-05T22:00:00Z');
    await scheduleTick(pool, {}, monday, 'owner_telegram');
    await scheduleTick(pool, {}, monday, 'owner_telegram');
    const schedule = await row(pool, "SELECT count(*) AS total FROM outbox WHERE dedup_key='tasks:2060-04-05'");
    assert.equal(schedule.total, '1');
    const interpretation = update(4, `/interpretar ${id} O cliente pediu retorno no próximo mês`);
    assert.equal(await acceptUpdate(pool, owner, bot, interpretation, now, queueInterpretation), true);
    assert.equal(await acceptUpdate(pool, owner, bot, interpretation, now, queueInterpretation), false);
    const env = { SALES_OPENCLAW_ENTRY: 'simulated', SALES_RELATIONSHIP_AGENT: 'sales-relationship' };
    assert.equal(await processInterpretation(pool, env, async (prompt, runId, config, agent) => {
      assert.equal(agent, env.SALES_RELATIONSHIP_AGENT);
      assert.match(prompt, /próximo mês/);
      return { summary: 'Pediu retorno no próximo mês', draft: 'Qual dia seria melhor?', requiresDateConfirmation: true, dueAt: null };
    }), true);
    const interpreted = await row(pool, "SELECT status,note FROM relationship_jobs WHERE opportunity_id=$1", [id]);
    assert.deepEqual(interpreted, { status: 'done', note: null });
    const draft = await row(pool, "SELECT payload_json FROM outbox WHERE opportunity_id=$1 AND event_type='relationship_draft'", [id]);
    assert.match(draft.payload_json.text, /Confirme o dia/);
    assert.equal((await row(pool, 'SELECT stage FROM opportunities WHERE id=$1', [id])).stage, 'nurture');
    assert.match(await commandIn(`/parar ${id}`), /não contato/);
    assert.equal((await row(pool, "SELECT status FROM outbox WHERE opportunity_id=$1 AND event_type='relationship_draft'", [id])).status, 'failed');
    assert.doesNotMatch(await commandIn(`/lead ${id}`), /Posso apresentar/);
    assert.deepEqual(await importResearch(pool, campaign.id, { candidates: [sample] }), []);
    assert.equal((await row(pool, "SELECT count(*) AS total FROM tasks WHERE opportunity_id=$1 AND status='pending'", [id])).total, '0');
  } finally {
    if (campaign) {
      await transaction(pool, async db => {
        const org = id && await row(db, 'SELECT organization_id FROM opportunities WHERE id=$1', [id]);
        await db.query(`DELETE FROM outbox WHERE dedup_key LIKE $1 OR dedup_key='tasks:2060-04-05' OR opportunity_id=$2
          OR task_id IN (SELECT id FROM tasks WHERE opportunity_id=$2)`, [`telegram:${bot}:%`, id ?? null]);
        await db.query("DELETE FROM schedule_runs WHERE slot IN ('tasks:2060-04-05','digest:2060-04-05')");
        await db.query('DELETE FROM inbox_updates WHERE provider=$1', [`telegram:${bot}`]);
        await db.query('DELETE FROM inbox_updates WHERE provider=$1', [`discord:${fixture}`]);
        await db.query('DELETE FROM outbox WHERE dedup_key=$1', [`discord-fixture:${fixture}`]);
        if (org) {
          await db.query('DELETE FROM relationship_jobs WHERE opportunity_id=$1', [id]);
          await db.query('DELETE FROM audit_events WHERE entity_id=$1', [id]);
          await db.query('DELETE FROM suppression_list WHERE organization_id=$1', [org.organization_id]);
          await db.query('DELETE FROM organizations WHERE id=$1', [org.organization_id]);
        }
        await db.query('DELETE FROM agent_runs WHERE campaign_id=$1', [campaign.id]);
        await db.query('DELETE FROM campaigns WHERE id=$1', [campaign.id]);
      });
    }
    await pool.end();
  }
});
