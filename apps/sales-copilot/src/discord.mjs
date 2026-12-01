import {
  ApplicationCommandOptionType, ButtonStyle, ChannelType, Client, ComponentType, Events, GatewayIntentBits,
  MessageFlags, PermissionFlagsBits, TextInputStyle, escapeMarkdown
} from 'discord.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { command, correctDiagnosis, diagnosisForm, dueActions, leadDetails, leadPage, reviewLead, salesStages, stageLabel } from './crm.mjs';
import { row, transaction } from './db.mjs';
import { businessUrl, formatDate, InputError, localDay, requireInput } from './input.mjs';
import { messageScenarios } from './relationship.mjs';

const destination = 'owner_discord';
const option = (name, description, type = ApplicationCommandOptionType.String, required = true) =>
  ({ name, description, type, required });
const id = option('id', 'ID da oportunidade');
const date = option('data', 'Data confirmada com fuso, como 2027-01-12T09:00-03:00');
const summary = option('resumo', 'Resumo curto, sem dados pessoais');
const confirm = option('confirmar', 'Confirme o encerramento', ApplicationCommandOptionType.Boolean);
const reason = option('motivo', 'Motivo do encerramento');
const definitions = {
  ajuda: ['Comandos disponíveis'],
  menu: ['Atalhos do Sales Copilot'],
  guia: ['Guia rápido de uso do Sales Copilot'],
  hoje: ['Tarefas vencidas e próximas ações'],
  leads: ['Oportunidades ativas',
    { ...option('pagina', 'Página da lista', ApplicationCommandOptionType.Integer, false), min_value: 1, max_value: 1000 }],
  lead: ['Dossiê, fontes e histórico', id],
  aprovar: ['Aprovar dossiê após conferir a fonte', id, option('evidencia', 'ID da evidência'),
    { ...option('nota', 'Prioridade opcional', ApplicationCommandOptionType.Integer, false), min_value: 0, max_value: 100 }],
  contato: ['Registrar contato manual', id, summary,
    { ...date, required: false, description: 'Data combinada. Em branco, agenda um lembrete em 3 dias úteis.' }],
  resposta: ['Registrar resposta e agendar retorno', id, date, summary],
  followup: ['Reagendar a próxima ação', id, date],
  proposta: ['Registrar proposta enviada', id, date, summary],
  ganho: ['Registrar negócio ganho', id, confirm, option('valor', 'Valor em reais, como 1200,00')],
  perdido: ['Registrar negócio perdido', id, confirm, reason],
  descartar: ['Descartar oportunidade', id, confirm, reason],
  parar: ['Registrar pedido de não contato', id],
  resumo: ['Atividade comercial nos últimos sete dias'],
  prospectar: ['Pesquisar e priorizar oportunidades reais de Maceió'],
  avaliar: ['Pesquisar um negócio específico e colocar a oportunidade em revisão',
    { ...option('negocio', 'Nome público do negócio'), max_length: 160 },
    { ...option('link', 'Site ou perfil público em HTTPS', ApplicationCommandOptionType.String, false), max_length: 1500 }],
  mensagem: ['Gerar uma mensagem de WhatsApp para revisar', id,
    { ...option('situacao', 'Situação da conversa', ApplicationCommandOptionType.String, false),
      choices: Object.entries(messageScenarios).map(([value, [name]]) => ({ name, value })) },
    option('contexto', 'Resumo breve da conversa, sem dados pessoais', ApplicationCommandOptionType.String, false)],
  interpretar: ['Analisar um resumo com IA para revisão', id, summary]
};

export function discordSettings(env) {
  const { SALES_DISCORD_TOKEN: token, SALES_DISCORD_GUILD_ID: guild, SALES_DISCORD_CHANNEL_ID: channel,
    SALES_DISCORD_OWNER_ID: owner } = env;
  requireInput(token?.trim() && [guild, channel, owner].every(value => /^\d{17,20}$/.test(value ?? '')),
    'Configure o token e os IDs de servidor, canal e usuário do Discord.');
  return { token: token.trim(), guild, channel, owner };
}

function messageParts(text) {
  const parts = [];
  let remaining = text;
  while (remaining.length > 1900) {
    const newline = remaining.lastIndexOf('\n', 1900);
    const cut = newline >= 900 ? newline + 1 : 1900;
    parts.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  parts.push(remaining);
  return parts.map(content => ({ content, allowedMentions: { parse: [] } }));
}

function isPrivateChannel(channel, settings) {
  return channel?.type === ChannelType.GuildText && channel.id === settings.channel && channel.guildId === settings.guild
    && channel.permissionsFor(channel.guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel) === false;
}

const noMentions = { parse: [] };
const label = content => ({ type: ComponentType.TextDisplay, content });
const actionRow = components => ({ type: ComponentType.ActionRow, components });
const button = (text, style, custom_id, emoji) => ({
  type: ComponentType.Button, label: text, style, custom_id, ...(emoji && { emoji: { name: emoji } })
});
const idPattern = /^[a-z0-9-]{1,36}$/i;
const messageChoices = Object.entries(messageScenarios)
  .filter(([value]) => value !== 'inicial').map(([value, [name]]) => ({ label: name, value }));

const leadActions = {
  contato: { label: 'Registrar contato', date: true, note: 'Resumo do que você enviou' },
  resposta: { label: 'Registrar resposta recebida', date: true, note: 'Resumo do que o cliente respondeu' },
  interpretar: { label: 'Analisar resposta com IA', note: 'Resumo da resposta, sem dados pessoais' },
  followup: { label: 'Reagendar retorno', date: true },
  proposta: { label: 'Registrar proposta enviada', date: true, note: 'Resumo da proposta enviada' },
  ganho: { label: 'Marcar como ganho', note: 'Valor fechado em reais', confirm: true },
  perdido: { label: 'Marcar como perdido', note: 'Motivo da perda', confirm: true },
  descartar: { label: 'Descartar oportunidade', note: 'Motivo do descarte', confirm: true },
  parar: { label: 'Registrar pedido de não contato' }
};

function textField(id, caption, options) {
  return { type: ComponentType.Label, label: caption,
    component: { type: ComponentType.TextInput, custom_id: id, style: TextInputStyle.Short, required: true, ...options } };
}

function maceioDate(value) {
  const local = /^(\d{2})\/(\d{2})\/(\d{4})[ \t]+(\d{2}:\d{2})$/.exec(value.trim());
  return local ? `${local[3]}-${local[2]}-${local[1]}T${local[4]}:00-03:00` : value.trim();
}

function contactFollowUp(value, now) {
  if (value?.trim()) return maceioDate(value);
  const day = new Date(`${localDay(now)}T00:00:00Z`);
  for (let remaining = 3; remaining > 0;) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() > 0 && day.getUTCDay() < 6) remaining--;
  }
  return `${day.toISOString().slice(0, 10)}T09:00:00-03:00`;
}

function showLeadActionForm(interaction, customId, verb) {
  const form = leadActions[verb];
  const fields = [];
  if (form.date) {
    const optional = verb === 'contato';
    const field = textField('data', optional ? 'Data combinada para retorno' : 'Quando você quer retomar?',
      { placeholder: 'DD/MM/AAAA HH:mm', max_length: 35, required: !optional });
    field.description = optional ? 'Em branco, o lembrete fica para daqui a 3 dias úteis às 9h.' : 'Use seu horário local de Maceió.';
    fields.push(field);
  }
  if (form.note) fields.unshift(textField('nota', form.note, verb === 'ganho'
    ? { placeholder: '1200,00', max_length: 12 } : { style: TextInputStyle.Paragraph, max_length: form.confirm ? 300 : 420 }));
  const title = form.confirm ? `Confirmar · ${form.label}` : form.label;
  return interaction.showModal({ custom_id: `${customId}:${verb}`, title, components: fields });
}

async function recordInteraction(db, interaction, now) {
  const inserted = await db.query(`INSERT INTO inbox_updates (provider,external_update_id,processed_at)
    VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [`discord:${interaction.applicationId}`, interaction.id, now]);
  return inserted.rowCount > 0;
}

async function leadCards(db, page, run, draftEnabled, heading = '', notice = '', now = new Date()) {
  const scope = run ?? 'all';
  const today = scope === 'today';
  const size = 3;
  let leads;
  let hasMore;
  if (today) {
    const tasks = await dueActions(db, now);
    const byLead = new Map();
    for (const task of tasks) {
      if (!byLead.has(task.opportunity_id)) byLead.set(task.opportunity_id, { ...task, id: task.opportunity_id });
    }
    const offset = (page - 1) * size;
    leads = [...byLead.values()].slice(offset, offset + size);
    hasMore = byLead.size > offset + size;
  } else {
    ({ leads, hasMore } = await leadPage(db, page, { size, run }));
  }
  const cards = leads.map(lead => {
    const action = (kind, extra = '') => `sc:${kind}:${scope}:${page}:${lead.id}${extra}`;
    const buttons = [button('Dossiê', ButtonStyle.Secondary, action('info')),
      button('Corrigir diagnóstico', ButtonStyle.Secondary, action('correct'), '✏️')];
    let sourceAvailable = false;
    if (lead.source_url) {
      try {
        const url = businessUrl(lead.source_url).href;
        buttons.unshift({ type: ComponentType.Button, style: ButtonStyle.Link, label: 'Fonte', url });
        sourceAvailable = true;
      } catch (error) {
        if (!(error instanceof InputError)) throw error;
      }
    }
    if (lead.stage === 'needs_review') {
      const evidenceKey = lead.diagnosis_version ? `v${lead.diagnosis_version}` : sourceAvailable && lead.evidence_id?.slice(0, 10);
      if (evidenceKey) buttons.push(button('Aprovar', ButtonStyle.Success, action('approve', `:${evidenceKey}`), '✅'));
      buttons.push(button('Rejeitar', ButtonStyle.Danger, action('reject'), '✖️'));
    }
    if (draftEnabled && lead.stage === 'ready_for_contact') {
      buttons.push(button('Mensagem', ButtonStyle.Primary, action('first'), '💬'));
    } else if (draftEnabled && salesStages.includes(lead.stage)) {
      buttons.push(button('Mensagem', ButtonStyle.Primary, action('scenarios'), '💬'));
    }
    if (lead.stage === 'ready_for_contact' || salesStages.includes(lead.stage)) {
      buttons.push(button('Registrar contato', ButtonStyle.Success, action('sent')));
    }
    buttons.push(button('Ações', ButtonStyle.Secondary, action('actions')));
    const title = escapeMarkdown(lead.canonical_name.replace(/\s+/g, ' '));
    const stage = lead.stage === 'nurture' ? 'Resposta registrada · Retorno agendado' : stageLabel[lead.stage];
    const description = escapeMarkdown([lead.offer_type, stage, lead.priority_score != null && `Prioridade ${lead.priority_score}/100`].filter(Boolean).join(' · '));
    const claim = lead.claim ? `\n${lead.diagnosis_version ? '**Seu diagnóstico**\n' : ''}${escapeMarkdown(lead.claim)}` : '';
    const task = today ? `\n${escapeMarkdown(lead.title)} · ${formatDate(lead.due_at)}` : '';
    return { type: ComponentType.Container, components: [
      label(`**${title}**\n${description}${task}${claim}`),
      actionRow(buttons.slice(0, 5)),
      ...(buttons.length > 5 ? [actionRow(buttons.slice(5))] : [])
    ] };
  });
  const nav = [];
  if (page > 1) nav.push(button('Anterior', ButtonStyle.Secondary, `sc:page:${scope}:${page - 1}`));
  if (hasMore) nav.push(button('Próxima', ButtonStyle.Primary, `sc:page:${scope}:${page + 1}`));
  nav.push(button('Atualizar', ButtonStyle.Secondary, `sc:page:${scope}:${page}`));
  nav.push(button('Menu', ButtonStyle.Secondary, 'sc:home'));
  const [title, ...summary] = (heading || (today ? 'Tarefas vencidas e próximas 24 horas'
    : run ? 'Resultados desta prospecção' : 'Oportunidades ativas')).split('\n');
  return { flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions, components: [
    label([`**${title}**`, ...summary, `Página ${page}`, notice].filter(Boolean).join('\n')),
    ...cards,
    ...(!cards.length ? [label(today ? 'Nenhuma tarefa nesta página.' : 'Nenhuma oportunidade nesta página.')] : []),
    actionRow(nav)
  ] };
}

function homeView(discoverEnabled) {
  const buttons = [
    button('Fila de leads', ButtonStyle.Primary, 'sc:home:leads'),
    button('Tarefas de hoje', ButtonStyle.Secondary, 'sc:home:today'),
    button('Resumo', ButtonStyle.Secondary, 'sc:home:summary')
  ];
  if (discoverEnabled) {
    buttons.unshift(button('Prospectar', ButtonStyle.Success, 'sc:home:prospect'));
    buttons.splice(1, 0, button('Avaliar negócio', ButtonStyle.Secondary, 'sc:home:evaluate'));
  }
  return { flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions, components: [
    label('**Sales Copilot**\nEscolha o que você quer fazer agora.'),
    actionRow(buttons)
  ] };
}

async function replyText(interaction, text, components) {
  const [first, ...rest] = messageParts(text);
  await interaction.editReply(components ? { ...first, components } : first);
  for (const part of rest) await interaction.followUp({ ...part, flags: MessageFlags.Ephemeral });
}

function replyDraft(interaction, result, id, scope = 'all', page = 1) {
  if (typeof result === 'string') return replyText(interaction, result);
  return replyText(interaction, result.text, result.canRegisterContact && idPattern.test(id) ? [
    actionRow([button('Registrar contato', ButtonStyle.Success, `sc:sentmsg:${scope}:${page}:${id}`)])
  ] : undefined);
}

async function showResearchResult(pool, interaction, outcome, draftEnabled) {
  if (outcome?.reviewSummary && idPattern.test(outcome.runId)) {
    return interaction.editReply(await leadCards(pool, 1, outcome.runId, draftEnabled, outcome.reviewSummary));
  }
  if (outcome?.existingId && idPattern.test(outcome.existingId)) {
    return interaction.editReply({ content: outcome.message, allowedMentions: noMentions,
      components: [actionRow([button('Abrir dossiê', ButtonStyle.Secondary, `sc:info:all:1:${outcome.existingId}`)])] });
  }
  return replyText(interaction, typeof outcome === 'string' ? outcome : outcome.message);
}

async function acceptHomeComponent(pool, interaction, discover, draft, now) {
  const [, , view] = interaction.customId.split(':');
  if (interaction.isButton?.() && ['open', 'reminder'].includes(view)) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(view === 'open' ? homeView(Boolean(discover))
      : await leadCards(pool, 1, 'today', Boolean(draft), '', '', now));
    return true;
  }
  if (interaction.isButton?.() && view === 'evaluate' && discover) {
    await interaction.showModal({ custom_id: 'sc:home:evaluate', title: 'Avaliar negócio em Maceió', components: [
      textField('negocio', 'Nome público do negócio', { max_length: 160 }),
      textField('link', 'Site ou perfil público', { max_length: 1500, required: false })
    ] });
    return true;
  }
  const isEvaluation = interaction.isModalSubmit?.() && view === 'evaluate';
  if (discover && (isEvaluation || (interaction.isButton?.() && view === 'prospect'))) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      const target = isEvaluation ? {
        name: interaction.fields.getTextInputValue('negocio'),
        url: interaction.fields.getTextInputValue('link')
      } : undefined;
      await showResearchResult(pool, interaction, await discover(target), Boolean(draft));
    } catch (error) {
      await replyText(interaction, error instanceof InputError ? error.message : 'Falha ao pesquisar. Tente novamente.');
      if (!(error instanceof InputError)) throw error;
    }
    return true;
  }
  if (!interaction.isButton?.() || (view && !['leads', 'today', 'summary'].includes(view))) return false;
  await interaction.deferUpdate();
  let payload;
  if (view === 'leads' || view === 'today') {
    payload = await leadCards(pool, 1, view === 'today' ? 'today' : null, Boolean(draft), '', '', now);
  } else if (view === 'summary') {
    payload = { flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions, components: [
      label(await command(pool, '/resumo', now)),
      actionRow([button('Menu', ButtonStyle.Secondary, 'sc:home')])
    ] };
  } else {
    payload = homeView(Boolean(discover));
  }
  await interaction.editReply(payload);
  return true;
}

async function acceptLeadComponent(pool, interaction, draft, now, interpret) {
  const [, action, scope, pageValue, id, extra] = interaction.customId.split(':');
  const run = scope === 'all' ? null : scope;
  const page = Number(pageValue);
  const identityOk = scope && idPattern.test(scope) && Number.isInteger(page) && page >= 1 && page <= 1000;
  if (!identityOk || (action !== 'page' && (!id || !idPattern.test(id)))) return false;
  const actionId = kind => `sc:${kind}:${scope}:${page}:${id}`;
  const back = button('Voltar à lista', ButtonStyle.Secondary, `sc:page:${scope}:${page}`);
  if (interaction.isButton?.() && ['sent', 'sentmsg'].includes(action)) {
    await showLeadActionForm(interaction, actionId(action === 'sentmsg' ? 'recordmsg' : 'record'), 'contato');
    return true;
  }
  if (interaction.isButton?.() && action === 'actions') {
    await interaction.deferUpdate();
    const lead = await row(pool, `SELECT o.stage,g.canonical_name FROM opportunities o
      JOIN organizations g ON g.id=o.organization_id WHERE o.id=$1`, [id]);
    if (!lead || ['won', 'lost', 'discarded', 'opted_out'].includes(lead.stage)) {
      await interaction.editReply(await leadCards(pool, page, run, Boolean(draft), '', 'A oportunidade já saiu da fila ativa.', now));
      return true;
    }
    const options = ['descartar', 'parar'];
    if (lead.stage === 'ready_for_contact' || salesStages.includes(lead.stage)) options.unshift('contato', 'followup');
    if (salesStages.includes(lead.stage)) options.splice(1, 0, ...(interpret ? ['interpretar'] : []), 'resposta', 'proposta', 'ganho', 'perdido');
    await interaction.editReply({ flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions,
      components: [
        label(`**Ações · ${escapeMarkdown(lead.canonical_name)}**\nEscolha o que aconteceu nesta oportunidade.`),
        actionRow([{ type: ComponentType.StringSelect, custom_id: actionId('choose'), placeholder: 'Escolher ação',
          options: options.map(value => ({
            label: value === 'resposta' && lead.stage === 'nurture' ? 'Registrar nova resposta' : leadActions[value].label,
            value
          })) }]),
        actionRow([back])
      ] });
    return true;
  }
  if (interaction.isStringSelectMenu?.() && action === 'choose') {
    const verb = interaction.values[0];
    if (!Object.hasOwn(leadActions, verb)) return false;
    if (verb === 'parar') {
      await interaction.update({ flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions, components: [
        label('**Confirmar pedido de não contato**\nO CRM vai bloquear novas abordagens a este negócio e cancelar os lembretes pendentes.'),
        actionRow([button('Confirmar bloqueio', ButtonStyle.Danger, actionId('stop')), back])
      ] });
    } else {
      await showLeadActionForm(interaction, actionId('record'), verb);
    }
    return true;
  }
  if (interaction.isButton?.() && action === 'correct') {
    try {
      const current = await diagnosisForm(pool, id);
      const field = (key, caption, value, max_length, style, required) => ({
        type: ComponentType.Label, label: caption,
        component: { type: ComponentType.TextInput, custom_id: key, max_length, style, required,
          ...(value && value.length <= max_length && { value }) }
      });
      await interaction.showModal({ custom_id: `sc:save:${scope}:${page}:${id}:${current.version}`,
        title: 'Corrigir diagnóstico',
        components: [
          field('oferta', 'Oferta adequada ao negócio', current.offer_type, 80, TextInputStyle.Short, true),
          field('diagnostico', 'Seu diagnóstico', current.observation, 420, TextInputStyle.Paragraph, true),
          field('fonte', 'Link da fonte, se houver', current.source_url, 1500, TextInputStyle.Short, false)
        ] });
    } catch (error) {
      await interaction.reply({ content: error instanceof InputError ? error.message : 'Falha ao abrir o diagnóstico. Tente novamente.',
        flags: MessageFlags.Ephemeral, allowedMentions: noMentions });
      if (!(error instanceof InputError)) throw error;
    }
    return true;
  }
  if (interaction.isStringSelectMenu?.() && action === 'select') {
    const scenario = interaction.values[0];
    if (!messageChoices.some(choice => choice.value === scenario)) return false;
    await interaction.showModal({
      custom_id: `sc:draft:${scope}:${page}:${id}:${scenario}`,
      title: 'Mensagem de WhatsApp',
      components: [{ type: ComponentType.Label, label: 'Contexto da conversa',
        description: 'Resuma o que aconteceu, sem dados pessoais.',
        component: { type: ComponentType.TextInput, custom_id: 'contexto', style: TextInputStyle.Paragraph, max_length: 420,
          required: ['interesse', 'duvida', 'objecao', 'preco', 'recusa'].includes(scenario) } }]
    });
    return true;
  }
  const isCorrection = interaction.isModalSubmit?.() && action === 'save' && /^\d{1,10}$/.test(extra);
  const fromDraft = action === 'recordmsg' && extra === 'contato';
  const isRecord = interaction.isModalSubmit?.() && (fromDraft || (action === 'record' && Object.hasOwn(leadActions, extra) && extra !== 'parar'));
  const isStop = interaction.isButton?.() && action === 'stop';
  if (isCorrection || isRecord || isStop || (interaction.isButton?.() && ['approve', 'reject', 'page'].includes(action))) {
    if (fromDraft) await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    else await interaction.deferUpdate();
    let notice = '';
    try {
      if (isRecord || isStop) {
        const verb = isStop ? 'parar' : extra;
        const form = leadActions[verb];
        const date = form.date ? interaction.fields.getTextInputValue('data') : '';
        const args = [form.confirm && 'confirmar',
          verb === 'contato' ? contactFollowUp(date, now) : form.date && maceioDate(date),
          form.note && interaction.fields.getTextInputValue('nota')].filter(Boolean);
        notice = await transaction(pool, async db => {
          if (!(await recordInteraction(db, interaction, now))) return 'Esta ação já foi registrada.';
          if (verb === 'interpretar') {
            requireInput(interpret, 'A análise por IA precisa do agente de relacionamento configurado.');
            return interpret(db, id, args[0], destination);
          }
          return command(db, [`/${verb}`, id, ...args].join(' '), now, `discord:${interaction.id}`);
        });
      } else if (isCorrection) {
        const field = name => interaction.fields.getTextInputValue(name);
        await transaction(pool, db => correctDiagnosis(db, id, Number(extra),
          { offer: field('oferta'), observation: field('diagnostico'), source: field('fonte') }, now));
        notice = 'Diagnóstico atualizado. O agente usa esta versão nas próximas mensagens.';
      } else if (action !== 'page') {
        await transaction(pool, db => reviewLead(db, id, action, extra, now, `discord:${interaction.id}`));
        notice = action === 'approve' ? 'Oportunidade aprovada.' : 'Oportunidade rejeitada e removida da fila.';
      }
    } catch (error) {
      if (!(error instanceof InputError)) {
        const content = 'Falha ao atualizar a oportunidade. Confira a fila e tente novamente.';
        if (fromDraft) await replyText(interaction, content);
        else await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
        throw error;
      }
      notice = error.message;
    }
    await interaction.editReply(await leadCards(pool, page, run, Boolean(draft), '', notice, now));
    return true;
  }
  if (interaction.isButton?.() && action === 'scenarios') {
    await interaction.reply({ content: 'Escolha a situação da conversa.', flags: MessageFlags.Ephemeral, allowedMentions: noMentions,
      components: [actionRow([{ type: ComponentType.StringSelect, custom_id: `sc:select:${scope}:${page}:${id}`,
        placeholder: 'Selecionar situação', options: messageChoices }])] });
    return true;
  }
  const isDraft = (interaction.isButton?.() && action === 'first') || (interaction.isModalSubmit?.() && action === 'draft');
  if (!isDraft && !(interaction.isButton?.() && action === 'info')) return false;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    if (isDraft) requireInput(draft, 'O gerador de mensagens precisa do agente de relacionamento configurado.');
    if (isDraft) {
      const result = await draft(id, action === 'first' ? 'inicial' : extra,
        action === 'draft' ? interaction.fields.getTextInputValue('contexto') : null);
      await replyDraft(interaction, result, id, scope, page);
    } else {
      await replyText(interaction, await leadDetails(pool, id));
    }
  } catch (error) {
    await replyText(interaction, error instanceof InputError ? error.message : 'Falha temporária ao abrir a ação. Tente novamente.');
    if (!(error instanceof InputError)) throw error;
  }
  return true;
}

export async function acceptDiscordCommand(pool, interaction, settings, interpret, now = new Date(), discover = null, draft = null) {
  if (interaction.guildId !== settings.guild ||
    interaction.channelId !== settings.channel || interaction.user.id !== settings.owner ||
    !isPrivateChannel(interaction.channel, settings)) return false;
  if (!interaction.isChatInputCommand()) {
    if (interaction.customId === 'sc:home' || interaction.customId?.startsWith('sc:home:')) {
      return acceptHomeComponent(pool, interaction, discover, draft, now);
    }
    return interaction.customId?.startsWith('sc:') ? acceptLeadComponent(pool, interaction, draft, now, interpret) : false;
  }
  const verb = interaction.commandName;
  if (!Object.hasOwn(definitions, verb)) return false;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  let response;
  try {
    if (verb === 'prospectar' || verb === 'avaliar') {
      requireInput(discover, 'A pesquisa ainda não foi configurada neste worker.');
      const target = verb === 'avaliar' ? {
        name: interaction.options.get('negocio')?.value,
        url: interaction.options.get('link')?.value
      } : undefined;
      await showResearchResult(pool, interaction, await discover(target), Boolean(draft));
      return true;
    } else if (verb === 'menu') {
      await interaction.editReply(homeView(Boolean(discover)));
      return true;
    } else if (verb === 'leads' || verb === 'hoje') {
      const page = verb === 'leads' ? interaction.options.get('pagina')?.value ?? 1 : 1;
      await interaction.editReply(await leadCards(pool, page, verb === 'hoje' ? 'today' : null, Boolean(draft), '', '', now));
      return true;
    } else if (verb === 'mensagem') {
      requireInput(draft, 'O gerador de mensagens precisa do agente de relacionamento configurado.');
      const values = ['id', 'situacao', 'contexto'].map(name => interaction.options.get(name)?.value);
      await replyDraft(interaction, await draft(values[0], values[1] ?? 'inicial', values[2]), values[0]);
      return true;
    } else if (verb === 'guia') {
      const [first, ...rest] = messageParts(await command(null, '/guia', now));
      await interaction.editReply({ ...first,
        components: [actionRow([button('Abrir menu', ButtonStyle.Primary, 'sc:home:open')])] });
      for (const part of rest) await interaction.followUp({ ...part, flags: MessageFlags.Ephemeral });
      return true;
    } else response = await transaction(pool, async db => {
      if (!(await recordInteraction(db, interaction, now))) return 'Este comando já foi processado.';
      const [, ...options] = definitions[verb];
      const values = options.map(option => interaction.options.get(option.name)?.value);
      if (verb === 'interpretar') {
        requireInput(interpret, 'A análise por IA ainda não está disponível. Use /resposta para registrar o retorno.');
        return interpret(db, values[0], values[1], destination);
      }
      if (verb === 'contato') {
        const [id, note, date] = values;
        return command(db, `/contato ${id} ${contactFollowUp(date, now)} ${note}`, now, `discord:${interaction.id}`);
      }
      const tokens = values.map(value => typeof value === 'boolean' ? (value ? 'confirmar' : '') : value);
      if (options.some(option => option.name === 'confirmar')) {
        requireInput(values[1] === true, 'Marque o campo confirmar para encerrar a oportunidade.');
      }
      return command(db, [`/${verb}`, ...tokens].join(' '), now, `discord:${interaction.id}`);
    });
  } catch (error) {
    if (!(error instanceof InputError)) {
      await interaction.editReply('Falha ao consultar o CRM. Confira o estado com /lead antes de repetir uma atualização.');
      throw error;
    }
    response = error.message;
  }
  await replyText(interaction, response);
  return true;
}

export async function connectDiscord(pool, settings, interpret, wake, discover, draft) {
  const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } });
  client.on(Events.Error, () => console.error('Falha temporária na conexão com o Discord.'));
  client.on(Events.InteractionCreate, async interaction => {
    try {
      if (await acceptDiscordCommand(pool, interaction, settings, interpret, new Date(), discover, draft)) wake();
    } catch (error) {
      const code = Number.isInteger(error.code) ? ` (${error.code})` : '';
      console.error(`Falha ao processar um comando do Discord${code}.`);
    }
  });
  const ready = new Promise(resolve => client.once(Events.ClientReady, resolve));
  try {
    await Promise.race([
      client.login(settings.token).then(() => ready),
      sleep(40_000, null, { ref: false }).then(() => { throw new Error('discord_connection_timeout'); })
    ]);
    const channel = await client.channels.fetch(settings.channel);
    requireInput(isPrivateChannel(channel, settings), 'Selecione um canal de texto privado no servidor configurado, sem Ver canal para @everyone.');
    const permissions = channel.permissionsFor(client.user);
    requireInput(permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]),
      'Dê ao bot permissão para ver o canal e enviar mensagens.');
    const commands = Object.entries(definitions)
      .filter(([name]) => (name !== 'interpretar' || interpret) && (!['prospectar', 'avaliar'].includes(name) || discover))
      .map(([name, [description, ...options]]) => ({ name, description, options }));
    for (const definition of commands) await client.application.commands.create(definition, settings.guild);
    console.log('Discord conectado. Use /menu no canal privado.');
    return {
      async send(text, metadata) {
        try {
          const target = await client.channels.fetch(settings.channel, { force: true });
          if (!isPrivateChannel(target, settings)) throw new Error('discord_channel_not_private');
          if (metadata?.eventType === 'reminder' && idPattern.test(metadata.opportunityId ?? '')) {
            const opportunityId = metadata.opportunityId;
            await target.send({ content: text.replace(/\n\/lead [a-z0-9-]+$/i, ''), allowedMentions: noMentions,
              components: [actionRow([
                button('Abrir dossiê', ButtonStyle.Secondary, `sc:info:all:1:${opportunityId}`),
                button('Tarefas de hoje', ButtonStyle.Primary, 'sc:home:reminder')
              ])]
            });
            return;
          }
          for (const part of messageParts(text)) await target.send(part);
        } catch (error) {
          if (error.message === 'discord_channel_not_private') throw error;
          throw new Error('discord_send_failed');
        }
      },
      close: () => client.destroy()
    };
  } catch (error) {
    await client.destroy();
    if (error instanceof InputError) throw error;
    const code = typeof error.code === 'number' ? ` (${error.code})` : '';
    throw new InputError(`Falha ao iniciar o Discord${code}. Verifique o token, a instalação no servidor e os IDs.`);
  }
}
