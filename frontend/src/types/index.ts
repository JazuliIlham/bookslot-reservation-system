export type UserRole = 'CUSTOMER' | 'ADMIN';

export type BookingStatus =
  | 'LOCKED'
  | 'EXPIRED'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';

export type SlotStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'BLOCKED' | 'PAST';

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone_number: string;
  role: UserRole;
}

export interface Resource {
  id: string;
  name: string;
  description: string | null;
  vertical: string;
  slot_duration_minutes: number;
  buffer_minutes: number;
  base_price_idr: number;
  is_active: boolean;
}

export interface Slot {
  start_time: string;
  end_time: string;
  local_label: string;
  slot_status: SlotStatus;
  locked_until: string | null;
  price_idr: number;
  applied_pricing_tier: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  resource_id: string;
  resource_name?: string;
  user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_notes: string | null;
  start_time: string;
  end_time: string;
  status: BookingStatus;
  expires_at: string | null;
  total_price_idr: number;
  applied_pricing_tier: string;
  payment_method: string | null;
  reschedule_count: number;
  price_difference_idr: number;
  policy_deadline_utc?: string;
  can_cancel?: boolean;
  can_reschedule?: boolean;
  is_manual?: boolean;
}
