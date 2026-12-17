import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { withTransaction, pool } from '../db/pool';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { AppError, ErrorCodes } from '../utils/errors';
import {
  LOCK_DURATION_MINUTES,
  utcToWibParts,
  wibToUtc,
  isBeforeCutoff,
  getPolicyDeadlineUtc,
} from '../utils/time';
import { calculateSlotPrice } from '../utils/pricing';
import { recordAuditLog } from '../services/auditService';
import { ResourceRow, OperationalHourRow, PricingRuleRow, BookingRow } from '../types';

const router = Router();

const lockSchema = z.object({
  resource_id: z.string().uuid(),
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  customer_notes: z.string().max(500).optional(),
});

const cancelSchema = z.object({
  reason: z.string().max(500).optional(),
});

const rescheduleSchema = z.object({
  new_start_time: z.string().datetime(),
  new_end_time: z.string().datetime(),
});

function generateBookingCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BS-${rand}`;
}

router.post('/lock', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] as string | undefined;
    if (!idempotencyKey) {
      throw new AppError(400, 'MISSING_IDEMPOTENCY_KEY', 'Header Idempotency-Key wajib dikirim');
    }

    const body = lockSchema.parse(req.body);
    const startTime = new Date(body.start_time);
    const endTime = new Date(body.end_time);

    if (endTime.getTime() <= startTime.getTime()) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'end_time harus lebih besar dari start_time');
    }

    const now = new Date();
    if (startTime.getTime() <= now.getTime()) {
      throw new AppError(400, ErrorCodes.PAST_TIME_NOT_ALLOWED, 'Tidak dapat memesan slot di masa lalu');
    }

    const booking = await withTransaction(async (client) => {
      // 1. Check idempotency
      const existingIdemp = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE idempotency_key = $1',
        [idempotencyKey]
      );
      if (existingIdemp.rows[0]) {
        return existingIdemp.rows[0];
      }

      // 2. Fetch resource
      const resResult = await client.query<ResourceRow>(
        'SELECT * FROM resources WHERE id = $1 AND is_active = TRUE',
        [body.resource_id]
      );
      const resource = resResult.rows[0];
      if (!resource) {
        throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak ditemukan atau nonaktif');
      }

      // 3. Validate operational hours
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
        throw new AppError(422, ErrorCodes.OUTSIDE_OPERATIONAL_HOURS, 'Jadwal di luar jam operasional');
      }

      // 4. Validate blackout dates
      const blackoutRes = await client.query(
        `SELECT id FROM blackout_dates
         WHERE resource_id = $1
           AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)')`,
        [resource.id, startTime, endTime]
      );
      if (blackoutRes.rowCount && blackoutRes.rowCount > 0) {
        throw new AppError(409, ErrorCodes.BLACKOUT_DATE, 'Jadwal berada dalam periode blackout');
      }

      // 5. Clean up expired LOCKED rows on this range (lazy evaluation)
      const occupiedEndTime = new Date(endTime.getTime() + resource.buffer_minutes * 60 * 1000);
      await client.query(
        `UPDATE bookings
         SET status = 'EXPIRED', expires_at = NULL, updated_at = NOW()
         WHERE resource_id = $1
           AND status = 'LOCKED'
           AND expires_at <= NOW()
           AND tstzrange(start_time, occupied_end_time, '[)') && tstzrange($2, $3, '[)')`,
        [resource.id, startTime, occupiedEndTime]
      );

      // 6. Calculate price on server
      const rulesRes = await client.query<PricingRuleRow>(
        'SELECT * FROM pricing_rules WHERE resource_id = $1 AND is_active = TRUE',
        [resource.id]
      );
      const { priceIdr, appliedTier } = calculateSlotPrice(
        startTime,
        resource.base_price_idr,
        rulesRes.rows
      );

      // 7. Fetch user info
      const userRes = await client.query<{ full_name: string; phone_number: string }>(
        'SELECT full_name, phone_number FROM users WHERE id = $1',
        [req.user!.userId]
      );
      const user = userRes.rows[0];

      const expiresAt = new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000);
      const bookingCode = generateBookingCode();

      const inserted = await client.query<BookingRow>(
        `INSERT INTO bookings (
           booking_code, resource_id, user_id, customer_name, customer_phone, customer_notes,
           start_time, end_time, occupied_end_time, status, expires_at,
           total_price_idr, applied_pricing_tier, idempotency_key
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'LOCKED', $10, $11, $12, $13)
         RETURNING *`,
        [
          bookingCode,
          resource.id,
          req.user!.userId,
          user.full_name,
          user.phone_number,
          body.customer_notes ?? null,
          startTime,
          endTime,
          occupiedEndTime,
          expiresAt,
          priceIdr,
          appliedTier,
          idempotencyKey,
        ]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: inserted.rows[0].id,
        action: 'BOOKING_LOCKED',
        newValue: { status: 'LOCKED', booking_code: bookingCode, total_price_idr: priceIdr },
        actorType: 'USER',
        actorId: req.user!.userId,
      });

      return inserted.rows[0];
    });

    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
});

// Sandbox / Testing endpoint to simulate payment confirmation
router.post('/:id/confirm', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const booking = await withTransaction(async (client) => {
      const existingRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }
      if (existing.user_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
        throw new AppError(403, ErrorCodes.FORBIDDEN, 'Akses ditolak');
      }
      if (existing.status === 'CONFIRMED') {
        return existing;
      }
      if (existing.status !== 'LOCKED') {
        throw new AppError(422, ErrorCodes.INVALID_BOOKING_STATUS, 'Status pesanan tidak dapat dikonfirmasi');
      }
      if (!existing.expires_at || existing.expires_at.getTime() <= Date.now()) {
        await client.query(
          `UPDATE bookings SET status = 'EXPIRED', expires_at = NULL, updated_at = NOW() WHERE id = $1`,
          [id]
        );
        throw new AppError(410, ErrorCodes.LOCK_EXPIRED, 'Waktu kunci slot sudah habis, silakan pilih ulang jadwal');
      }

      const updated = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'CONFIRMED', expires_at = NULL, payment_method = 'SANDBOX_QRIS', updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: id,
        action: 'BOOKING_CONFIRMED',
        oldValue: { status: 'LOCKED' },
        newValue: { status: 'CONFIRMED', payment_method: 'SANDBOX_QRIS' },
        actorType: 'USER',
        actorId: req.user!.userId,
      });

      return updated.rows[0];
    });

    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const statusFilter = req.query.status ? String(req.query.status) : null;
    let query = `
      SELECT b.*, r.name AS resource_name
      FROM bookings b
      JOIN resources r ON r.id = b.resource_id
      WHERE b.user_id = $1
    `;
    const params: unknown[] = [req.user!.userId];

    if (statusFilter === 'ACTIVE') {
      query += ` AND b.status IN ('CONFIRMED', 'LOCKED')`;
    } else if (statusFilter === 'HISTORY') {
      query += ` AND b.status IN ('COMPLETED', 'CANCELLED', 'EXPIRED', 'NO_SHOW')`;
    }

    query += ` ORDER BY b.start_time DESC`;

    const result = await pool.query<BookingRow & { resource_name: string }>(query, params);
    const now = new Date();

    const bookings = result.rows.map((b) => {
      const beforeCutoff = isBeforeCutoff(b.start_time, now);
      const canCancel = b.status === 'CONFIRMED' && beforeCutoff;
      const canReschedule = b.status === 'CONFIRMED' && beforeCutoff && b.reschedule_count < 1;
      return {
        ...b,
        policy_deadline_utc: getPolicyDeadlineUtc(b.start_time).toISOString(),
        can_cancel: canCancel,
        can_reschedule: canReschedule,
      };
    });

    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const body = cancelSchema.parse(req.body);

    const booking = await withTransaction(async (client) => {
      const existingRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
        [id]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }
      if (existing.user_id !== req.user!.userId) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, 'Anda tidak memiliki akses ke pesanan ini');
      }
      if (existing.status !== 'CONFIRMED') {
        throw new AppError(422, ErrorCodes.INVALID_BOOKING_STATUS, 'Hanya pesanan terkonfirmasi yang dapat dibatalkan');
      }
      if (!isBeforeCutoff(existing.start_time)) {
        throw new AppError(
          422,
          ErrorCodes.CANCELLATION_WINDOW_CLOSED,
          'Batas waktu pembatalan (3 jam sebelum mulai) sudah terlewati'
        );
      }

      const updated = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'CANCELLED',
             cancelled_at = NOW(),
             cancelled_by = 'USER',
             cancellation_reason = $2,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [id, body.reason ?? 'Dibatalkan oleh pelanggan']
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: id,
        action: 'BOOKING_CANCELLED_BY_USER',
        oldValue: { status: 'CONFIRMED' },
        newValue: { status: 'CANCELLED', reason: body.reason ?? null },
        actorType: 'USER',
        actorId: req.user!.userId,
      });

      return updated.rows[0];
    });

    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reschedule', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const body = rescheduleSchema.parse(req.body);
    const newStart = new Date(body.new_start_time);
    const newEnd = new Date(body.new_end_time);

    if (newEnd.getTime() <= newStart.getTime()) {
      throw new AppError(400, ErrorCodes.INVALID_TIME_RANGE, 'Waktu selesai harus lebih besar dari waktu mulai');
    }
    if (newStart.getTime() <= Date.now()) {
      throw new AppError(400, ErrorCodes.PAST_TIME_NOT_ALLOWED, 'Tidak dapat memindahkan jadwal ke masa lalu');
    }

    const newBooking = await withTransaction(async (client) => {
      const oldRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
        [id]
      );
      const oldBooking = oldRes.rows[0];
      if (!oldBooking) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }
      if (oldBooking.user_id !== req.user!.userId) {
        throw new AppError(403, ErrorCodes.FORBIDDEN, 'Akses ditolak');
      }
      if (oldBooking.status !== 'CONFIRMED') {
        throw new AppError(422, ErrorCodes.INVALID_BOOKING_STATUS, 'Hanya pesanan terkonfirmasi yang dapat diubah jadwalnya');
      }
      if (oldBooking.reschedule_count >= 1) {
        throw new AppError(422, ErrorCodes.MAX_RESCHEDULE_EXCEEDED, 'Kuota ubah jadwal maksimal 1 kali per pesanan');
      }
      if (!isBeforeCutoff(oldBooking.start_time)) {
        throw new AppError(
          422,
          ErrorCodes.RESCHEDULE_WINDOW_CLOSED,
          'Batas waktu ubah jadwal (3 jam sebelum mulai) sudah terlewati'
        );
      }

      const resResult = await client.query<ResourceRow>(
        'SELECT * FROM resources WHERE id = $1 AND is_active = TRUE',
        [oldBooking.resource_id]
      );
      const resource = resResult.rows[0];
      if (!resource) {
        throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak aktif');
      }

      // Cancel old booking first (so adjacent/overlapping reschedule on same resource succeeds)
      await client.query(
        `UPDATE bookings
         SET status = 'CANCELLED',
             cancelled_at = NOW(),
             cancelled_by = 'USER',
             cancellation_reason = 'RESCHEDULED',
             updated_at = NOW()
         WHERE id = $1`,
        [id]
      );

      // Calculate new price
      const rulesRes = await client.query<PricingRuleRow>(
        'SELECT * FROM pricing_rules WHERE resource_id = $1 AND is_active = TRUE',
        [resource.id]
      );
      const { priceIdr, appliedTier } = calculateSlotPrice(
        newStart,
        resource.base_price_idr,
        rulesRes.rows
      );
      const priceDiff = priceIdr - oldBooking.total_price_idr;
      const occupiedEnd = new Date(newEnd.getTime() + resource.buffer_minutes * 60 * 1000);
      const newCode = generateBookingCode();

      const inserted = await client.query<BookingRow>(
        `INSERT INTO bookings (
           booking_code, resource_id, user_id, customer_name, customer_phone, customer_notes,
           start_time, end_time, occupied_end_time, status, expires_at,
           total_price_idr, applied_pricing_tier, payment_method,
           rescheduled_from_id, reschedule_count, price_difference_idr
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'CONFIRMED', NULL, $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          newCode,
          resource.id,
          oldBooking.user_id,
          oldBooking.customer_name,
          oldBooking.customer_phone,
          oldBooking.customer_notes,
          newStart,
          newEnd,
          occupiedEnd,
          priceIdr,
          appliedTier,
          oldBooking.payment_method,
          oldBooking.id,
          oldBooking.reschedule_count + 1,
          priceDiff,
        ]
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: inserted.rows[0].id,
        action: 'BOOKING_RESCHEDULED',
        oldValue: { old_booking_id: oldBooking.id, old_start: oldBooking.start_time },
        newValue: { new_booking_id: inserted.rows[0].id, new_start: newStart, price_difference_idr: priceDiff },
        actorType: 'USER',
        actorId: req.user!.userId,
      });

      return inserted.rows[0];
    });

    res.json({ booking: newBooking });
  } catch (err) {
    next(err);
  }
});

export default router;
