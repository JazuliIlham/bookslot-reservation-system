import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle, CreditCard } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { Booking, Resource } from '../types';
import { formatRupiah, formatWibDate, formatWibTime } from '../utils/format';

export const CheckoutPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const state = location.state as { booking?: Booking; resource?: Resource } | null;
  const [booking, setBooking] = useState<Booking | null>(state?.booking || null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (!booking?.expires_at) return;
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((new Date(booking.expires_at!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [booking?.expires_at]);

  if (!booking) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4">
        <p className="text-slate-600">Data checkout tidak ditemukan atau sesi telah berakhir.</p>
        <Link to="/" className="inline-block px-4 py-2 bg-emerald-600 text-white rounded-lg">
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  const isExpired = secondsLeft === 0 && !confirmed && booking.status === 'LOCKED';
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleConfirmPayment = async () => {
    if (!bookingId) return;
    setPaying(true);
    setError(null);
    try {
      const res = await apiFetch<{ booking: Booking }>(`/bookings/${bookingId}/confirm`, {
        method: 'POST',
      });
      setBooking(res.booking);
      setConfirmed(true);
      sessionStorage.removeItem(`lockedBooking_${booking.resource_id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pembayaran');
    } finally {
      setPaying(false);
    }
  };

  if (confirmed || booking.status === 'CONFIRMED') {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl border border-emerald-200 p-6 sm:p-8 text-center space-y-4 shadow-sm">
        <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
        <h1 className="text-2xl font-bold text-slate-900">Pembayaran Berhasil!</h1>
        <p className="text-sm text-slate-600">
          Slot Anda telah terkonfirmasi. Tunjukkan kode booking berikut saat check-in di lokasi.
        </p>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-xs text-emerald-700 uppercase font-semibold">Kode Booking</div>
          <div className="text-2xl font-mono font-bold text-emerald-900 mt-1">{booking.booking_code}</div>
        </div>
        <div className="text-sm text-slate-700 space-y-1">
          <div>{formatWibDate(booking.start_time)}</div>
          <div className="font-semibold">
            {formatWibTime(booking.start_time)} - {formatWibTime(booking.end_time)}
          </div>
          <div className="font-bold text-slate-900 pt-1">{formatRupiah(booking.total_price_idr)}</div>
        </div>
        <div className="pt-3 flex gap-3 justify-center">
          <button
            onClick={() => navigate('/my-bookings')}
            className="min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-xl"
          >
            Lihat Jadwal Saya
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {/* Countdown Banner */}
      <div
        className={`rounded-xl p-4 border flex items-center justify-between ${
          isExpired
            ? 'bg-red-50 border-red-200 text-red-800'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        <div className="flex items-center gap-2 text-sm font-medium">
          {isExpired ? <XCircle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          <span>
            {isExpired ? 'Waktu kunci slot habis, silakan pilih ulang.' : 'Selesaikan pembayaran dalam'}
          </span>
        </div>
        {!isExpired && <span className="text-xl font-mono font-bold">{mins}:{secs}</span>}
      </div>

      {/* Ringkasan */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Ringkasan Pesanan</h1>

        <div className="space-y-2 text-sm border-t border-b border-slate-100 py-4">
          <div className="flex justify-between">
            <span className="text-slate-500">Kode Sementara</span>
            <span className="font-mono font-semibold">{booking.booking_code}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Resource</span>
            <span className="font-medium">{state?.resource?.name || 'Lapangan'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Tanggal</span>
            <span className="font-medium">{formatWibDate(booking.start_time)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Jam</span>
            <span className="font-medium">
              {formatWibTime(booking.start_time)} - {formatWibTime(booking.end_time)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Tarif</span>
            <span className="font-medium">{booking.applied_pricing_tier}</span>
          </div>
        </div>

        <div className="flex justify-between items-center text-lg font-bold">
          <span>Total Pembayaran</span>
          <span className="text-emerald-700">{formatRupiah(booking.total_price_idr)}</span>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">
            {error}
          </div>
        )}

        {isExpired ? (
          <button
            onClick={() => navigate(`/resources/${booking.resource_id}`)}
            className="w-full min-h-[44px] bg-slate-800 hover:bg-slate-900 text-white font-medium rounded-xl"
          >
            Pilih Ulang Jadwal
          </button>
        ) : (
          <button
            onClick={handleConfirmPayment}
            disabled={paying}
            className="w-full min-h-[44px] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center justify-center gap-2"
          >
            <CreditCard className="w-4 h-4" />
            <span>{paying ? 'Memproses Pembayaran...' : 'Bayar Sekarang (Simulasi QRIS)'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
