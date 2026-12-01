import { enqueue } from './outbox.mjs';
import { row } from './db.mjs';
import { businessUrl, cleanText, localDay } from './input.mjs';
import { createCampaign, research } from './research.mjs';

const campaignId = 'prospect-maceio-al';
const region = {
  name: 'Prospecção local · Maceió',
  segment: 'Negócios, profissionais e organizações locais com oportunidades de aquisição, agendamento, orçamento ou operação',
  city: 'Maceió',
  region: 'AL',
  offers: ['Site institucional', 'Landing page', 'Sistema sob medida', 'Automação de processos'],
  sources: ['https://www.openstreetmap.org'],
  limit: 24
};

const segments = [
  { id: 'social', foco: 'Associações, cooperativas, institutos e projetos locais. Inclua equoterapia, inclusão, esporte, cultura e capacitação. Consulte Ipea, CNES, portais oficiais ou diretórios setoriais. Procure inscrições, atividades públicas e gestão de atendimentos.' },
  { id: 'services', foco: 'MEIs, autônomos e prestadores de serviços, como manutenção, construção, fotografia e produção de eventos. Procure processos de orçamento, despacho, reservas e atendimento.' },
  { id: 'health-education', foco: 'Clínicas, consultórios, profissionais independentes, escolas e cursos. Procure agendamento, turmas, matrículas, triagem e novas unidades.' },
  { id: 'commerce-tourism', foco: 'Comércio, turismo, alimentação, hospedagem e experiências locais. Procure campanhas, reservas, catálogos, pedidos e páginas de conversão.' }
];

export async function prospect(pool, gateway, destination = null, manual = false, requestedTarget = null) {
  const target = requestedTarget && {
    name: cleanText(requestedTarget.name, 'o nome do negócio', 160),
    url: requestedTarget.url ? businessUrl(cleanText(requestedTarget.url, 'um link público', 1500)).href : null
  };
  await gateway.ready();
  const now = new Date();
  if (!(await row(pool, 'SELECT id FROM campaigns WHERE id=$1', [campaignId]))) {
    await createCampaign(pool, region, campaignId);
  }
  await pool.query(`UPDATE campaigns SET max_daily_businesses=$2,updated_at=now()
    WHERE id=$1 AND max_daily_businesses < $2`, [campaignId, region.limit]);
  const focus = target ? [{ id: 'target', foco: 'Avaliação de um negócio informado pelo operador' }] : segments;
  const result = await research(pool, campaignId, gateway.complete, now, true, manual, focus, target);
  let message;
  let reviewSummary;
  if (result.status === 'succeeded') {
    const summary = `${result.reviewed} negócios e organizações inéditos com fonte • ${result.submitted} propostas válidas • ${result.repeated} repetidos • ${result.rejected + result.discoveryRejected} descartes na validação.` +
      (result.incomplete ? ` ${result.incomplete} lote(s) não concluído(s).` : '');
    const { rows } = await pool.query(`SELECT o.id,o.offer_type,o.priority_score,g.canonical_name
      FROM opportunities o JOIN organizations g ON g.id=o.organization_id
      WHERE o.id=ANY($1::text[]) ORDER BY o.priority_score DESC,g.canonical_name`, [result.written]);
    if (rows.length) reviewSummary = target ? 'Negócio avaliado e adicionado para revisão.'
      : `${rows.length} oportunidades de Maceió para revisar.\n${summary}`;
    message = rows.length
      ? [`${reviewSummary}\nAbra um /lead para conferir a fonte e gerar a primeira mensagem. Veja o fluxo em /guia.`,
        ...rows.map(lead => `${lead.canonical_name} • ${lead.offer_type} • prioridade ${lead.priority_score}/100\n/lead ${lead.id}`)].join('\n\n')
      : result.submitted
        ? `${summary}\nTodas as propostas válidas já estavam no CRM ou foram bloqueadas.`
        : target ? 'O agente encontrou o negócio, mas as fontes não sustentaram uma oportunidade para revisar.'
          : `${summary}\nNenhuma proposta passou pela qualificação nesta rodada.`;
  } else {
    const messages = {
      already_attempted: 'A rodada automática de Maceió já foi solicitada hoje. Veja o funil em /leads.',
      research_running: 'Já tem uma prospecção em andamento. Aguarde o resultado antes de iniciar outra.',
      target_existing: result.existingId ? 'Esse negócio já tem uma oportunidade no CRM.'
        : 'Esse negócio já consta no histórico do CRM.',
      no_new_businesses: `A rodada encontrou ${result.repeated} registro(s) repetido(s) e nenhum negócio inédito com fonte.`,
      quota: 'A pesquisa parou por limite de uso do OpenClaw. O funil continua disponível em /leads.',
      search_inconclusive: target ? 'Não consegui confirmar esse negócio com uma fonte aceitável em Maceió. Tente fornecer o site ou o perfil público.'
        : 'O agente não devolveu negócios locais com uma fonte aceitável. A qualificação não foi iniciada.',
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
  if (destination && !['already_attempted', 'research_running'].includes(result.status)) {
    await enqueue(pool, 'prospect_digest', `prospect:${destination}:${result.runId ?? localDay(now)}:${result.status}`, message, now, { destination });
  }
  return { ...result, message, reviewSummary };
}
