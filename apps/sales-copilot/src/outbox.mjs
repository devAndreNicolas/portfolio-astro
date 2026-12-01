import { randomUUID } from 'node:crypto';
import { row, transaction } from './db.mjs';
import { formatDate } from './input.mjs';

export async function enqueue(db, event, key, text, now, { taskId = null, opportunityId = null, destination = 'owner_telegram' } = {}) {
  const body = text.length <= 3900 ? text : `${text.slice(0, 3890)}…`;
  await db.query(`INSERT INTO outbox (id,destination,event_type,payload_json,dedup_key,not_before,created_at,updated_at,task_id,opportunity_id)
    VALUES ($1,$8,$2,$3,$4,$5,$5,$5,$6,$7) ON CONFLICT (dedup_key) DO NOTHING`,
  [randomUUID(), event, JSON.stringify({ text: body }), key, now, taskId, opportunityId, destination]);
}

export function reminderPrefix(destination) {
  return destination === 'owner_discord' ? 'discord:reminder:' : 'reminder:';
}

export async function queueReminders(pool, now = new Date(), destination = 'owner_telegram') {
  return transaction(pool, async db => {
    const { rows } = await db.query(`SELECT t.id,t.title,t.due_at,t.opportunity_id,g.canonical_name
      FROM tasks t JOIN opportunities o ON o.id=t.opportunity_id JOIN organizations g ON g.id=o.organization_id
      WHERE t.status='pending' AND t.due_at <= $1 AND o.stage NOT IN ('won','lost','discarded','opted_out')
      AND NOT EXISTS (SELECT 1 FROM outbox WHERE dedup_key=$2 || t.id)
      ORDER BY t.due_at,t.id LIMIT 100 FOR UPDATE OF t SKIP LOCKED`, [now, reminderPrefix(destination)]);
    for (const task of rows) {
      await enqueue(db, 'reminder', reminderPrefix(destination) + task.id,
        `${task.canonical_name}\n${task.title} • ${formatDate(task.due_at)} (Maceió)\n/lead ${task.opportunity_id}`, now,
        { taskId: task.id, opportunityId: task.opportunity_id, destination });
    }
    return rows.length;
  });
}

export async function deliverOne(pool, send, now = new Date(), destination = 'owner_telegram') {
  const token = randomUUID();
  const notice = await row(pool, `WITH next AS (
    SELECT id FROM outbox
    WHERE destination=$3 AND ((status='pending' AND not_before <= $1) OR (status='processing' AND lease_until <= $1))
    ORDER BY CASE WHEN event_type='command_reply' THEN 0 ELSE 1 END,not_before,id
    LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  UPDATE outbox o SET status='processing',attempts=attempts+1,lease_until=$1::timestamptz + interval '2 minutes',
    lease_token=$2,updated_at=$1 FROM next WHERE o.id=next.id
    RETURNING o.id,o.task_id,o.attempts,o.payload_json,o.event_type,
      COALESCE(o.opportunity_id,(SELECT t.opportunity_id FROM tasks t WHERE t.id=o.task_id)) AS opportunity_id`,
  [now, token, destination]);
  if (!notice) return false;
  try {
    await send(notice.payload_json.text, { eventType: notice.event_type, opportunityId: notice.opportunity_id });
  } catch (error) {
    const code = /^(telegram|discord)_\w+$/.test(error.message) ? error.message : 'channel_send_failed';
    const delay = Math.max(Math.min(3600, 15 * 2 ** Math.min(notice.attempts, 8)), error.retryAfter || 0);
    await pool.query(`UPDATE outbox SET status=CASE WHEN attempts >= 10 THEN 'failed' ELSE 'pending' END,
      not_before=now() + $3::integer * interval '1 second',last_error=$4,lease_token=NULL,lease_until=NULL,updated_at=now()
      WHERE id=$1 AND lease_token=$2`, [notice.id, token, delay, code]);
    return true;
  }
  await transaction(pool, async db => {
    const updated = await db.query(`UPDATE outbox SET status='sent',sent_at=now(),last_error=NULL,payload_json='{}'::jsonb,
      lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND lease_token=$2`, [notice.id, token]);
    if (updated.rowCount && notice.task_id) await db.query('UPDATE tasks SET notified_at=now() WHERE id=$1', [notice.task_id]);
  });
  return true;
}
