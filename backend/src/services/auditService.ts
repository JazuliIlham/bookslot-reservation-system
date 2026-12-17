import { PoolClient } from 'pg';

export interface AuditLogInput {
  entityType: string;
  entityId: string;
  action: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  actorType: 'USER' | 'ADMIN' | 'SYSTEM' | 'WEBHOOK';
  actorId?: string | null;
}

export async function recordAuditLog(client: PoolClient, input: AuditLogInput): Promise<void> {
  await client.query(
    `INSERT INTO audit_logs (entity_type, entity_id, action, old_value, new_value, actor_type, actor_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      input.entityType,
      input.entityId,
      input.action,
      input.oldValue ? JSON.stringify(input.oldValue) : null,
      input.newValue ? JSON.stringify(input.newValue) : null,
      input.actorType,
      input.actorId ?? null,
    ]
  );
}
