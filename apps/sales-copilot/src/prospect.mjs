import { enqueue } from './outbox.mjs';
import { row } from './db.mjs';
import { localDay } from './input.mjs';
import { createCampaign, research } from './research.mjs';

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

export async function prospect(pool, gateway, destination = null, retry = false) {
  await gateway.ready();
  const now = new Date();
  if (!(await row(pool, 'SELECT id FROM campaigns WHERE id=$1', [campaignId]))) {
    await createCampaign(pool, region, campaignId);
  }
  const result = await research(pool, campaignId, gateway.complete, now, true, retry);
  let message;
  if (result.status === 'succeeded') {
    const summary = `${result.reviewed} empresa(s) com fonte • ${result.submitted} proposta(s) válida(s) • ${result.rejected + result.discoveryRejected} resposta(s) descartada(s) por validação.`;
    const { rows } = await pool.query(`SELECT o.id,o.offer_type,o.priority_score,g.canonical_name
      FROM opportunities o JOIN organizations g ON g.id=o.organization_id
      WHERE o.id=ANY($1::text[]) ORDER BY o.priority_score DESC,g.canonical_name`, [result.written]);
    message = rows.length
      ? [`${rows.length} oportunidades de Maceió para revisar.\n${summary}`,
        ...rows.map(lead => `${lead.canonical_name} • ${lead.offer_type} • prioridade ${lead.priority_score}/100\n/lead ${lead.id}`)].join('\n\n')
      : result.submitted
        ? `${summary}\nTodas as propostas válidas já estavam no CRM ou foram bloqueadas.`
        : `${summary}\nNenhuma proposta passou pela qualificação nesta rodada.`;
  } else {
    const messages = {
      already_attempted: 'A rodada de Maceió já foi solicitada hoje. Veja o funil em /leads.',
      quota: 'A pesquisa parou por limite de uso do OpenClaw. O funil continua disponível em /leads.',
      search_inconclusive: 'O agente não devolveu empresas locais com uma fonte aceitável. A qualificação não foi iniciada.',
      invalid_response: result.detail ?? 'O agente devolveu um formato inválido. Nenhum dossiê foi gerado.',
      provider_timeout: 'A busca ultrapassou o prazo de resposta do modelo e foi cancelada.',
      provider_auth: 'O Gateway está pronto, mas o provedor recusou a autenticação do modelo.',
      provider_cancelled: 'A pesquisa foi cancelada antes de gravar dossiês.',
      provider_http_error: 'O Gateway recusou a execução da pesquisa. Consulte copilot-gateway.log.',
      gateway_transport: 'A conexão com o Gateway caiu durante a pesquisa. Consulte copilot-gateway.log.',
      provider_failure: 'O OpenClaw não concluiu a pesquisa. Confira o login do agente e a disponibilidade da busca.'
    };
    message = messages[result.status];
  }
  if (destination && result.status !== 'already_attempted') {
    await enqueue(pool, 'prospect_digest', `prospect:${destination}:${localDay(now)}:staged:${result.status}`, message, now, { destination });
  }
  return { ...result, message };
}
