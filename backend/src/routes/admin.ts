import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { pool, withTransaction } from '../db/pool';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { AppError, ErrorCodes } from '../utils/errors';
import { isValidDateString, wibToUtc, utcToWibParts } from '../utils/time';
import { calculateSlotPrice } from '../utils/pricing';
import { recordAuditLog } from '../services/auditService';
import { BookingRow, ResourceRow, PricingRuleRow, OperationalHourRow } from '../types';

const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

// 1. Timeline & KPIs
router.get('/schedule', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const resourceId = String(req.query.resource_id || '');
    const dateStr = String(req.query.date || '');

    if (!resourceId) {
      throw new AppError(400, 'MISSING_RESOURCE_ID', 'resource_id wajib diisi');
    }
    if (!isValidDateString(dateStr)) {
      throw new AppError(400, ErrorCodes.INVALID_DATE_FORMAT, 'Format tanggal harus YYYY-MM-DD');
    }

    const dayStartUtc = wibToUtc(dateStr, '00:00');
    const dayEndUtc = wibToUtc(dateStr, '23:59:59');

    const [bookingsRes, blackoutsRes] = await Promise.all([
      pool.query<BookingRow>(
        `SELECT * FROM bookings
         WHERE resource_id = $1
           AND start_time >= $2 AND start_time <= $3
         ORDER BY start_time ASC`,
        [resourceId, dayStartUtc, dayEndUtc]
      ),
      pool.query(
        `SELECT * FROM blackout_dates
         WHERE resource_id = $1
           AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)')
         ORDER BY start_time ASC`,
        [resourceId, dayStartUtc, dayEndUtc]
      ),
    ]);

    const bookings = bookingsRes.rows;
    const activeCount = bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'LOCKED').length;
    const checkedInCount = bookings.filter((b) => b.status === 'COMPLETED').length;
    const estimatedRevenueIdr = bookings
      .filter((b) => b.status === 'CONFIRMED' || b.status === 'COMPLETED')
      .reduce((sum, b) => sum + b.total_price_idr, 0);

    res.json({
      date: dateStr,
      resource_id: resourceId,
      kpi: {
        active_count: activeCount,
        checked_in_count: checkedInCount,
        estimated_revenue_idr: estimatedRevenueIdr,
      },
      blackouts: blackoutsRes.rows,
      bookings,
    });
  } catch (err) {
    next(err);
  }
});

// 2. Add Blackout Date
const blackoutSchema = z.object({
  resource_id: z.string().uuid(),
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  reason: z.string().min(1, 'Alasan blokir wajib diisi').max(500),
});

router.post('/blackout-dates', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = blackoutSchema.parse(req.body);
    const startTime = new Date(body.start_time);
    const endTime = new Date(body.end_time);

    if (endTime.getTime() <= startTime.getTime()) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'end_time harus lebih besar dari start_time');
    }

    const blackout = await withTransaction(async (client) => {
      // Lock resource row
      const resCheck = await client.query('SELECT id FROM resources WHERE id = $1 FOR UPDATE', [body.resource_id]);
      if (resCheck.rowCount === 0) {
        throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak ditemukan');
      }

      // Check conflict with CONFIRMED or active LOCKED bookings
      const conflicts = await client.query<{ booking_code: string }>(
        `SELECT booking_code FROM bookings
         WHERE resource_id = $1
           AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)')
           AND (status = 'CONFIRMED' OR (status = 'LOCKED' AND expires_at > NOW()))`,
        [body.resource_id, startTime, endTime]
      );

      if (conflicts.rowCount && conflicts.rowCount > 0) {
        throw new AppError(
          409,
          ErrorCodes.BLACKOUT_CONFLICTS_WITH_BOOKINGS,
          'Terdapat pesanan aktif pada rentang waktu tersebut. Batalkan atau reschedule terlebih dahulu.',
          { conflicting_booking_codes: conflicts.rows.map((r) => r.booking_code) }
        );
      }

      const inserted = await client.query(
        `INSERT INTO blackout_dates (resource_id, start_time, end_time, reason, created_by)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [body.resource_id, startTime, endTime, body.reason, req.user!.userId]
      );

      await recordAuditLog(client, {
        entityType: 'BLACKOUT_DATE',
        entityId: inserted.rows[0].id,
        action: 'BLACKOUT_CREATED',
        newValue: { resource_id: body.resource_id, start_time: startTime, end_time: endTime, reason: body.reason },
        actorType: 'ADMIN',
        actorId: req.user!.userId,
      });

      return inserted.rows[0];
    });

    res.status(201).json({ blackout });
  } catch (err) {
    next(err);
  }
});

// 3. Check-in / No-Show
const attendanceSchema = z.object({
  status: z.enum(['COMPLETED', 'NO_SHOW']),
});

router.patch('/bookings/:id/attendance', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const body = attendanceSchema.parse(req.body);

    const booking = await withTransaction(async (client) => {
      const existingRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }
      if (existing.status !== 'CONFIRMED') {
        throw new AppError(422, ErrorCodes.INVALID_STATE_TRANSITION, 'Hanya pesanan CONFIRMED yang dapat diubah kehadirannya');
      }

      const updated = await client.query<BookingRow>(
        `UPDATE bookings SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [id, body.status]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: id,
        action: `ATTENDANCE_${body.status}`,
        oldValue: { status: existing.status },
        newValue: { status: body.status },
        actorType: 'ADMIN',
        actorId: req.user!.userId,
      });

      return updated.rows[0];
    });

    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

// 4. Manual Booking (Walk-in / WhatsApp)
const manualBookingSchema = z.object({
  resource_id: z.string().uuid(),
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  customer_name: z.string().min(2).max(150),
  customer_phone: z.string().min(8).max(30),
  customer_notes: z.string().max(500).optional(),
  payment_method: z.enum(['TUNAI', 'TRANSFER_MANUAL']),
});

router.post('/bookings/manual', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = manualBookingSchema.parse(req.body);
    const startTime = new Date(body.start_time);
    const endTime = new Date(body.end_time);

    if (endTime.getTime() <= startTime.getTime()) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'end_time harus lebih besar dari start_time');
    }

    const booking = await withTransaction(async (client) => {
      const resResult = await client.query<ResourceRow>(
        'SELECT * FROM resources WHERE id = $1 AND is_active = TRUE',
        [body.resource_id]
      );
      const resource = resResult.rows[0];
      if (!resource) {
        throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak ditemukan');
      }

      const { dateStr, dayOfWeek } = utcToWibParts(startTime);
      const opRes = await client.query<OperationalHourRow>(
        'SELECT * FROM operational_hours WHERE resource_id = $1 AND day_of_week = $2',
        [resource.id, dayOfWeek]
      );
      const opHour = opRes.rows[0];
      if (!opHour || opHour.is_closed) {
        throw new AppError(422, ErrorCodes.OUTSIDE_OPERATIONAL_HOURS, 'Resource tutup pada hari tersebut');
      }
      const openUtc = wibToUtc(dateStr, opHour.open_time);
      const closeUtc = wibToUtc(dateStr, opHour.close_time);
      if (startTime.getTime() < openUtc.getTime() || endTime.getTime() > closeUtc.getTime()) {
        throw new AppError(422, ErrorCodes.OUTSIDE_OPERATIONAL_HOURS, 'Di luar jam operasional');
      }

      const rulesRes = await client.query<PricingRuleRow>(
        'SELECT * FROM pricing_rules WHERE resource_id = $1 AND is_active = TRUE',
        [resource.id]
      );
      const { priceIdr, appliedTier } = calculateSlotPrice(startTime, resource.base_price_idr, rulesRes.rows);
      const occupiedEnd = new Date(endTime.getTime() + resource.buffer_minutes * 60 * 1000);
      const bookingCode = `BS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const inserted = await client.query<BookingRow>(
        `INSERT INTO bookings (
           booking_code, resource_id, user_id, customer_name, customer_phone, customer_notes,
           start_time, end_time, occupied_end_time, status, expires_at,
           total_price_idr, applied_pricing_tier, payment_method, is_manual
         )
         VALUES ($1, $2, NULL, $3, $4, $5, $6, $7, $8, 'CONFIRMED', NULL, $9, $10, $11, TRUE)
         RETURNING *`,
        [
          bookingCode,
          resource.id,
          body.customer_name,
          body.customer_phone,
          body.customer_notes ?? null,
          startTime,
          endTime,
          occupiedEnd,
          priceIdr,
          appliedTier,
          body.payment_method,
        ]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: inserted.rows[0].id,
        action: 'MANUAL_BOOKING_CREATED',
        newValue: { booking_code: bookingCode, status: 'CONFIRMED', payment_method: body.payment_method },
        actorType: 'ADMIN',
        actorId: req.user!.userId,
      });

      return inserted.rows[0];
    });

    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

// 5. Admin Cancel (no cut-off, reason required)
const adminCancelSchema = z.object({
  reason: z.string().min(1, 'Alasan pembatalan wajib diisi').max(500),
});

router.post('/bookings/:id/cancel', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const body = adminCancelSchema.parse(req.body);

    const booking = await withTransaction(async (client) => {
      const existingRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }
      if (existing.status !== 'CONFIRMED' && existing.status !== 'LOCKED') {
        throw new AppError(422, ErrorCodes.INVALID_BOOKING_STATUS, 'Pesanan sudah berstatus final');
      }

      const updated = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'CANCELLED', expires_at = NULL, cancelled_at = NOW(),
             cancelled_by = 'ADMIN', cancellation_reason = $2, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, body.reason]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: id,
        action: 'BOOKING_CANCELLED_BY_ADMIN',
        oldValue: { status: existing.status },
        newValue: { status: 'CANCELLED', reason: body.reason },
        actorType: 'ADMIN',
        actorId: req.user!.userId,
      });

      return updated.rows[0];
    });

    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

// 6. Operational Hours
router.get('/resources/:id/operational-hours', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query(
      'SELECT * FROM operational_hours WHERE resource_id = $1 ORDER BY day_of_week ASC',
      [req.params.id]
    );
    res.json({ operational_hours: result.rows });
  } catch (err) {
    next(err);
  }
});

const opHoursPutSchema = z.object({
  hours: z.array(
    z.object({
      day_of_week: z.number().int().min(0).max(6),
      open_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      close_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      is_closed: z.boolean(),
    })
  ),
});

router.put('/resources/:id/operational-hours', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = opHoursPutSchema.parse(req.body);
    const resourceId = String(req.params.id);

    await withTransaction(async (client) => {
      for (const h of body.hours) {
        if (!h.is_closed && h.close_time <= h.open_time) {
          throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'Jam tutup harus lebih besar dari jam buka');
        }
        await client.query(
          `INSERT INTO operational_hours (resource_id, day_of_week, open_time, close_time, is_closed)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (resource_id, day_of_week)
           DO UPDATE SET open_time = EXCLUDED.open_time, close_time = EXCLUDED.close_time, is_closed = EXCLUDED.is_closed`,
          [resourceId, h.day_of_week, h.open_time, h.close_time, h.is_closed]
        );
      }

      await recordAuditLog(client, {
        entityType: 'OPERATIONAL_HOURS',
        entityId: resourceId,
        action: 'OPERATIONAL_HOURS_UPDATED',
        newValue: { hours: body.hours },
        actorType: 'ADMIN',
        actorId: req.user!.userId,
      });
    });

    const updated = await pool.query(
      'SELECT * FROM operational_hours WHERE resource_id = $1 ORDER BY day_of_week ASC',
      [resourceId]
    );
    res.json({ operational_hours: updated.rows });
  } catch (err) {
    next(err);
  }
});

// 7. Resources Management
router.get('/resources', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query('SELECT * FROM resources ORDER BY name ASC');
    res.json({ resources: result.rows });
  } catch (err) {
    next(err);
  }
});

const resourceSchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().max(1000).optional().nullable(),
  vertical: z.string().default('FUTSAL'),
  slot_duration_minutes: z.number().int().positive(),
  buffer_minutes: z.number().int().min(0),
  base_price_idr: z.number().int().min(0),
  is_active: z.boolean().default(true),
});

router.post('/resources', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = resourceSchema.parse(req.body);
    const resource = await withTransaction(async (client) => {
      const inserted = await client.query<ResourceRow>(
        `INSERT INTO resources (name, description, vertical, slot_duration_minutes, buffer_minutes, base_price_idr, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          body.name,
          body.description ?? null,
          body.vertical,
          body.slot_duration_minutes,
          body.buffer_minutes,
          body.base_price_idr,
          body.is_active,
        ]
      );
      const r = inserted.rows[0];
      // Default operational hours 08:00-23:00
      await client.query(
        `INSERT INTO operational_hours (resource_id, day_of_week, open_time, close_time, is_closed)
         SELECT $1, d, '08:00:00'::TIME, '23:00:00'::TIME, FALSE FROM generate_series(0, 6) AS d`,
        [r.id]
      );
      return r;
    });
    res.status(201).json({ resource });
  } catch (err) {
    next(err);
  }
});

router.put('/resources/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = resourceSchema.parse(req.body);
    const result = await pool.query<ResourceRow>(
      `UPDATE resources
       SET name = $2, description = $3, vertical = $4, slot_duration_minutes = $5,
           buffer_minutes = $6, base_price_idr = $7, is_active = $8, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        req.params.id,
        body.name,
        body.description ?? null,
        body.vertical,
        body.slot_duration_minutes,
        body.buffer_minutes,
        body.base_price_idr,
        body.is_active,
      ]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak ditemukan');
    }
    res.json({ resource: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// 8. Pricing Rules Management
router.get('/pricing-rules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const resourceId = req.query.resource_id ? String(req.query.resource_id) : null;
    const result = resourceId
      ? await pool.query('SELECT * FROM pricing_rules WHERE resource_id = $1 ORDER BY priority DESC', [resourceId])
      : await pool.query('SELECT * FROM pricing_rules ORDER BY priority DESC');
    res.json({ pricing_rules: result.rows });
  } catch (err) {
    next(err);
  }
});

const pricingRuleSchema = z.object({
  resource_id: z.string().uuid(),
  name: z.string().min(2).max(120),
  days_of_week: z.array(z.number().int().min(0).max(6)).min(1),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  price_idr: z.number().int().min(0),
  priority: z.number().int().default(10),
  is_active: z.boolean().default(true),
});

router.post('/pricing-rules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = pricingRuleSchema.parse(req.body);
    if (body.end_time <= body.start_time) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'end_time harus lebih besar dari start_time');
    }
    const result = await pool.query(
      `INSERT INTO pricing_rules (resource_id, name, days_of_week, start_time, end_time, price_idr, priority, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        body.resource_id,
        body.name,
        body.days_of_week,
        body.start_time,
        body.end_time,
        body.price_idr,
        body.priority,
        body.is_active,
      ]
    );
    res.status(201).json({ pricing_rule: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.put('/pricing-rules/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const body = pricingRuleSchema.parse(req.body);
    if (body.end_time <= body.start_time) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'end_time harus lebih besar dari start_time');
    }
    const result = await pool.query(
      `UPDATE pricing_rules
       SET name = $2, days_of_week = $3, start_time = $4, end_time = $5,
           price_idr = $6, priority = $7, is_active = $8
       WHERE id = $1
       RETURNING *`,
      [
        req.params.id,
        body.name,
        body.days_of_week,
        body.start_time,
        body.end_time,
        body.price_idr,
        body.priority,
        body.is_active,
      ]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'PRICING_RULE_NOT_FOUND', 'Aturan tarif tidak ditemukan');
    }
    res.json({ pricing_rule: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// 9. Audit Logs
router.get('/audit-logs', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
    res.json({ audit_logs: result.rows });
  } catch (err) {
    next(err);
  }
});

export default router;
