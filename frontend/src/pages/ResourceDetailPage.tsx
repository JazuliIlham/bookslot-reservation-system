import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Lock, AlertCircle, CalendarOff } from 'lucide-react';
import { apiFetch, ApiError } from '../utils/api';
import { Resource, Slot, Booking, SlotStatus } from '../types';
import { formatRupiah, getNext14DaysWib } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const STATUS_STYLES: Record<SlotStatus, { bg: string; label: string }> = {
  AVAILABLE: { bg: 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100', label: 'Tersedia' },
  LOCKED: { bg: 'bg-amber-50 border-amber-300 text-amber-900 opacity-80', label: 'Dikunci' },
  BOOKED: { bg: 'bg-slate-200 border-slate-300 text-slate-600 opacity-75', label: 'Terisi' },
  BLOCKED: { bg: 'bg-red-50 border-red-300 text-red-800 opacity-75', label: 'Libur/Tutup' },
  PAST: { bg: 'bg-slate-100 border-slate-200 text-slate-400 opacity-60', label: 'Lewat' },
};

export const ResourceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const days = getNext14DaysWib();
  const [selectedDate, setSelectedDate] = useState(days[0].dateStr);
  const [resource, setResource] = useState<Resource | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [isClosed, setIsClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [locking, setLocking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAvailability = useCallback(
    async (dateStr: string, signal?: AbortSignal) => {
      if (!id) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiFetch<{
          resource: Resource;
          is_closed: boolean;
          slots: Slot[];
        }>(`/resources/${id}/availability?date=${dateStr}&timezone=Asia/Jakarta`, { signal });
        setResource(res.resource);
        setIsClosed(res.is_closed);
        setSlots(res.slots);
        setSelectedSlot(null);
      } catch (err: unknown) {
        if ((err as Error).name === 'AbortError') return;
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat jadwal');
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAvailability(selectedDate, controller.signal);
    return () => controller.abort();
  }, [selectedDate, fetchAvailability]);

  const handleLockAndPay = async () => {
    if (!selectedSlot || !id) return;
    if (!user) {
      navigate('/login');
      return;
    }

    setLocking(true);
    setErrorMsg(null);
    const idempotencyKey = crypto.randomUUID();

    try {
      const res = await apiFetch<{ booking: Booking }>('/bookings/lock', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          resource_id: id,
          start_time: selectedSlot.start_time,
          end_time: selectedSlot.end_time,
        }),
      });
      sessionStorage.setItem(`lockedBooking_${id}`, JSON.stringify(res.booking));
      navigate(`/checkout/${res.booking.id}`, { state: { booking: res.booking, resource } });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setErrorMsg('Maaf, slot ini baru saja diambil pengguna lain. Jadwal telah diperbarui.');
        fetchAvailability(selectedDate);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunci slot');
      }
    } finally {
      setLocking(false);
    }
  };

  return (
    <div className="space-y-6">
      {resource && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{resource.name}</h1>
              <p className="mt-1 text-sm text-slate-600">{resource.description}</p>
            </div>
            <span className="self-start text-xs font-semibold bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full">
              {resource.vertical}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-3">
              <div className="grid grid-cols-2 py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Fitur</span>
                <span className="font-medium text-slate-900">Parkir, Kamar Mandi, Toilet, Kantin</span>
              </div>
              <div className="grid grid-cols-2 py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Minimal Sewa</span>
                <span className="font-medium text-slate-900">{resource.slot_duration_minutes} menit</span>
              </div>
              <div className="grid grid-cols-2 py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Jeda Buffer</span>
                <span className="font-medium text-slate-900">{resource.buffer_minutes} menit</span>
              </div>
              <div className="pt-1">
                <div className="font-bold text-slate-900 mb-2">Jam Buka (WIB)</div>
                <div className="grid grid-cols-2 gap-y-1 text-xs text-slate-600">
                  <span>Senin - Jumat</span><span className="font-medium text-slate-800">08:00 - 23:00 WIB</span>
                  <span>Sabtu - Minggu</span><span className="font-medium text-slate-800">08:00 - 23:00 WIB</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2">
              <div className="font-bold text-slate-900">Alamat &amp; Kebijakan</div>
              <p className="text-xs text-slate-600">
                BookSlot Arena &bull; Jl. Olahraga Raya No. 10, Jakarta Selatan
              </p>
              <p className="text-xs text-slate-500 pt-2 border-t border-slate-200">
                Pembatalan &amp; reschedule mandiri tersedia maksimal 3 jam sebelum jam mulai. Harap datang 10 menit sebelum jadwal untuk check-in.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Date Strip 14 Hari */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {days.map((d) => {
          const active = d.dateStr === selectedDate;
          return (
            <button
              key={d.dateStr}
              onClick={() => setSelectedDate(d.dateStr)}
              className={`min-w-[84px] min-h-[56px] px-3 py-2 rounded-xl border text-center shrink-0 transition-colors ${
                active
                  ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400'
              }`}
            >
              <div className="text-xs opacity-90">{d.dayName}</div>
              <div className="text-sm">{d.label}</div>
            </button>
          );
        })}
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        {(['AVAILABLE', 'LOCKED', 'BOOKED', 'BLOCKED', 'PAST'] as SlotStatus[]).map((st) => (
          <div key={st} className="flex items-center gap-1.5">
            <span className={`w-3.5 h-3.5 rounded border ${STATUS_STYLES[st].bg}`} />
            <span>{STATUS_STYLES[st].label}</span>
          </div>
        ))}
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Slot Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : isClosed || slots.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
          <CalendarOff className="w-10 h-10 mx-auto mb-2 text-slate-400" />
          <p className="font-medium">Tidak ada jadwal operasional pada tanggal ini.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {slots.map((slot) => {
            const isAvailable = slot.slot_status === 'AVAILABLE';
            const isSelected = selectedSlot?.start_time === slot.start_time;
            const style = STATUS_STYLES[slot.slot_status];

            return (
              <button
                key={slot.start_time}
                disabled={!isAvailable}
                onClick={() => setSelectedSlot(slot)}
                className={`min-h-[88px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-emerald-600 border-emerald-700 text-white ring-2 ring-emerald-300'
                    : style.bg
                } ${!isAvailable ? 'cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">{slot.local_label}</span>
                </div>
                <div>
                  <div className="text-sm font-bold">{formatRupiah(slot.price_idr)}</div>
                  <div className="flex items-center justify-between mt-1 text-[11px]">
                    <span className="opacity-90">{slot.applied_pricing_tier}</span>
                    <span className="font-semibold">{style.label}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Sticky Action Bar */}
      {selectedSlot && (
        <div className="sticky bottom-4 bg-white border border-emerald-200 shadow-lg rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">Slot dipilih ({selectedSlot.applied_pricing_tier})</div>
            <div className="font-bold text-slate-900">
              {selectedSlot.local_label} &bull; {formatRupiah(selectedSlot.price_idr)}
            </div>
          </div>
          <button
            onClick={handleLockAndPay}
            disabled={locking}
            className="w-full sm:w-auto min-h-[44px] px-6 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            <span>{locking ? 'Mengunci Slot...' : 'Kunci Slot & Lanjut Bayar'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
