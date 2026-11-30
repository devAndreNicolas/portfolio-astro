import { command } from './crm.mjs';
import { transaction } from './db.mjs';
import { enqueue } from './outbox.mjs';
import { InputError, requireInput } from './input.mjs';

export function telegramSettings(env) {
  const { SALES_TELEGRAM_TOKEN: token, SALES_TELEGRAM_OWNER_ID: owner } = env;
  if (!token && !owner) return null;
  requireInput(/^\d+:[\w-]+$/.test(token ?? '') && /^[1-9]\d{0,15}$/.test(owner ?? ''),
    'Configure o token do bot dedicado e o ID numérico do operador.');
  return { token, owner };
}

export function telegramApi({ token, owner }, fetcher = fetch) {
  const api = async (method, payload) => {
    let response;
    try {
      const request = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(40_000)
      });
      response = await request.json();
    } catch {
      throw new Error('telegram_network_error');
    }
    if (!response.ok) {
      const error = new Error(`telegram_${Number(response.error_code) || 'api_error'}`);
      error.retryAfter = Number(response.parameters?.retry_after) || 0;
      throw error;
    }
    return response.result;
  };
  return {
    poll: offset => api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }),
    send: text => api('sendMessage', { chat_id: owner, text, link_preview_options: { is_disabled: true } })
  };
}

export async function acceptUpdate(pool, owner, botId, update, now = new Date(), interpret = null) {
  const message = update.message;
  if (!Number.isSafeInteger(update.update_id) || message?.chat?.type !== 'private' ||
    String(message.chat.id) !== owner || String(message.from?.id) !== owner || message.from?.is_bot) return false;
  return transaction(pool, async db => {
    const updateId = String(update.update_id);
    const provider = `telegram:${botId}`;
    const inserted = await db.query(`INSERT INTO inbox_updates (provider,external_update_id,processed_at)
      VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [provider, updateId, now]);
    if (!inserted.rowCount) return false;
    let text;
    await db.query('SAVEPOINT owner_command');
    try {
      const input = message.text ?? '';
      const [, lead, note] = /^\/interpretar(?:@\w+)?\s+(\S+)\s+([\s\S]+)$/i.exec(input.trim()) ?? [];
      if (message.forward_origin || message.forward_date || message.is_automatic_forward) {
        text = 'Envie o ID, a data confirmada e um resumo curto com /resposta. Consulte /ajuda.';
      } else if (interpret && lead) {
        text = await interpret(db, lead, note);
      } else {
        text = await command(db, input, now, `${provider}:${updateId}`);
        if (interpret && /^\/(?:start|ajuda)(?:@\w+)?$/i.test(input.trim())) {
          text += '\n/interpretar ID RESUMO — análise assistida. Use um resumo sem dados pessoais.';
        }
      }
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      await db.query('ROLLBACK TO SAVEPOINT owner_command');
      text = error.message;
    }
    await db.query('RELEASE SAVEPOINT owner_command');
    await enqueue(db, 'command_reply', `${provider}:${updateId}`, text, now);
    return true;
  });
}

