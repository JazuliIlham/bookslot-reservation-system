export type UserRole = 'CUSTOMER' | 'ADMIN';

export type BookingStatus =
  | 'LOCKED'
  | 'EXPIRED'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';

export type SlotStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'BLOCKED' | 'PAST';

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
}

export interface ResourceRow {
  id: string;
  name: string;
  description: string | null;
  vertical: string;
  slot_duration_minutes: number;
  buffer_minutes: number;
  base_price_idr: number;
  is_active: boolean;
}

export interface OperationalHourRow {
  id: string;
  resource_id: string;
  day_of_week: number;
  open_time: string; // HH:MM:SS
  close_time: string; // HH:MM:SS
  is_closed: boolean;
}

export interface PricingRuleRow {
  id: string;
  resource_id: string;
  name: string;
  days_of_week: number[];
  start_time: string; // HH:MM:SS
  end_time: string; // HH:MM:SS
  price_idr: number;
  priority: number;
  is_active: boolean;
}

export interface BlackoutDateRow {
  id: string;
  resource_id: string;
  start_time: Date;
  end_time: Date;
  reason: string;
}

export interface BookingRow {
  id: string;
  booking_code: string;
  resource_id: string;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_notes: string | null;
  start_time: Date;
  end_time: Date;
  occupied_end_time: Date;
  status: BookingStatus;
  expires_at: Date | null;
  total_price_idr: number;
  applied_pricing_tier: string;
  idempotency_key: string | null;
  payment_method: string | null;
  payment_review_needed: boolean;
  rescheduled_from_id: string | null;
  reschedule_count: number;
  price_difference_idr: number;
  cancelled_at: Date | null;
  cancelled_by: 'USER' | 'ADMIN' | 'SYSTEM' | null;
  cancellation_reason: string | null;
  is_manual: boolean;
  created_at: Date;
  updated_at: Date;
}
