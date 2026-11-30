import {
  ApplicationCommandOptionType, ChannelType, Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits
} from 'discord.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { command } from './crm.mjs';
import { transaction } from './db.mjs';
import { InputError, requireInput } from './input.mjs';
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

export async function acceptDiscordCommand(pool, interaction, settings, interpret, now = new Date(), discover = null, draft = null) {
  if (!interaction.isChatInputCommand() || interaction.guildId !== settings.guild ||
    interaction.channelId !== settings.channel || interaction.user.id !== settings.owner ||
    !isPrivateChannel(interaction.channel, settings)) return false;
  const verb = interaction.commandName;
  if (!Object.hasOwn(definitions, verb)) return false;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  let response;
  try {
    if (verb === 'prospectar') {
      requireInput(discover, 'A pesquisa ainda não foi configurada neste worker.');
      response = await discover();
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
  const [first, ...rest] = messageParts(response);
  await interaction.editReply(first);
  for (const part of rest) await interaction.followUp({ ...part, flags: MessageFlags.Ephemeral });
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
      .filter(([name]) => (name !== 'interpretar' || interpret) && (name !== 'prospectar' || discover))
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
