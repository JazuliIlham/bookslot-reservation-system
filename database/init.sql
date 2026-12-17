-- Enable btree_gist for exclusion constraints on (resource_id, tstzrange)
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Enum for booking status
DO $$ BEGIN
    CREATE TYPE booking_status AS ENUM (
        'LOCKED',
        'EXPIRED',
        'CONFIRMED',
        'CANCELLED',
        'COMPLETED',
        'NO_SHOW'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    phone_number VARCHAR(30) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'ADMIN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Resources table (Futsal fields, etc. - generic for future verticals)
CREATE TABLE IF NOT EXISTS resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    description TEXT,
    vertical VARCHAR(50) NOT NULL DEFAULT 'FUTSAL',
    slot_duration_minutes INT NOT NULL DEFAULT 60 CHECK (slot_duration_minutes > 0),
    buffer_minutes INT NOT NULL DEFAULT 15 CHECK (buffer_minutes >= 0),
    base_price_idr INT NOT NULL CHECK (base_price_idr >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Operational hours per resource per day (0 = Minggu .. 6 = Sabtu)
CREATE TABLE IF NOT EXISTS operational_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    open_time TIME NOT NULL,
    close_time TIME NOT NULL,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_operational_time_order CHECK (close_time > open_time),
    CONSTRAINT uq_resource_day UNIQUE (resource_id, day_of_week)
);

-- Blackout dates
CREATE TABLE IF NOT EXISTS blackout_dates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_blackout_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_blackout_resource_range
    ON blackout_dates USING GIST (resource_id, tstzrange(start_time, end_time, '[)'));

-- Pricing rules
CREATE TABLE IF NOT EXISTS pricing_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    days_of_week SMALLINT[] NOT NULL, -- e.g. {1,2,3,4,5}
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    price_idr INT NOT NULL CHECK (price_idr >= 0),
    priority INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_pricing_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_pricing_rules_lookup
    ON pricing_rules (resource_id, priority DESC)
    WHERE is_active = TRUE;

-- Bookings table
CREATE TABLE IF NOT EXISTS bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_code VARCHAR(32) UNIQUE NOT NULL,
    resource_id UUID NOT NULL REFERENCES resources(id),
    user_id UUID REFERENCES users(id), -- nullable for walk-in/manual bookings
    customer_name VARCHAR(150) NOT NULL,
    customer_phone VARCHAR(30) NOT NULL,
    customer_notes TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    occupied_end_time TIMESTAMPTZ NOT NULL, -- end_time + buffer_minutes for overlap exclusion
    status booking_status NOT NULL DEFAULT 'LOCKED',
    expires_at TIMESTAMPTZ,
    total_price_idr INT NOT NULL CHECK (total_price_idr >= 0),
    applied_pricing_tier VARCHAR(120) NOT NULL,
    idempotency_key VARCHAR(100) UNIQUE,
    payment_method VARCHAR(50),
    payment_review_needed BOOLEAN NOT NULL DEFAULT FALSE,
    rescheduled_from_id UUID REFERENCES bookings(id),
    reschedule_count INT NOT NULL DEFAULT 0,
    price_difference_idr INT NOT NULL DEFAULT 0,
    cancelled_at TIMESTAMPTZ,
    cancelled_by VARCHAR(20) CHECK (cancelled_by IN ('USER', 'ADMIN', 'SYSTEM')),
    cancellation_reason TEXT,
    is_manual BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_booking_time_order CHECK (end_time > start_time),
    CONSTRAINT chk_occupied_time_order CHECK (occupied_end_time >= end_time),
    CONSTRAINT chk_locked_has_expiry CHECK (
        (status = 'LOCKED' AND expires_at IS NOT NULL) OR
        (status <> 'LOCKED')
    ),
    CONSTRAINT excl_no_double_booking EXCLUDE USING GIST (
        resource_id WITH =,
        tstzrange(start_time, occupied_end_time, '[)') WITH &&
    ) WHERE (status IN ('LOCKED', 'CONFIRMED', 'COMPLETED'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_schedule
    ON bookings (user_id, start_time DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_expired_locks
    ON bookings (expires_at)
    WHERE status = 'LOCKED';

CREATE INDEX IF NOT EXISTS idx_bookings_admin_calendar
    ON bookings (resource_id, start_time, status);

-- Audit logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(80) NOT NULL,
    old_value JSONB,
    new_value JSONB,
    actor_type VARCHAR(20) NOT NULL CHECK (actor_type IN ('USER', 'ADMIN', 'SYSTEM', 'WEBHOOK')),
    actor_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id, created_at DESC);

-- ==========================================
-- SEED DATA FOR MVP (Futsal / Mini Soccer)
-- ==========================================

-- Demo Users (password for both: "Password123!")
-- bcrypt hash for "Password123!"
INSERT INTO users (id, email, password_hash, full_name, phone_number, role)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'admin@bookslot.id', '$2a$10$jyxU2EYzfsbfO4LvjaS90OH2BRTNOIKCNolY9PgR5gp7nR3VaXM3a', 'Pak Andi (Admin)', '081234567890', 'ADMIN'),
    ('22222222-2222-2222-2222-222222222222', 'budi@bookslot.id', '$2a$10$jyxU2EYzfsbfO4LvjaS90OH2BRTNOIKCNolY9PgR5gp7nR3VaXM3a', 'Budi Santoso', '081298765432', 'CUSTOMER')
ON CONFLICT (email) DO NOTHING;

-- Demo Resources
INSERT INTO resources (id, name, description, vertical, slot_duration_minutes, buffer_minutes, base_price_idr, is_active)
VALUES
    ('aaaa1111-1111-1111-1111-111111111111', 'Lapangan A (Rumput Sintetis)', 'Lapangan futsal indoor dengan rumput sintetis FIFA standard, pencahayaan LED, dan tribun penonton.', 'FUTSAL', 60, 15, 150000, TRUE),
    ('bbbb2222-2222-2222-2222-222222222222', 'Lapangan B (Vinyl Pro)', 'Lapangan futsal indoor dengan lantai interlock vinyl anti-slip, cocok untuk pertandingan kompetitif.', 'FUTSAL', 60, 15, 130000, TRUE),
    ('cccc3333-3333-3333-3333-333333333333', 'Mini Soccer Outdoor', 'Lapangan mini soccer 7v7 outdoor dengan rumput sintetis premium dan lampu sorot malam.', 'FUTSAL', 60, 15, 350000, TRUE),
    ('dddd4444-4444-4444-4444-444444444444', 'Lapangan C (Rumput Hybrid)', 'Lapangan futsal indoor dengan rumput hybrid empuk untuk mengurangi risiko cedera lutut.', 'FUTSAL', 60, 15, 165000, TRUE),
    ('eeee5555-5555-5555-5555-555555555555', 'Lapangan D (Indoor AC VIP)', 'Lapangan futsal indoor ber-AC dengan ruang tunggu VIP dan papan skor digital.', 'FUTSAL', 60, 15, 200000, TRUE),
    ('ffff6666-6666-6666-6666-666666666666', 'Mini Soccer Rooftop', 'Lapangan mini soccer outdoor di area rooftop dengan pemandangan kota dan lampu sorot.', 'FUTSAL', 60, 15, 380000, TRUE)
ON CONFLICT DO NOTHING;

-- Operational Hours (08:00 - 23:00 WIB every day for all 3 resources)
INSERT INTO operational_hours (resource_id, day_of_week, open_time, close_time, is_closed)
SELECT r.id, d.day, '08:00:00'::TIME, '23:00:00'::TIME, FALSE
FROM resources r
CROSS JOIN generate_series(0, 6) AS d(day)
ON CONFLICT (resource_id, day_of_week) DO NOTHING;

-- Pricing Rules for Lapangan A
INSERT INTO pricing_rules (resource_id, name, days_of_week, start_time, end_time, price_idr, priority, is_active)
VALUES
    ('aaaa1111-1111-1111-1111-111111111111', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 220000, 10, TRUE),
    ('aaaa1111-1111-1111-1111-111111111111', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 250000, 20, TRUE),
    ('bbbb2222-2222-2222-2222-222222222222', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 190000, 10, TRUE),
    ('bbbb2222-2222-2222-2222-222222222222', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 210000, 20, TRUE),
    ('cccc3333-3333-3333-3333-333333333333', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 450000, 10, TRUE),
    ('cccc3333-3333-3333-3333-333333333333', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 500000, 20, TRUE),
    ('dddd4444-4444-4444-4444-444444444444', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 235000, 10, TRUE),
    ('dddd4444-4444-4444-4444-444444444444', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 260000, 20, TRUE),
    ('eeee5555-5555-5555-5555-555555555555', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 280000, 10, TRUE),
    ('eeee5555-5555-5555-5555-555555555555', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 310000, 20, TRUE),
    ('ffff6666-6666-6666-6666-666666666666', 'Tarif Malam Weekday', ARRAY[1,2,3,4,5]::SMALLINT[], '18:00:00', '23:00:00', 480000, 10, TRUE),
    ('ffff6666-6666-6666-6666-666666666666', 'Tarif Akhir Pekan', ARRAY[0,6]::SMALLINT[], '08:00:00', '23:00:00', 520000, 20, TRUE)
ON CONFLICT DO NOTHING;
