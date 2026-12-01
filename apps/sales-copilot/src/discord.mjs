import {
  ApplicationCommandOptionType, ButtonStyle, ChannelType, Client, ComponentType, Events, GatewayIntentBits,
  MessageFlags, PermissionFlagsBits, TextInputStyle, escapeMarkdown
} from 'discord.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { command, correctDiagnosis, diagnosisForm, leadDetails, leadPage, reviewLead, salesStages, stageLabel } from './crm.mjs';
import { transaction } from './db.mjs';
import { businessUrl, InputError, requireInput } from './input.mjs';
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
  guia: ['Guia rápido de uso do Sales Copilot'],
  hoje: ['Tarefas vencidas e próximas ações'],
  leads: ['Oportunidades ativas',
    { ...option('pagina', 'Página da lista', ApplicationCommandOptionType.Integer, false), min_value: 1, max_value: 1000 }],
  lead: ['Dossiê, fontes e histórico', id],
  aprovar: ['Aprovar dossiê após conferir a fonte', id, option('evidencia', 'ID da evidência'),
    { ...option('nota', 'Prioridade opcional', ApplicationCommandOptionType.Integer, false), min_value: 0, max_value: 100 }],
  contato: ['Registrar contato manual', id, date, summary],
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

async function leadCards(db, page, run, draftEnabled, heading = '', notice = '') {
  const scope = run ?? 'all';
  const { leads, hasMore } = await leadPage(db, page, { size: 4, run });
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
    const title = escapeMarkdown(lead.canonical_name.replace(/\s+/g, ' '));
    const description = escapeMarkdown([lead.offer_type, stageLabel[lead.stage], lead.priority_score != null && `Prioridade ${lead.priority_score}/100`].filter(Boolean).join(' · '));
    const claim = lead.claim ? `\n${lead.diagnosis_version ? '**Seu diagnóstico**\n' : ''}${escapeMarkdown(lead.claim)}` : '';
    return { type: ComponentType.Container, components: [
      label(`**${title}**\n${description}${claim}`),
      actionRow(buttons)
    ] };
  });
  const nav = [];
  if (page > 1) nav.push(button('Anterior', ButtonStyle.Secondary, `sc:page:${scope}:${page - 1}`));
  if (hasMore) nav.push(button('Próxima', ButtonStyle.Primary, `sc:page:${scope}:${page + 1}`));
  const [title, ...summary] = (heading || (run ? 'Resultados desta prospecção' : 'Oportunidades ativas')).split('\n');
  return { flags: MessageFlags.IsComponentsV2, allowedMentions: noMentions, components: [
    label([`**${title}**`, ...summary, `Página ${page}`, notice].filter(Boolean).join('\n')),
    ...cards,
    ...(!cards.length ? [label('Nenhuma oportunidade nesta página.')] : []),
    ...(nav.length ? [actionRow(nav)] : [])
  ] };
}

async function replyText(interaction, text) {
  const [first, ...rest] = messageParts(text);
  await interaction.editReply(first);
  for (const part of rest) await interaction.followUp({ ...part, flags: MessageFlags.Ephemeral });
}

async function acceptLeadComponent(pool, interaction, draft, now) {
  const [, action, scope, pageValue, id, extra] = interaction.customId.split(':');
  const run = scope === 'all' ? null : scope;
  const page = Number(pageValue);
  const identityOk = scope && idPattern.test(scope) && Number.isInteger(page) && page >= 1 && page <= 1000;
  if (!identityOk || (action !== 'page' && (!id || !idPattern.test(id)))) return false;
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
  if (isCorrection || (interaction.isButton?.() && ['approve', 'reject', 'page'].includes(action))) {
    await interaction.deferUpdate();
    let notice = '';
    try {
      if (isCorrection) {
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
        await interaction.followUp({ content: 'Falha ao atualizar a oportunidade. Confira a fila e tente novamente.', flags: MessageFlags.Ephemeral });
        throw error;
      }
      notice = error.message;
    }
    await interaction.editReply(await leadCards(pool, page, run, Boolean(draft), '', notice));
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
    const text = isDraft
      ? await draft(id, action === 'first' ? 'inicial' : extra, action === 'draft' ? interaction.fields.getTextInputValue('contexto') : null)
      : await leadDetails(pool, id);
    await replyText(interaction, text);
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
    return interaction.customId?.startsWith('sc:') ? acceptLeadComponent(pool, interaction, draft, now) : false;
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
      const outcome = await discover(target);
      if (outcome?.reviewSummary && idPattern.test(outcome.runId)) {
        await interaction.editReply(await leadCards(pool, 1, outcome.runId, Boolean(draft), outcome.reviewSummary));
        return true;
      }
      if (outcome?.existingId && idPattern.test(outcome.existingId)) {
        await interaction.editReply({ content: outcome.message, allowedMentions: noMentions,
          components: [actionRow([button('Abrir dossiê', ButtonStyle.Secondary, `sc:info:all:1:${outcome.existingId}`)])] });
        return true;
      }
      response = typeof outcome === 'string' ? outcome : outcome.message;
    } else if (verb === 'leads') {
      const page = interaction.options.get('pagina')?.value ?? 1;
      await interaction.editReply(await leadCards(pool, page, null, Boolean(draft)));
      return true;
    } else if (verb === 'mensagem') {
      requireInput(draft, 'O gerador de mensagens precisa do agente de relacionamento configurado.');
      const values = ['id', 'situacao', 'contexto'].map(name => interaction.options.get(name)?.value);
      response = await draft(values[0], values[1] ?? 'inicial', values[2]);
    } else if (verb === 'guia') {
      response = await command(null, '/guia', now);
    } else response = await transaction(pool, async db => {
      const inserted = await db.query(`INSERT INTO inbox_updates (provider,external_update_id,processed_at)
        VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [`discord:${interaction.applicationId}`, interaction.id, now]);
      if (!inserted.rowCount) return 'Este comando já foi processado.';
      const [, ...options] = definitions[verb];
      const values = options.map(option => interaction.options.get(option.name)?.value);
      if (verb === 'interpretar') {
        requireInput(interpret, 'A análise por IA ainda não está disponível. Use /resposta para registrar o retorno.');
        return interpret(db, values[0], values[1], destination);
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
    console.log('Discord conectado. Use /guia no canal privado.');
    return {
      async send(text) {
        try {
          const target = await client.channels.fetch(settings.channel, { force: true });
          if (!isPrivateChannel(target, settings)) throw new Error('discord_channel_not_private');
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
