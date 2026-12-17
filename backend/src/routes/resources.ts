import { Router, Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool';
import { AppError, ErrorCodes } from '../utils/errors';
import {
  isValidDateString,
  wibToUtc,
  utcToWibParts,
  intervalsOverlap,
  MAX_BOOKING_DAYS_AHEAD,
} from '../utils/time';
import { calculateSlotPrice } from '../utils/pricing';
import {
  ResourceRow,
  OperationalHourRow,
  PricingRuleRow,
  BlackoutDateRow,
  BookingRow,
  SlotStatus,
} from '../types';

const router = Router();

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await pool.query<ResourceRow>(
      `SELECT id, name, description, vertical, slot_duration_minutes, buffer_minutes, base_price_idr, is_active
       FROM resources
       WHERE is_active = TRUE
       ORDER BY name ASC`
    );
    res.json({ resources: result.rows });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/availability', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const dateStr = String(req.query.date || '');

    if (!isValidDateString(dateStr)) {
      throw new AppError(400, ErrorCodes.INVALID_DATE_FORMAT, 'Format tanggal harus YYYY-MM-DD');
    }

    const resResult = await pool.query<ResourceRow>(
      'SELECT * FROM resources WHERE id = $1 AND is_active = TRUE',
      [id]
    );
    const resource = resResult.rows[0];
    if (!resource) {
      throw new AppError(404, ErrorCodes.RESOURCE_NOT_FOUND, 'Resource tidak ditemukan atau nonaktif');
    }

    const now = new Date();
    const todayWib = utcToWibParts(now).dateStr;
    const maxDateUtc = new Date(wibToUtc(todayWib, '00:00').getTime() + MAX_BOOKING_DAYS_AHEAD * 86400000);
    const requestedDayStartUtc = wibToUtc(dateStr, '00:00');
    const requestedDayEndUtc = wibToUtc(dateStr, '23:59:59');

    if (dateStr < todayWib) {
      throw new AppError(400, ErrorCodes.PAST_TIME_NOT_ALLOWED, 'Tidak dapat melihat jadwal masa lalu');
    }
    if (requestedDayStartUtc.getTime() > maxDateUtc.getTime()) {
      return res.json({ resource, date: dateStr, is_closed: true, slots: [] });
    }

    const { dayOfWeek } = utcToWibParts(wibToUtc(dateStr, '12:00'));

    const opHoursRes = await pool.query<OperationalHourRow>(
      'SELECT * FROM operational_hours WHERE resource_id = $1 AND day_of_week = $2',
      [id, dayOfWeek]
    );
    const opHour = opHoursRes.rows[0];

    if (!opHour || opHour.is_closed) {
      return res.json({
        resource,
        date: dateStr,
        is_closed: true,
        message: 'Tidak ada jadwal operasional pada hari ini',
        slots: [],
      });
    }

    // Fetch pricing rules, blackouts, and active bookings (lazy evaluation for LOCKED)
    const [rulesRes, blackoutsRes, bookingsRes] = await Promise.all([
      pool.query<PricingRuleRow>(
        'SELECT * FROM pricing_rules WHERE resource_id = $1 AND is_active = TRUE',
        [id]
      ),
      pool.query<BlackoutDateRow>(
        `SELECT * FROM blackout_dates
         WHERE resource_id = $1
           AND tstzrange(start_time, end_time, '[)') && tstzrange($2, $3, '[)')`,
        [id, requestedDayStartUtc, requestedDayEndUtc]
      ),
      pool.query<BookingRow>(
        `SELECT id, start_time, end_time, occupied_end_time, status, expires_at
         FROM bookings
         WHERE resource_id = $1
           AND tstzrange(start_time, occupied_end_time, '[)') && tstzrange($2, $3, '[)')
           AND (
             status IN ('CONFIRMED', 'COMPLETED')
             OR (status = 'LOCKED' AND expires_at > NOW())
           )`,
        [id, requestedDayStartUtc, requestedDayEndUtc]
      ),
    ]);

    const openUtc = wibToUtc(dateStr, opHour.open_time);
    const closeUtc = wibToUtc(dateStr, opHour.close_time);
    const durationMs = resource.slot_duration_minutes * 60 * 1000;
    const bufferMs = resource.buffer_minutes * 60 * 1000;

    const slots = [];
    let cursorMs = openUtc.getTime();

    while (cursorMs + durationMs <= closeUtc.getTime()) {
      const slotStart = new Date(cursorMs);
      const slotEnd = new Date(cursorMs + durationMs);
      const slotOccupiedEnd = new Date(cursorMs + durationMs + bufferMs);

      const startLabel = utcToWibParts(slotStart).timeStr;
      const endLabel = utcToWibParts(slotEnd).timeStr;

      const { priceIdr, appliedTier } = calculateSlotPrice(
        slotStart,
        resource.base_price_idr,
        rulesRes.rows
      );

      let slotStatus: SlotStatus = 'AVAILABLE';
      let lockedUntil: string | null = null;

      // Priority: PAST > BLOCKED > BOOKED > LOCKED > AVAILABLE
      if (slotStart.getTime() <= now.getTime()) {
        slotStatus = 'PAST';
      } else if (
        blackoutsRes.rows.some((b) => intervalsOverlap(slotStart, slotEnd, b.start_time, b.end_time))
      ) {
        slotStatus = 'BLOCKED';
      } else {
        const overlappingBooking = bookingsRes.rows.find((bk) =>
          intervalsOverlap(slotStart, slotOccupiedEnd, bk.start_time, bk.occupied_end_time)
        );
        if (overlappingBooking) {
          if (overlappingBooking.status === 'LOCKED') {
            slotStatus = 'LOCKED';
            lockedUntil = overlappingBooking.expires_at
              ? overlappingBooking.expires_at.toISOString()
              : null;
          } else {
            slotStatus = 'BOOKED';
          }
        }
      }

      slots.push({
        start_time: slotStart.toISOString(),
        end_time: slotEnd.toISOString(),
        local_label: `${startLabel} - ${endLabel} WIB`,
        slot_status: slotStatus,
        locked_until: lockedUntil,
        price_idr: priceIdr,
        applied_pricing_tier: appliedTier,
      });

      cursorMs += durationMs;
    }

    res.json({
      resource,
      date: dateStr,
      is_closed: false,
      slots,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
