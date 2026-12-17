import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { withTransaction } from '../db/pool';
import { AppError, ErrorCodes } from '../utils/errors';
import { recordAuditLog } from '../services/auditService';
import { BookingRow } from '../types';

const router = Router();
const WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || 'dev-webhook-secret-change-in-production';

router.post('/payment', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-webhook-signature'] as string | undefined;
    const rawBody = JSON.stringify(req.body);
    const expectedSig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');

    if (!signature || signature !== expectedSig) {
      throw new AppError(401, ErrorCodes.UNAUTHORIZED, 'Signature webhook tidak valid');
    }

    const { booking_code, payment_status, payment_method } = req.body as {
      booking_code?: string;
      payment_status?: string;
      payment_method?: string;
    };

    if (!booking_code) {
      throw new AppError(400, 'INVALID_PAYLOAD', 'booking_code wajib diisi');
    }

    if (payment_status !== 'PAID') {
      res.json({ received: true, action: 'ignored' });
      return;
    }

    const result = await withTransaction(async (client) => {
      const bkRes = await client.query<BookingRow>(
        'SELECT * FROM bookings WHERE booking_code = $1 FOR UPDATE',
        [booking_code]
      );
      const booking = bkRes.rows[0];
      if (!booking) {
        throw new AppError(404, ErrorCodes.BOOKING_NOT_FOUND, 'Pesanan tidak ditemukan');
      }

      // Idempotent: already confirmed
      if (booking.status === 'CONFIRMED') {
        return { status: 'already_confirmed', booking };
      }

      // Late payment after lock expired
      if (
        booking.status === 'EXPIRED' ||
        (booking.status === 'LOCKED' && booking.expires_at && booking.expires_at.getTime() <= Date.now())
      ) {
        await client.query(
          `UPDATE bookings
           SET status = 'EXPIRED', expires_at = NULL, payment_review_needed = TRUE, updated_at = NOW()
           WHERE id = $1`,
          [booking.id]
        );
        await recordAuditLog(client, {
          entityType: 'BOOKING',
          entityId: booking.id,
          action: 'LATE_PAYMENT_NEEDS_REVIEW',
          oldValue: { status: booking.status },
          newValue: { status: 'EXPIRED', payment_review_needed: true },
          actorType: 'WEBHOOK',
        });
        throw new AppError(410, ErrorCodes.LOCK_EXPIRED, 'Lock sudah kedaluwarsa, pembayaran ditandai untuk tinjauan admin');
      }

      if (booking.status !== 'LOCKED') {
        throw new AppError(422, ErrorCodes.INVALID_BOOKING_STATUS, 'Status pesanan tidak valid untuk konfirmasi');
      }

      const updated = await client.query<BookingRow>(
        `UPDATE bookings
         SET status = 'CONFIRMED', expires_at = NULL, payment_method = $2, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [booking.id, payment_method || 'GATEWAY']
      );

      await recordAuditLog(client, {
        entityType: 'BOOKING',
        entityId: booking.id,
        action: 'WEBHOOK_CONFIRMED',
        oldValue: { status: 'LOCKED' },
        newValue: { status: 'CONFIRMED', payment_method: payment_method || 'GATEWAY' },
        actorType: 'WEBHOOK',
      });

      return { status: 'confirmed', booking: updated.rows[0] };
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
