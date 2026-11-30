import { setTimeout as sleep } from 'node:timers/promises';
import { command, summary } from './crm.mjs';
import { connectDiscord } from './discord.mjs';
import { row, transaction } from './db.mjs';
import { InputError, localDay, operationalZone } from './input.mjs';
import { createOpenClawGateway } from './openclaw-gateway.mjs';
import { prospect } from './prospect.mjs';
import { research } from './research.mjs';
import { draftMessage, processInterpretation, queueInterpretation } from './relationship.mjs';
import { deliverOne, enqueue, queueReminders, reminderPrefix } from './outbox.mjs';
import { acceptUpdate, telegramApi } from './telegram.mjs';

function scheduleWindow(now) {
  const day = localDay(now);
  const localTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: operationalZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(now);
  const value = type => localTime.find(part => part.type === type).value;
  const weekday = value('weekday');
  const time = `${value('hour')}:${value('minute')}`;
  const businessDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(weekday);
  return {
    day, research: businessDay && time >= '08:00', digest: businessDay && time >= '12:30',
    tasks: businessDay && time >= '17:30', weekly: weekday === 'Sat' && time >= '10:00'
  };
}

export async function scheduleTick(pool, env, now, destination, gateway = null) {
  const window = scheduleWindow(now);
  const { day } = window;
  if (window.research && gateway) {
    try {
      if (env.SALES_CAMPAIGN_ID) {
        await gateway.ready();
        await research(pool, env.SALES_CAMPAIGN_ID, gateway.complete);
      } else {
        await prospect(pool, gateway, destination);
      }
    } catch (error) {
      console.error(error.message);
    }
  }
  if (!destination) return;
  const slots = [];
  if (window.digest) {
    slots.push(['digest', async db => {
      const records = await db.query(`SELECT o.id,g.canonical_name,o.offer_type FROM opportunities o
        JOIN organizations g ON o.organization_id=g.id WHERE o.stage='needs_review'
        AND (o.created_at AT TIME ZONE $1)::date=$2 ORDER BY o.created_at LIMIT 15`, [operationalZone, day]);
      return records.rows.length && `Dossiês para revisão\n${records.rows.map(item => `${item.canonical_name} • ${item.offer_type}\n/lead ${item.id}`).join('\n')}`;
    }]);
  }
  if (window.tasks) slots.push(['tasks', db => command(db, '/hoje', now)]);
  if (window.weekly) slots.push(['weekly', db => summary(db, now)]);
  for (const [event, message] of slots) {
    await transaction(pool, async db => {
      const key = `${destination === 'owner_discord' ? 'discord:' : ''}${event}:${day}`;
      const slot = await row(db, 'INSERT INTO schedule_runs(slot) VALUES($1) ON CONFLICT DO NOTHING RETURNING slot', [key]);
      if (!slot) return;
      const text = await message(db);
      if (text) await enqueue(db, event, key, text, now, { destination });
    });
  }
}

async function nextMaintenance(pool, now, destination) {
  const { wake } = await row(pool, `SELECT least(
    (SELECT min(due_at) FROM tasks t WHERE status='pending' AND NOT EXISTS (
      SELECT 1 FROM outbox WHERE dedup_key=$2 || t.id
    )),
    (SELECT min(not_before) FROM outbox WHERE destination=$1 AND status='pending'),
    (SELECT min(lease_until) FROM outbox WHERE destination=$1 AND status='processing')
  ) AS wake`, [destination, reminderPrefix(destination)]);
  return Math.max(+now + 1_000, Math.min(wake ? +wake : Infinity, +now + 20 * 60_000));
}

export async function runWorker(pool, settings, env, signal) {
  const gateway = env.SALES_OPENCLAW_ENTRY ? createOpenClawGateway(env) : null;
  const interpretationEnabled = gateway && env.SALES_RELATIONSHIP_AGENT
    && env.SALES_RELATIONSHIP_AGENT !== (env.SALES_OPENCLAW_AGENT || 'sales-research');
  const interpret = interpretationEnabled ? queueInterpretation : null;
  let offset;
  let scheduled;
  let lastWindow;
  let scheduleRetryAt = 0;
  let interpretation;
  let nextDbCheck = 0;
  let gatewayReady = false;
  const warmup = gateway?.ready().then(() => {
    gatewayReady = true;
    nextDbCheck = 0;
    console.log('Gateway OpenClaw pronto.');
  }).catch(error => { if (!signal.aborted) console.error(error.message); });
  const destination = settings ? (env.SALES_CHANNEL === 'discord' ? 'owner_discord' : 'owner_telegram') : null;
  const api = destination === 'owner_discord'
    ? await connectDiscord(pool, settings, interpret, () => { nextDbCheck = 0; },
      gateway ? async () => {
        const outcome = await prospect(pool, gateway, null, true);
        gatewayReady = true;
        return outcome.message;
      } : null, interpretationEnabled ? async (id, scenario, context) => {
        try {
          return await draftMessage(pool, id, scenario, context, env, gateway.complete);
        } catch (error) {
          if (error instanceof InputError) throw error;
          throw new InputError('O agente não conseguiu gerar a mensagem agora. Confira o Gateway ou tente novamente.');
        }
      } : null).catch(async error => {
      gateway?.close();
      await warmup;
      throw error;
    })
    : settings && telegramApi(settings);
  const botId = api?.poll ? settings.token.split(':')[0] : null;
  while (!signal.aborted) {
    try {
      const now = new Date();
      const window = JSON.stringify(scheduleWindow(now));
      if (env.SALES_AUTOMATIONS === '1' && !scheduled && lastWindow !== window && +now >= scheduleRetryAt) {
        scheduled = scheduleTick(pool, env, now, destination, gateway)
          .then(() => { lastWindow = window; nextDbCheck = 0; })
          .catch(() => {
            scheduleRetryAt = Date.now() + 60_000;
            console.error('Falha temporária ao reconciliar automações.');
          }).finally(() => { scheduled = undefined; });
      }
      if (api) {
        if (+now >= nextDbCheck) {
          await queueReminders(pool, now, destination);
          for (let count = 0; count < 10; count++) {
            if (!(await deliverOne(pool, api.send, new Date(), destination))) break;
          }
          nextDbCheck = await nextMaintenance(pool, new Date(), destination);
          if (interpretationEnabled && gatewayReady && !interpretation) {
            interpretation = processInterpretation(pool, env, gateway.complete, new Date(), destination)
              .then(processed => { if (processed) nextDbCheck = 0; })
              .catch(() => console.error('Falha temporária na análise de respostas.'))
              .finally(() => { interpretation = undefined; });
          }
        }
      }
      if (api?.poll) {
        for (const update of await api.poll(offset)) {
          const handled = await acceptUpdate(pool, settings.owner, botId, update, new Date(), interpret);
          if (handled) nextDbCheck = 0;
          offset = update.update_id + 1;
        }
      } else {
        await sleep(api ? 3_000 : 15_000, null, { signal });
      }
    } catch (error) {
      if (signal.aborted) break;
      const code = /^telegram_\w+$/.test(error.message) ? error.message : 'worker_retry';
      console.error(`Falha temporária (${code}).`);
      await sleep(10_000, null, { signal }).catch(() => {});
    }
  }
  gateway?.close();
  await api?.close?.();
  await warmup;
  await scheduled;
  await interpretation;
}
