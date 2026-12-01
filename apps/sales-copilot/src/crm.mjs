import { randomUUID } from 'node:crypto';
import { row } from './db.mjs';
import { businessUrl, cleanText, formatDate, InputError, instant, requireInput } from './input.mjs';

const terminal = ['won', 'lost', 'discarded', 'opted_out'];
export const salesStages = ['contacted', 'talking', 'nurture', 'proposal', 'negotiation', 'no_response', 'discovery'];
const active = "o.stage NOT IN ('won','lost','discarded','opted_out')";
const cardEvidenceColumns = `e.id AS evidence_id,COALESCE(d.content_json->'manualDiagnosis'->>'observation',e.claim) AS claim,
  CASE WHEN d.content_json ? 'manualDiagnosis' THEN d.content_json->'manualDiagnosis'->>'sourceUrl'
    ELSE e.source_url END AS source_url,
  CASE WHEN d.content_json ? 'manualDiagnosis' THEN d.version END AS diagnosis_version`;
const cardEvidenceJoins = `LEFT JOIN LATERAL (SELECT version,content_json FROM dossiers WHERE opportunity_id=o.id
  ORDER BY version DESC LIMIT 1) d ON TRUE
  LEFT JOIN LATERAL (SELECT id,claim,source_url FROM evidence
    WHERE opportunity_id=o.id AND observation_status IN ('hypothesis','unknown')
    ORDER BY observed_at DESC,id LIMIT 1) e ON o.stage='needs_review'`;
export const stageLabel = {
  discovered: 'Descoberto', researching: 'Em pesquisa', needs_review: 'Confira a fonte',
  qualified: 'Qualificado', ready_for_contact: 'Pronto para abordar', contacted: 'Contato enviado',
  talking: 'Em conversa', nurture: 'Retorno agendado', proposal: 'Proposta enviada',
  negotiation: 'Em negociação', no_response: 'Sem resposta', discovery: 'Em diagnóstico',
  won: 'Ganho', lost: 'Perdido', discarded: 'Descartado', opted_out: 'Pedido de não contato'
};
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const help = [
  '/menu — abrir os atalhos do Copilot no Discord',
  '/guia — como sair da prospecção até o próximo contato',
  '/prospectar — buscar negócios novos em Maceió',
  '/avaliar negócio [link] — pesquisar um negócio que você indicar',
  '/leads [página] — oportunidades abertas',
  '/lead ID — dossiê e fontes',
  '/mensagem ID [situação] [contexto] — gerar texto de WhatsApp no Discord',
  '/interpretar ID RESUMO — sugerir resposta e identificar o próximo retorno no Discord',
  '/hoje — tarefas vencidas e próximas 24 h',
  '/aprovar ID EVIDENCIA [NOTA] — fonte conferida, abordagem aprovada e prioridade opcional de 0 a 100',
  '/contato ID DATA RESUMO — abordagem manual e próximo retorno',
  '/resposta ID DATA RESUMO — retorno com data confirmada',
  '/followup ID DATA — reagendar próxima ação',
  '/proposta ID DATA RESUMO — registrar proposta enviada manualmente',
  '/ganho ID confirmar VALOR — valor em reais, como 1200,00',
  '/perdido ID confirmar MOTIVO — encerrar venda',
  '/descartar ID confirmar MOTIVO — encerrar revisão',
  '/parar ID — pedido de não contato',
  '/resumo — atividade comercial dos últimos 7 dias',
  'Formato de DATA: 2026-12-05T09:00-03:00.'
].join('\n');

const guide = [
  '**Comece por aqui**',
  'Use `/menu` no Discord para acessar os atalhos de prospecção, avaliação, fila, tarefas e resumo.',
  '1. Use `/prospectar` para buscar negócios novos ou `/leads` para abrir a fila. Use **Anterior** e **Próxima** para navegar.',
  'Se você já tem um negócio em mente, use `/avaliar` com o nome e, se tiver, o site ou perfil público.',
  '2. Confira a evidência no card. Use **Fonte** para abrir a página, **Aprovar** para avançar ou **Rejeitar** para tirar da fila.',
  '3. Clique em **Mensagem** no card aprovado. Revise o texto do agente, copie e envie pelo WhatsApp Business.',
  '4. Depois de enviar, clique em **Registrar contato** e escreva um resumo. O Copilot agenda um lembrete em 3 dias úteis às 9h. Se já combinou um retorno, informe a data no formulário. `/hoje` mostra o que precisa de atenção.',
  '**Quando a conversa avançar**',
  'Use **Mensagem** no card para escolher a situação e informar o contexto da conversa. Use `/interpretar` quando quiser ajuda para entender uma resposta e decidir o próximo passo.',
  'Use **Corrigir diagnóstico** quando sua avaliação mudar. A correção fica no dossiê e orienta as próximas mensagens.',
  'Abra **Ações** no card para analisar ou registrar uma resposta, registrar proposta, reagendar o retorno, marcar como ganho ou perdido e registrar um pedido de não contato.',
  'Digite datas nos formulários como `05/12/2026 09:00`, no horário de Maceió. Veja os comandos em `/ajuda`.'
].join('\n');

export async function dueActions(db, now) {
  return (await db.query(`SELECT t.id,t.title,t.due_at,t.opportunity_id,g.canonical_name,o.stage,o.offer_type,${cardEvidenceColumns}
    FROM tasks t JOIN opportunities o ON o.id=t.opportunity_id JOIN organizations g ON g.id=o.organization_id
    ${cardEvidenceJoins}
    WHERE t.status='pending' AND ${active} AND t.due_at <= $1
    ORDER BY t.due_at,t.id LIMIT 100`, [new Date(+now + 86_400_000)])).rows;
}

export async function summary(db, now) {
  const metrics = await row(db, `WITH period AS (SELECT $1::timestamptz AS since)
    SELECT
      (SELECT count(*) FROM organizations,period WHERE first_seen_at >= since) AS discovered,
      (SELECT count(DISTINCT opportunity_id) FROM interactions,period WHERE direction='operator_to_prospect' AND occurred_at >= since) AS contacted,
      (SELECT count(DISTINCT opportunity_id) FROM interactions,period WHERE direction='prospect_to_operator' AND occurred_at >= since) AS replied,
      (SELECT count(*) FROM opportunities,period WHERE proposal_at >= since) AS proposals,
      (SELECT count(*) FROM audit_events,period WHERE action='ganho' AND occurred_at >= since) AS won`, [new Date(+now - 7 * 86_400_000)]);
  return `Últimos 7 dias\nEmpresas descobertas: ${metrics.discovered}\nOportunidades com contato manual: ${metrics.contacted}\nOportunidades com resposta: ${metrics.replied}\nPropostas registradas: ${metrics.proposals}\nNegócios ganhos: ${metrics.won}`;
}

export async function leadDetails(db, id) {
  const lead = await row(db, `SELECT o.id,o.stage,o.offer_type,o.next_action_at,o.priority_score,g.canonical_name,d.content_json,d.version,
      EXISTS (SELECT 1 FROM suppression_list s WHERE s.organization_id=g.id) AS suppressed
    FROM opportunities o JOIN organizations g ON g.id=o.organization_id
    LEFT JOIN LATERAL (SELECT content_json,version FROM dossiers WHERE opportunity_id=o.id ORDER BY version DESC LIMIT 1) d ON TRUE
    WHERE o.id=$1`, [id]);
  requireInput(lead, 'Oportunidade não encontrada. Use /leads para obter o ID.');
  const evidence = (await db.query(`SELECT id,claim,source_url,observation_status,observed_at FROM evidence
    WHERE opportunity_id=$1 ORDER BY observed_at DESC LIMIT 5`, [id])).rows;
  const interactions = (await db.query(`SELECT summary,occurred_at FROM interactions WHERE opportunity_id=$1
    ORDER BY occurred_at DESC LIMIT 2`, [id])).rows;
  const dossier = lead.content_json;
  const diagnosis = dossier?.manualDiagnosis;
  const strategy = dossier?.strategy;
  const previousDiagnoses = diagnosis ? (await db.query(`SELECT version,content_json->'manualDiagnosis' AS diagnosis
    FROM dossiers WHERE opportunity_id=$1 AND version < $2 AND content_json ? 'manualDiagnosis'
    ORDER BY version DESC LIMIT 3`, [id, lead.version])).rows : [];
  const showDraft = dossier && !lead.suppressed && !terminal.includes(lead.stage);
  const nextStep = lead.suppressed ? 'Pedido de não contato registrado.' :
    lead.stage === 'needs_review' ? (diagnosis ? 'Confira a correção e aprove no card.' : 'Confira a fonte antes de aprovar.') :
    lead.stage === 'ready_for_contact' ? 'Use /mensagem para preparar o primeiro contato por WhatsApp.' :
    salesStages.includes(lead.stage) ? 'Use /mensagem para preparar a próxima abordagem ou /interpretar para analisar uma resposta.' : '';
  return [
    `${lead.canonical_name} • ${lead.offer_type} • ${stageLabel[lead.stage] ?? lead.stage}`,
    nextStep,
    lead.priority_score !== null && `Prioridade: ${lead.priority_score}/100`,
    lead.next_action_at && `Próxima ação: ${formatDate(lead.next_action_at)}`,
    dossier?.websiteStatus === 'not_verified' && 'Site ainda não verificado.',
    diagnosis && `**Diagnóstico corrigido por você · versão ${lead.version}**\n${diagnosis.observation}${diagnosis.sourceUrl ? `\n${diagnosis.sourceUrl}` : ''}`,
    diagnosis && evidence.length > 0 && '**Evidências anteriores**',
    ...evidence.map(item => `${item.observation_status} • ${item.claim}\n${item.source_url}\n${formatDate(item.observed_at)} • Evidência ${item.id}`),
    showDraft && !diagnosis && strategy && [
      '**Estratégia comercial**',
      `Como o negócio opera · ${strategy.businessModel}`,
      strategy.positioning && `Posicionamento · ${strategy.positioning}`,
      strategy.audience && `Público · ${strategy.audience}`,
      `Benefício principal · ${strategy.benefit}`,
      ...strategy.complements.map(item => `Complemento · ${item.offer} — ${item.benefit}`),
      `O que validar · ${strategy.validation}`
    ].filter(Boolean).join('\n'),
    showDraft && !diagnosis && `Escopo sugerido: ${dossier.scope}\nIdeia de abordagem do dossiê: ${dossier.outreach}\nPerguntas: ${dossier.questions.join(' / ')}\nObjeção: ${dossier.objection}`,
    ...previousDiagnoses.map(item => `**Diagnóstico anterior · versão ${item.version}**\n${item.diagnosis.observation}`),
    ...interactions.map(item => `${formatDate(item.occurred_at)} • ${item.summary}`)
  ].filter(Boolean).join('\n\n');
}

export async function diagnosisForm(db, id) {
  const lead = await row(db, `SELECT o.offer_type,COALESCE(d.version,0) AS version,
      COALESCE(d.content_json->'manualDiagnosis'->>'observation',e.claim,d.content_json->>'scope') AS observation,
      CASE WHEN d.content_json ? 'manualDiagnosis' THEN d.content_json->'manualDiagnosis'->>'sourceUrl'
        ELSE e.source_url END AS source_url
    FROM opportunities o
    LEFT JOIN LATERAL (SELECT version,content_json FROM dossiers WHERE opportunity_id=o.id ORDER BY version DESC LIMIT 1) d ON TRUE
    LEFT JOIN LATERAL (SELECT claim,source_url FROM evidence WHERE opportunity_id=o.id
      AND observation_status <> 'invalidated'
      ORDER BY (observation_status='verified') DESC,observed_at DESC,id LIMIT 1) e ON TRUE
    WHERE o.id=$1 AND ${active}
      AND NOT EXISTS (SELECT 1 FROM suppression_list s WHERE s.organization_id=o.organization_id)`, [id]);
  requireInput(lead, 'Escolha uma oportunidade ativa.');
  return lead;
}

export async function correctDiagnosis(db, id, expectedVersion, input, now) {
  const offer = cleanText(input.offer, 'a oferta', 80);
  const observation = cleanText(input.observation, 'o diagnóstico', 420);
  const sourceUrl = input.source?.trim() ? businessUrl(cleanText(input.source, 'a fonte', 1500)).href : null;
  const lead = await row(db, `SELECT o.offer_type,o.stage FROM opportunities o WHERE o.id=$1 AND ${active}
    AND NOT EXISTS (SELECT 1 FROM suppression_list s WHERE s.organization_id=o.organization_id) FOR UPDATE OF o`, [id]);
  requireInput(lead, 'Escolha uma oportunidade ativa.');
  const previous = await row(db, `SELECT id,version,content_json,approved_at FROM dossiers WHERE opportunity_id=$1
    ORDER BY version DESC LIMIT 1`, [id]);
  requireInput((previous?.version ?? 0) === expectedVersion, 'O diagnóstico já mudou. Abra Corrigir diagnóstico novamente.');
  const version = expectedVersion + 1;
  const content = { websiteStatus: previous?.content_json?.websiteStatus, manualDiagnosis: { observation, sourceUrl } };
  await db.query(`INSERT INTO dossiers (id,opportunity_id,version,content_json,approved_at,created_at)
    VALUES ($1,$2,$3,$4,$5,$6)`, [randomUUID(), id, version, JSON.stringify(content), previous?.approved_at ?? null, now]);
  try {
    await db.query('UPDATE opportunities SET offer_type=$2,updated_at=$3 WHERE id=$1', [id, offer, now]);
  } catch (error) {
    if (error.code !== '23505' || error.constraint !== 'opportunities_one_active_offer') throw error;
    throw new InputError('Já existe outra oportunidade ativa com essa oferta para este negócio.');
  }
  await audit(db, id, 'diagnostico_corrigido', now, { version, previousOffer: lead.offer_type, offer });
}

async function cancelTasks(db, ids) {
  await db.query(`UPDATE tasks SET status='cancelled',updated_at=now()
    WHERE opportunity_id=ANY($1::text[]) AND status IN ('pending','snoozed')`, [ids]);
  await db.query(`UPDATE relationship_jobs SET status='failed',note=NULL,lease_token=NULL,lease_until=NULL
    WHERE opportunity_id=ANY($1::text[]) AND status IN ('pending','processing')`, [ids]);
  await db.query(`UPDATE outbox SET status='failed',last_error='superseded',payload_json='{}'::jsonb,
    lease_token=NULL,lease_until=NULL,updated_at=now()
    WHERE (opportunity_id=ANY($1::text[]) OR task_id IN (
      SELECT id FROM tasks WHERE opportunity_id=ANY($1::text[]) AND status IN ('cancelled','completed')
    )) AND status IN ('pending','processing')`, [ids]);
}

async function change(db, verb, id, args, now, eventId, reviewOnly = false) {
  const identity = await row(db, 'SELECT organization_id FROM opportunities WHERE id=$1', [id]);
  requireInput(identity, 'Use o ID exato da oportunidade em /leads.');
  const org = identity.organization_id;
  await db.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [org]);
  const lead = await row(db, 'SELECT stage,organization_id FROM opportunities WHERE id=$1 FOR UPDATE', [id]);
  if (verb === 'parar') {
    requireInput(!args, 'Use /parar ID para registrar o pedido de não contato.');
    await db.query(`INSERT INTO suppression_list(id,organization_id,reason,created_at)
      VALUES ($1,$2,'Pedido de não contato',$3) ON CONFLICT DO NOTHING`, [randomUUID(), org, now]);
    const changed = await db.query(`UPDATE opportunities o SET stage='opted_out',next_action_at=NULL,review_at=NULL,
      waiting_reason=NULL,updated_at=$2 WHERE organization_id=$1 AND ${active} RETURNING id`, [org, now]);
    await cancelTasks(db, changed.rows.map(item => item.id));
    await audit(db, id, verb, now);
    return 'Pedido de não contato registrado para a empresa.';
  }
  requireInput(lead && !terminal.includes(lead.stage), 'A oportunidade já está encerrada.');
  if (reviewOnly) requireInput(lead.stage === 'needs_review', 'Essa oportunidade já saiu da revisão.');
  requireInput(!(await row(db, 'SELECT id FROM suppression_list WHERE organization_id=$1', [org])),
    'A empresa tem pedido de não contato registrado.');

  if (['ganho', 'perdido', 'descartar'].includes(verb)) {
    requireInput(args.startsWith('confirmar '), `Confirme com /${verb} ID confirmar ${verb === 'ganho' ? 'VALOR' : 'MOTIVO'}.`);
    if (verb !== 'descartar') requireInput(salesStages.includes(lead.stage), 'Registre o contato manual antes de encerrar uma negociação.');
    const value = args.slice('confirmar '.length);
    let cents = null;
    if (verb === 'ganho') {
      requireInput(/^\d{1,7}(?:[,.]\d{1,2})?$/.test(value), 'Informe o valor em reais, como 1200,00.');
      cents = Math.round(Number(value.replace(',', '.')) * 100);
    }
    const status = { ganho: 'won', perdido: 'lost', descartar: 'discarded' }[verb];
    const reason = verb === 'ganho' ? null : cleanText(value, 'o motivo', 300);
    await db.query(`UPDATE opportunities SET stage=$2,confirmed_value_cents=$3,loss_reason=$4,
      next_action_at=NULL,waiting_reason=NULL,review_at=NULL,updated_at=$5 WHERE id=$1`, [id, status, cents, reason, now]);
    await cancelTasks(db, [id]);
    await audit(db, id, verb, now);
    return cents === null ? 'Oportunidade encerrada.' : `Negócio ganho por ${money.format(cents / 100)}.`;
  }

  let stage = lead.stage;
  let next = now;
  let kind = 'initial_contact';
  let title = 'Avaliar e fazer abordagem manual';
  if (verb === 'aprovar') {
    requireInput(lead.stage === 'needs_review', 'A oportunidade precisa estar em revisão.');
    const [evidenceId, score, extra] = args.split(/\s+/);
    requireInput(!extra && (score === undefined || /^\d{1,2}$|^100$/.test(score)), 'A prioridade deve ser um inteiro de 0 a 100.');
    const dossier = await row(db, `SELECT id,version,content_json FROM dossiers WHERE opportunity_id=$1
      ORDER BY version DESC LIMIT 1`, [id]);
    if (dossier?.content_json?.manualDiagnosis) {
      requireInput(evidenceId === `v${dossier.version}`, 'Aprove o diagnóstico corrigido no card atualizado.');
    } else {
      const verified = await db.query(`UPDATE evidence SET observation_status='verified',confidence='high'
        WHERE id=$1 AND opportunity_id=$2 AND observation_status IN ('hypothesis','unknown')`, [evidenceId, id]);
      requireInput(verified.rowCount === 1, 'Informe o ID de uma evidência que você conferiu neste dossiê.');
    }
    if (dossier) await db.query('UPDATE dossiers SET approved_at=$2 WHERE id=$1', [dossier.id, now]);
    await db.query('UPDATE opportunities SET priority_score=COALESCE($2,priority_score),evidence_confidence=$3 WHERE id=$1',
      [id, score ?? null, dossier?.content_json?.manualDiagnosis ? 'medium' : 'high']);
    stage = 'ready_for_contact';
  } else {
    requireInput([...salesStages, 'ready_for_contact'].includes(lead.stage), 'Aprove o dossiê antes de registrar ações comerciais.');
    if (['resposta', 'proposta'].includes(verb)) requireInput(salesStages.includes(lead.stage), 'Registre a abordagem manual primeiro.');
    const [, date, note = ''] = /^(\S*)(?:\s+([\s\S]+))?$/.exec(args) ?? [];
    next = instant(date);
    requireInput(Date.parse(next) > +now, 'A próxima ação precisa estar no futuro.');
    kind = lead.stage === 'ready_for_contact' && verb === 'followup' ? 'initial_contact' : 'follow_up';
    title = kind === 'initial_contact' ? title : 'Retomar conversa manualmente';
    if (verb !== 'followup') {
      const description = cleanText(note, 'um resumo curto', 420);
      stage = { contato: lead.stage === 'ready_for_contact' ? 'contacted' : lead.stage, resposta: 'nurture', proposta: 'proposal' }[verb];
      await db.query(`INSERT INTO interactions (id,opportunity_id,direction,channel,summary,source_message_id,occurred_at,created_at)
        VALUES ($1,$2,$3,'whatsapp_manual',$4,$5,$6,$6)`,
      [randomUUID(), id, verb === 'resposta' ? 'prospect_to_operator' : 'operator_to_prospect', description, eventId, now]);
      await db.query(`UPDATE opportunities SET last_interaction_at=$2,
        last_human_contact_at=CASE WHEN $3 THEN $2 ELSE last_human_contact_at END,
        proposal_at=CASE WHEN $4 THEN $2 ELSE proposal_at END WHERE id=$1`,
      [id, now, verb !== 'resposta', verb === 'proposta']);
    }
  }
  const completedKinds = { aprovar: ['review'], contato: ['initial_contact', 'follow_up'], proposta: ['proposal'] }[verb];
  if (completedKinds) {
    await db.query(`UPDATE tasks SET status='completed',completed_at=$3,updated_at=$3
      WHERE opportunity_id=$1 AND kind=ANY($2::text[]) AND status='pending'`, [id, completedKinds, now]);
  }
  await cancelTasks(db, [id]);
  const task = randomUUID();
  await db.query(`INSERT INTO tasks(id,opportunity_id,title,kind,due_at,idempotency_key,created_at,updated_at)
    VALUES ($1,$2,$3,$4,$5,$1,$6,$6)`, [task, id, title, kind, next, now]);
  await db.query(`UPDATE opportunities SET stage=$2,next_action_at=$3,waiting_reason=NULL,review_at=NULL,
    updated_at=$4 WHERE id=$1`, [id, stage, next, now]);
  await audit(db, id, verb, now);
  const suggestion = verb === 'aprovar' ? '\nUse /mensagem com o mesmo ID para gerar o primeiro contato.' :
    verb === 'resposta' ? '\nUse /mensagem para preparar uma resposta com o contexto desta conversa.' : '';
  return `Atualizado. ${title} em ${formatDate(next)} (Maceió).${suggestion}`;
}

export async function reviewLead(db, id, action, evidenceKey, now, eventId) {
  if (action === 'reject') {
    return change(db, 'descartar', id, 'confirmar Descartada na triagem do Discord.', now, eventId, true);
  }
  requireInput(action === 'approve', 'Ação de revisão inválida.');
  if (/^v\d+$/.test(evidenceKey)) return change(db, 'aprovar', id, evidenceKey, now, eventId, true);
  const { rows } = await db.query(`SELECT id FROM evidence WHERE opportunity_id=$1 AND left(id,10)=$2
    AND observation_status IN ('hypothesis','unknown') LIMIT 2`, [id, evidenceKey]);
  requireInput(rows.length === 1, 'A evidência deste card mudou. Confira a lista atualizada.');
  return change(db, 'aprovar', id, rows[0].id, now, eventId, true);
}

export async function leadPage(db, page, { size = 15, run = null } = {}) {
  requireInput(Number.isSafeInteger(page) && page >= 1 && page <= 1000, 'Informe uma página de 1 a 1000.');
  const { rows } = await db.query(`SELECT o.id,o.stage,g.canonical_name,o.offer_type,o.priority_score,${cardEvidenceColumns}
    FROM opportunities o JOIN organizations g ON g.id=o.organization_id
    ${cardEvidenceJoins}
    WHERE ${active} ${run ? 'AND EXISTS (SELECT 1 FROM dossiers d WHERE d.opportunity_id=o.id AND d.generated_by_run_id=$3)' : ''}
    ORDER BY o.priority_score DESC NULLS LAST,o.next_action_at NULLS LAST,o.id LIMIT $1 OFFSET $2`,
  [size + 1, (page - 1) * size, ...(run ? [run] : [])]);
  return { leads: rows.slice(0, size), hasMore: rows.length > size && page < 1000 };
}

async function audit(db, id, action, now, payload = {}) {
  await db.query(`INSERT INTO audit_events(id,entity_type,entity_id,action,actor_type,occurred_at,payload_json)
    VALUES ($1,'opportunity',$2,$3,'owner',$4,$5)`, [randomUUID(), id, action, now, JSON.stringify(payload)]);
}

export async function command(db, text, now = new Date(), eventId = null) {
  const [, verb, id = '', args = ''] = /^\/([a-z]+)(?:@\w+)?(?:\s+(\S+))?(?:\s+([\s\S]+))?$/i.exec(text.trim()) ?? [];
  switch (verb?.toLowerCase()) {
    case 'start':
    case 'ajuda': return help;
    case 'guia': return guide;
    case 'lead': return leadDetails(db, id);
    case 'resumo': return summary(db, now);
    case 'hoje': {
      const tasks = await dueActions(db, now);
      return tasks.length ? tasks.slice(0, 12).map(task =>
        `${formatDate(task.due_at)} • ${task.canonical_name} • ${task.title}\n${task.opportunity_id}`).join('\n') : 'Nenhuma tarefa nas próximas 24 h.';
    }
    case 'leads': {
      const page = id ? Number(id) : 1;
      requireInput(!args, 'Informe somente o número da página.');
      const { leads, hasMore } = await leadPage(db, page);
      if (!leads.length) return page === 1 ? 'Nenhuma oportunidade ativa.' : 'Nenhuma oportunidade nesta página.';
      return [
        ...leads.map(lead => `${lead.canonical_name} • ${stageLabel[lead.stage] ?? lead.stage} • ${lead.offer_type}\n${lead.id}`),
        ...(hasMore ? [`Mais oportunidades em /leads pagina:${page + 1}`] : [])
      ].join('\n');
    }
    case 'aprovar':
    case 'contato':
    case 'resposta':
    case 'followup':
    case 'proposta':
    case 'ganho':
    case 'perdido':
    case 'descartar':
    case 'parar':
      return change(db, verb.toLowerCase(), id, args.trim(), now, eventId);
    default: return 'Identifique a oportunidade pelo ID e use um comando explícito. Consulte /ajuda.';
  }
}
