# BookSlot — Time-Based Reservation & Schedule Management

Aplikasi web reservasi berbasis waktu (*slot booking & schedule management*) yang dirancang untuk mencegah *double-booking* pada level database menggunakan **PostgreSQL Exclusion Constraint (`btree_gist`)**, dilengkapi *temporary lock* 10 menit, tarif dinamis, serta portal operasional Admin.

## Fitur Utama

### Sisi Pelanggan
- **Daftar Lapangan & Pencarian:** Filter *Indoor / Outdoor*, pencarian nama/deskripsi, fasilitas, dan harga mulai.
- **Kalender & Slot Picker Real-Time (WIB):** Tampilan 14 hari ke depan dengan status `Tersedia`, `Dikunci`, `Terisi`, `Libur/Tutup`, dan `Lewat`.
- **Temporary Lock 10 Menit:** Mengunci slot secara atomik dengan `Idempotency-Key` dan *countdown timer* berbasis waktu server.
- **Jadwal Saya:** Tab *Jadwal Aktif* & *Riwayat*, pembatalan mandiri, dan *reschedule* maksimal 1x (batas cut-off 3 jam sebelum jam mulai).
- **Halaman Ekosistem:** *Main Bareng*, *Partner With Us*, dan *FAQ*.

### Sisi Admin
- **Dashboard Operasional:** Timeline harian per resource, KPI ringkas, banner *blackout* aktif, serta aksi *Check-in Hadir*, *No-Show*, dan pembatalan admin.
- **Blackout Dates:** Blokir jadwal seharian atau rentang jam tertentu dengan deteksi konflik pesanan aktif (`HTTP 409`).
- **Booking Manual:** Input pesanan *walk-in* / WhatsApp langsung berstatus `CONFIRMED`.
- **Manajemen Resource:** Tambah/edit lapangan, durasi slot, buffer time, harga dasar, dan status aktif.

## Arsitektur & Teknologi
- **Frontend:** React 18, TypeScript, Tailwind CSS, Vite, Nginx
- **Backend:** Node.js 20, Express, TypeScript, `node-postgres` (`pg`), Zod, JWT, `node-cron`
- **Database:** PostgreSQL 16 + ekstensi `btree_gist`
- **Container:** Docker Compose

## Cara Menjalankan

```bash
docker compose up --build -d
```

Akses aplikasi di browser:
- **Pelanggan:** `http://localhost`
- **Admin:** `http://localhost/admin/login`
- **Health Check:** `http://localhost/api/health`

### Akun Demo
- **Pelanggan:** `budi@bookslot.id` / `Password123!`
- **Admin:** `admin@bookslot.id` / `Password123!`

## Pengujian
```bash
# Unit test backend
cd backend
npm test

# Uji konkurensi 20 request simultan
npx tsx scripts/test-concurrency.ts
```
