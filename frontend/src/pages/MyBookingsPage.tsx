import React, { useEffect, useState, useCallback } from 'react';
import { Calendar, RefreshCw, XCircle, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { Booking, BookingStatus, Slot } from '../types';
import { formatRupiah, formatWibDate, formatWibTime, getNext14DaysWib } from '../utils/format';

const STATUS_BADGE: Record<BookingStatus, { label: string; cls: string }> = {
  LOCKED: { label: 'Menunggu Pembayaran', cls: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Terkonfirmasi', cls: 'bg-emerald-100 text-emerald-800' },
  COMPLETED: { label: 'Selesai', cls: 'bg-slate-200 text-slate-700' },
  CANCELLED: { label: 'Dibatalkan', cls: 'bg-red-100 text-red-800' },
  EXPIRED: { label: 'Kedaluwarsa', cls: 'bg-slate-100 text-slate-500' },
  NO_SHOW: { label: 'Tidak Hadir', cls: 'bg-orange-100 text-orange-800' },
};

export const MyBookingsPage: React.FC = () => {
  const [tab, setTab] = useState<'ACTIVE' | 'HISTORY'>('ACTIVE');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Booking | null>(null);
  const days = getNext14DaysWib();
  const [rescheduleDate, setRescheduleDate] = useState(days[0].dateStr);
  const [rescheduleSlots, setRescheduleSlots] = useState<Slot[]>([]);
  const [selectedNewSlot, setSelectedNewSlot] = useState<Slot | null>(null);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ bookings: Booking[] }>(`/bookings/me?status=${tab}`);
      setBookings(res.bookings);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (!rescheduleTarget) return;
    setSelectedNewSlot(null);
    setRescheduleError(null);
    apiFetch<{ slots: Slot[] }>(
      `/resources/${rescheduleTarget.resource_id}/availability?date=${rescheduleDate}&timezone=Asia/Jakarta`
    )
      .then((res) => setRescheduleSlots(res.slots.filter((s) => s.slot_status === 'AVAILABLE')))
      .catch(() => setRescheduleSlots([]));
  }, [rescheduleTarget, rescheduleDate]);

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    try {
      await apiFetch(`/bookings/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason || undefined }),
      });
      setCancelTarget(null);
      setCancelReason('');
      setToast('Pesanan berhasil dibatalkan. Slot telah dilepas.');
      loadBookings();
    } catch (err: unknown) {
      setToast(err instanceof Error ? err.message : 'Gagal membatalkan pesanan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduleTarget || !selectedNewSlot) return;
    setSubmitting(true);
    setRescheduleError(null);
    try {
      await apiFetch(`/bookings/${rescheduleTarget.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({
          new_start_time: selectedNewSlot.start_time,
          new_end_time: selectedNewSlot.end_time,
        }),
      });
      setRescheduleTarget(null);
      setToast('Jadwal berhasil diubah!');
      loadBookings();
    } catch (err: unknown) {
      setRescheduleError(err instanceof Error ? err.message : 'Gagal mengubah jadwal');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">Jadwal Saya</h1>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex justify-between items-center">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="font-bold px-2">
            &times;
          </button>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('ACTIVE')}
          className={`min-h-[44px] px-4 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'ACTIVE'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Jadwal Aktif
        </button>
        <button
          onClick={() => setTab('HISTORY')}
          className={`min-h-[44px] px-4 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'HISTORY'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Riwayat &amp; Dibatalkan
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
          <Calendar className="w-10 h-10 mx-auto mb-2 text-slate-400" />
          <p>Belum ada pesanan pada tab ini.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const badge = STATUS_BADGE[b.status];
            return (
              <div
                key={b.id}
                className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row justify-between gap-4 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2.5 py-1 rounded">
                      {b.booking_code}
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {b.reschedule_count > 0 && (
                      <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                        Diubah {b.reschedule_count}x
                      </span>
                    )}
                  </div>
                  <h2 className="font-bold text-slate-900">{b.resource_name || 'Lapangan'}</h2>
                  <div className="text-sm text-slate-600">
                    {formatWibDate(b.start_time)} &bull; {formatWibTime(b.start_time)} - {formatWibTime(b.end_time)}
                  </div>
                  <div className="text-sm font-bold text-emerald-700">{formatRupiah(b.total_price_idr)}</div>
                  {b.status === 'CONFIRMED' && b.policy_deadline_utc && (
                    <div className="text-xs text-slate-500">
                      Batas ubah/batal: {formatWibDate(b.policy_deadline_utc)} {formatWibTime(b.policy_deadline_utc)}
                    </div>
                  )}
                </div>

                {b.status === 'CONFIRMED' && (
                  <div className="flex sm:flex-col gap-2 justify-end shrink-0">
                    <button
                      disabled={!b.can_reschedule}
                      onClick={() => setRescheduleTarget(b)}
                      className="min-h-[44px] px-4 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Ubah Jadwal</span>
                    </button>
                    <button
                      disabled={!b.can_cancel}
                      onClick={() => setCancelTarget(b)}
                      className="min-h-[44px] px-4 text-sm font-medium rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Batalkan</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Batalkan */}
      {cancelTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2 text-red-600 font-bold text-lg">
              <AlertTriangle className="w-5 h-5" />
              <h2>Batalkan Pesanan {cancelTarget.booking_code}?</h2>
            </div>
            <p className="text-sm text-slate-600">
              Slot akan langsung dilepas agar dapat dipesan pelanggan lain. Tindakan ini tidak dapat dibatalkan. Pengembalian dana diproses manual oleh admin.
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Alasan pembatalan (opsional)"
              className="w-full p-3 border border-slate-300 rounded-lg text-sm"
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-slate-700 text-sm"
              >
                Kembali
              </button>
              <button
                onClick={handleCancel}
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium"
              >
                {submitting ? 'Memproses...' : 'Ya, Batalkan Jadwal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ubah Jadwal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-slate-900">
              Ubah Jadwal ({rescheduleTarget.booking_code})
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Pilih Tanggal Baru</label>
              <select
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full min-h-[44px] px-3 border border-slate-300 rounded-lg text-sm"
              >
                {days.map((d) => (
                  <option key={d.dateStr} value={d.dateStr}>
                    {d.dayName}, {d.label} ({d.dateStr})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Slot Tersedia</label>
              {rescheduleSlots.length === 0 ? (
                <p className="text-sm text-slate-500 py-2">Tidak ada slot tersedia pada tanggal ini.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {rescheduleSlots.map((s) => (
                    <button
                      key={s.start_time}
                      onClick={() => setSelectedNewSlot(s)}
                      className={`p-2.5 rounded-lg border text-left text-xs ${
                        selectedNewSlot?.start_time === s.start_time
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="font-bold">{s.local_label}</div>
                      <div>{formatRupiah(s.price_idr)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {selectedNewSlot && (
              <div className="bg-slate-50 p-3 rounded-lg text-xs space-y-1">
                <div className="flex justify-between">
                  <span>Tarif Lama:</span>
                  <span>{formatRupiah(rescheduleTarget.total_price_idr)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tarif Baru:</span>
                  <span>{formatRupiah(selectedNewSlot.price_idr)}</span>
                </div>
                <div className="flex justify-between font-bold border-t pt-1">
                  <span>Selisih Biaya:</span>
                  <span>{formatRupiah(selectedNewSlot.price_idr - rescheduleTarget.total_price_idr)}</span>
                </div>
              </div>
            )}

            {rescheduleError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-lg">
                {rescheduleError}
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setRescheduleTarget(null)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-slate-700 text-sm"
              >
                Batal
              </button>
              <button
                onClick={handleReschedule}
                disabled={!selectedNewSlot || submitting}
                className="min-h-[44px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium"
              >
                {submitting ? 'Menyimpan...' : 'Konfirmasi Jadwal Baru'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
