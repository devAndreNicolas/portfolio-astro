import { enqueue } from './outbox.mjs';
import { row } from './db.mjs';
import { localDay, requireInput } from './input.mjs';
import { createCampaign, research, runOpenClaw } from './research.mjs';

const campaignId = 'prospect-maceio-al';
const region = {
  name: 'Prospecção local · Maceió',
  segment: 'Pequenos negócios locais com demanda de aquisição, agendamento, orçamento ou operação',
  city: 'Maceió',
  region: 'AL',
  offers: ['Site institucional', 'Landing page', 'Sistema sob medida', 'Automação de processos'],
  sources: ['https://www.openstreetmap.org'],
  limit: 5
};

export async function prospect(pool, env, destination = null, now = new Date()) {
  requireInput(env.SALES_OPENCLAW_ENTRY, 'Configure a instalação local do OpenClaw para pesquisar.');
  if (!(await row(pool, 'SELECT id FROM campaigns WHERE id=$1', [campaignId]))) {
    await createCampaign(pool, region, campaignId);
  }
  const result = await research(pool, campaignId, (prompt, id) => runOpenClaw(prompt, id, env), now, true);
  let message;
  if (result.status === 'succeeded') {
    const { rows } = await pool.query(`SELECT o.id,o.offer_type,o.priority_score,g.canonical_name
      FROM opportunities o JOIN organizations g ON g.id=o.organization_id
      WHERE o.id=ANY($1::text[]) ORDER BY o.priority_score DESC,g.canonical_name`, [result.written]);
    message = rows.length
      ? [`${rows.length} oportunidades de Maceió para revisar.`,
        ...rows.map(lead => `${lead.canonical_name} • ${lead.offer_type} • prioridade ${lead.priority_score}/100\n/lead ${lead.id}`)].join('\n\n')
      : 'Busca concluída. Nenhuma nova oportunidade atendeu aos critérios nesta rodada.';
  } else {
    const messages = {
      already_attempted: 'A rodada de Maceió já foi solicitada hoje. Veja o funil em /leads.',
      quota: 'A pesquisa parou por limite de uso do OpenClaw. O funil continua disponível em /leads.',
      invalid_response: 'A resposta da pesquisa não passou na validação de fontes e sinais. Nenhum dossiê foi gravado nesta rodada.',
      provider_failure: 'O OpenClaw não concluiu a pesquisa. Confira o login do agente e a disponibilidade da busca.'
    };
    message = messages[result.status];
  }
  if (destination && result.status !== 'already_attempted') {
    await enqueue(pool, 'prospect_digest', `prospect:${destination}:${localDay(now)}:${result.status}`, message, now, { destination });
  }
  return { ...result, message };
}
