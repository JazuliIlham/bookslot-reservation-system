import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../utils/api';
import { Resource, Slot } from '../types';
import { formatRupiah, getTodayWibDateStr } from '../utils/format';

export const AdminManualBookingPage: React.FC = () => {
  const navigate = useNavigate();
  const [resources, setResources] = useState<Resource[]>([]);
  const [resourceId, setResourceId] = useState('');
  const [dateStr, setDateStr] = useState(getTodayWibDateStr());
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'TUNAI' | 'TRANSFER_MANUAL'>('TUNAI');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ resources: Resource[] }>('/resources').then((res) => {
      setResources(res.resources);
      if (res.resources.length > 0) setResourceId(res.resources[0].id);
    });
  }, []);

  useEffect(() => {
    if (!resourceId || !dateStr) return;
    setSelectedSlot(null);
    apiFetch<{ slots: Slot[] }>(
      `/resources/${resourceId}/availability?date=${dateStr}&timezone=Asia/Jakarta`
    )
      .then((res) => setSlots(res.slots.filter((s) => s.slot_status === 'AVAILABLE')))
      .catch(() => setSlots([]));
  }, [resourceId, dateStr]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setError('Pilih slot waktu terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/admin/bookings/manual', {
        method: 'POST',
        body: JSON.stringify({
          resource_id: resourceId,
          start_time: selectedSlot.start_time,
          end_time: selectedSlot.end_time,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_notes: notes || undefined,
          payment_method: paymentMethod,
        }),
      });
      navigate('/admin');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan booking manual');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <h1 className="text-xl font-bold text-slate-900">Input Booking Manual (Walk-in / WhatsApp)</h1>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-lg">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Resource</label>
            <select
              value={resourceId}
              onChange={(e) => setResourceId(e.target.value)}
              className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
            >
              {resources.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tanggal</label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Pilih Slot Tersedia</label>
          <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
            {slots.map((s) => (
              <button
                type="button"
                key={s.start_time}
                onClick={() => setSelectedSlot(s)}
                className={`p-2 rounded-lg border text-left text-xs ${
                  selectedSlot?.start_time === s.start_time
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="font-bold">{s.local_label}</div>
                <div>{formatRupiah(s.price_idr)}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nama Pelanggan</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nomor Telepon</label>
            <input
              type="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Metode Pembayaran</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as 'TUNAI' | 'TRANSFER_MANUAL')}
            className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
          >
            <option value="TUNAI">Tunai</option>
            <option value="TRANSFER_MANUAL">Transfer Manual</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Catatan (Opsional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
          />
        </div>

        <div className="flex gap-2 justify-end pt-2">
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="min-h-[44px] px-4 border rounded-lg text-sm"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-sm"
          >
            {submitting ? 'Menyimpan...' : 'Simpan & Konfirmasi'}
          </button>
        </div>
      </form>
    </div>
  );
};
