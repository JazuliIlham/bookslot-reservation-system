import cron from 'node-cron';
import { withTransaction } from '../db/pool';
import { recordAuditLog } from '../services/auditService';

export async function processExpiredLocks(): Promise<number> {
  return withTransaction(async (client) => {
    const lockRes = await client.query<{ acquired: boolean }>(
      'SELECT pg_try_advisory_xact_lock(900101) AS acquired'
    );
    if (!lockRes.rows[0]?.acquired) return 0;

    const updated = await client.query<{ id: string }>(
      `UPDATE bookings
       SET status = 'EXPIRED', expires_at = NULL, updated_at = NOW()
       WHERE status = 'LOCKED' AND expires_at <= NOW()
       RETURNING id`
    );

    for (const row of updated.rows) {
      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: row.id,
        action: 'LOCK_EXPIRED',
        oldValue: { status: 'LOCKED' },
        newValue: { status: 'EXPIRED' },
        actorType: 'SYSTEM',
      });
    }

    return updated.rowCount ?? 0;
  });
}

export async function processNoShowBookings(): Promise<number> {
  return withTransaction(async (client) => {
    const lockRes = await client.query<{ acquired: boolean }>(
      'SELECT pg_try_advisory_xact_lock(900102) AS acquired'
    );
    if (!lockRes.rows[0]?.acquired) return 0;

    const updated = await client.query<{ id: string }>(
      `UPDATE bookings
       SET status = 'NO_SHOW', updated_at = NOW()
       WHERE status = 'CONFIRMED' AND end_time <= NOW() - INTERVAL '30 minutes'
       RETURNING id`
    );

    for (const row of updated.rows) {
      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: row.id,
        action: 'AUTO_NO_SHOW',
        oldValue: { status: 'CONFIRMED' },
        newValue: { status: 'NO_SHOW' },
        actorType: 'SYSTEM',
      });
    }

    return updated.rowCount ?? 0;
  });
}

export function startWorkers(): void {
  // Every 1 minute: clean expired locks
  cron.schedule('* * * * *', async () => {
    try {
      const count = await processExpiredLocks();
      if (count > 0) {
        console.log(JSON.stringify({ level: 'info', worker: 'processExpiredLocks', expiredCount: count }));
      }
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', worker: 'processExpiredLocks', error: String(err) }));
    }
  });

  // Every 15 minutes: mark NO_SHOW after 30-min grace period
  cron.schedule('*/15 * * * *', async () => {
    try {
      const count = await processNoShowBookings();
      if (count > 0) {
        console.log(JSON.stringify({ level: 'info', worker: 'processNoShowBookings', noShowCount: count }));
      }
    } catch (err) {
      console.error(JSON.stringify({ level: 'error', worker: 'processNoShowBookings', error: String(err) }));
    }
  });
}
