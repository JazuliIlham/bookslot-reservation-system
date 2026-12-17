import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle,
  XCircle,
  Ban,
  Plus,
  RefreshCw,
  Settings,
  AlertOctagon,
} from 'lucide-react';
import { apiFetch, ApiError } from '../utils/api';
import { Resource, Booking } from '../types';
import { formatRupiah, formatWibTime, getTodayWibDateStr } from '../utils/format';

interface Blackout {
  id: string;
  start_time: string;
  end_time: string;
  reason: string;
}

export const AdminDashboardPage: React.FC = () => {
  const [resources, setResources] = useState<Resource[]>([]);
  const [selectedResourceId, setSelectedResourceId] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>(getTodayWibDateStr());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blackouts, setBlackouts] = useState<Blackout[]>([]);
  const [kpi, setKpi] = useState({ active_count: 0, checked_in_count: 0, estimated_revenue_idr: 0 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Blackout modal
  const [showBlackoutModal, setShowBlackoutModal] = useState(false);
  const [blackoutAllDay, setBlackoutAllDay] = useState(true);
  const [blackoutStart, setBlackoutStart] = useState('08:00');
  const [blackoutEnd, setBlackoutEnd] = useState('12:00');
  const [blackoutReason, setBlackoutReason] = useState('');
  const [blackoutError, setBlackoutError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ resources: Resource[] }>('/admin/resources').then((res) => {
      setResources(res.resources);
      if (res.resources.length > 0) {
        setSelectedResourceId(res.resources[0].id);
      }
    });
  }, []);

  const loadSchedule = useCallback(async () => {
    if (!selectedResourceId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{
        kpi: { active_count: number; checked_in_count: number; estimated_revenue_idr: number };
        blackouts: Blackout[];
        bookings: Booking[];
      }>(`/admin/schedule?resource_id=${selectedResourceId}&date=${dateStr}&timezone=Asia/Jakarta`);
      setKpi(res.kpi);
      setBlackouts(res.blackouts);
      setBookings(res.bookings);
    } finally {
      setLoading(false);
    }
  }, [selectedResourceId, dateStr]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const handleAttendance = async (bookingId: string, status: 'COMPLETED' | 'NO_SHOW') => {
    try {
      await apiFetch(`/admin/bookings/${bookingId}/attendance`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setToast(`Status berhasil diubah menjadi ${status}`);
      loadSchedule();
    } catch (err: unknown) {
      setToast(err instanceof Error ? err.message : 'Gagal memperbarui status');
    }
  };

  const handleAdminCancel = async (bookingId: string) => {
    const reason = window.prompt('Masukkan alasan pembatalan admin:');
    if (!reason) return;
    try {
      await apiFetch(`/admin/bookings/${bookingId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setToast('Pesanan dibatalkan oleh admin.');
      loadSchedule();
    } catch (err: unknown) {
      setToast(err instanceof Error ? err.message : 'Gagal membatalkan');
    }
  };

  const handleCreateBlackout = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlackoutError(null);
    const startWib = blackoutAllDay ? '00:00' : blackoutStart;
    const endWib = blackoutAllDay ? '23:59' : blackoutEnd;
    // Convert WIB (+07:00) to ISO UTC
    const startIso = new Date(`${dateStr}T${startWib}:00+07:00`).toISOString();
    const endIso = new Date(`${dateStr}T${endWib}:00+07:00`).toISOString();

    try {
      await apiFetch('/admin/blackout-dates', {
        method: 'POST',
        body: JSON.stringify({
          resource_id: selectedResourceId,
          start_time: startIso,
          end_time: endIso,
          reason: blackoutReason,
        }),
      });
      setShowBlackoutModal(false);
      setBlackoutReason('');
      setToast('Blackout date berhasil ditambahkan.');
      loadSchedule();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        const codes = (err.details as { conflicting_booking_codes?: string[] })?.conflicting_booking_codes;
        setBlackoutError(
          `${err.message}${codes?.length ? ` Kode terdampak: ${codes.join(', ')}` : ''}`
        );
      } else {
        setBlackoutError(err instanceof Error ? err.message : 'Gagal menyimpan blackout');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard Operasional Admin</h1>
          <p className="text-sm text-slate-600">Pantau timeline harian, check-in, dan blokir jadwal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/bookings/new"
            className="min-h-[44px] px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-xl inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Booking Manual</span>
          </Link>
          <button
            onClick={() => setShowBlackoutModal(true)}
            className="min-h-[44px] px-4 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-xl inline-flex items-center gap-1.5"
          >
            <Ban className="w-4 h-4" />
            <span>+ Tambah Blackout</span>
          </button>
          <Link
            to="/admin/resources"
            className="min-h-[44px] px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-xl inline-flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4" />
            <span>Kelola Resource</span>
          </Link>
        </div>
      </div>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm flex justify-between">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="font-bold">&times;</button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row gap-3 items-end">
        <div className="flex-1 w-full">
          <label className="block text-xs font-medium text-slate-500 mb-1">Resource / Lapangan</label>
          <select
            value={selectedResourceId}
            onChange={(e) => setSelectedResourceId(e.target.value)}
            className="w-full min-h-[44px] px-3 border border-slate-300 rounded-lg text-sm"
          >
            {resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-48">
          <label className="block text-xs font-medium text-slate-500 mb-1">Tanggal (WIB)</label>
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="w-full min-h-[44px] px-3 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        <button
          onClick={loadSchedule}
          className="min-h-[44px] px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Pesanan Aktif</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{kpi.active_count}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Sudah Check-in (Selesai)</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{kpi.checked_in_count}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500">Estimasi Pendapatan</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{formatRupiah(kpi.estimated_revenue_idr)}</div>
        </div>
      </div>

      {/* Blackout Banner */}
      {blackouts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
            <AlertOctagon className="w-4 h-4" />
            <span>Blackout Aktif pada Tanggal Ini</span>
          </div>
          {blackouts.map((b) => (
            <div key={b.id} className="text-xs text-red-700">
              {formatWibTime(b.start_time)} - {formatWibTime(b.end_time)}: <strong>{b.reason}</strong>
            </div>
          ))}
        </div>
      )}

      {/* Timeline */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-slate-800 text-sm">
          Timeline Jadwal Harian
        </div>
        {loading ? (
          <div className="p-6 text-center text-sm text-slate-500">Memuat timeline...</div>
        ) : bookings.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada pesanan pada tanggal ini.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-slate-100 px-2 py-0.5 rounded">
                      {b.booking_code}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {formatWibTime(b.start_time)} - {formatWibTime(b.end_time)}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {b.status}
                    </span>
                    {b.is_manual && (
                      <span className="text-xs bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full">
                        Manual ({b.payment_method})
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-700">
                    {b.customer_name} &bull; <span className="text-slate-500">{b.customer_phone}</span>
                  </div>
                  <div className="text-xs text-slate-500">{formatRupiah(b.total_price_idr)}</div>
                </div>

                {b.status === 'CONFIRMED' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleAttendance(b.id, 'COMPLETED')}
                      className="min-h-[40px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Check-in Hadir</span>
                    </button>
                    <button
                      onClick={() => handleAttendance(b.id, 'NO_SHOW')}
                      className="min-h-[40px] px-3 bg-orange-500 hover:bg-orange-600 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>No-Show</span>
                    </button>
                    <button
                      onClick={() => handleAdminCancel(b.id)}
                      className="min-h-[40px] px-3 border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium rounded-lg"
                    >
                      Batalkan
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Tambah Blackout */}
      {showBlackoutModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateBlackout} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Tambah Blackout Date ({dateStr})</h2>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={blackoutAllDay}
                onChange={(e) => setBlackoutAllDay(e.target.checked)}
              />
              <span>Blokir seharian penuh</span>
            </label>

            {!blackoutAllDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Jam Mulai (WIB)</label>
                  <input
                    type="time"
                    value={blackoutStart}
                    onChange={(e) => setBlackoutStart(e.target.value)}
                    className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Jam Selesai (WIB)</label>
                  <input
                    type="time"
                    value={blackoutEnd}
                    onChange={(e) => setBlackoutEnd(e.target.value)}
                    className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-500 mb-1">Alasan Blokir (Wajib)</label>
              <textarea
                required
                rows={3}
                value={blackoutReason}
                onChange={(e) => setBlackoutReason(e.target.value)}
                placeholder="Contoh: Perawatan rumput lapangan"
                className="w-full p-3 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            {blackoutError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-lg">
                {blackoutError}
              </div>
            )}

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowBlackoutModal(false)}
                className="min-h-[44px] px-4 rounded-lg border border-slate-300 text-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium"
              >
                Simpan Blackout
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
