import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { Resource } from '../types';
import { formatRupiah } from '../utils/format';

export const AdminResourcesPage: React.FC = () => {
  const [resources, setResources] = useState<Resource[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(60);
  const [buffer, setBuffer] = useState(15);
  const [basePrice, setBasePrice] = useState(150000);

  const loadResources = () => {
    apiFetch<{ resources: Resource[] }>('/admin/resources').then((res) => setResources(res.resources));
  };

  useEffect(() => {
    loadResources();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/resources', {
      method: 'POST',
      body: JSON.stringify({
        name,
        description,
        vertical: 'FUTSAL',
        slot_duration_minutes: Number(duration),
        buffer_minutes: Number(buffer),
        base_price_idr: Number(basePrice),
        is_active: true,
      }),
    });
    setShowForm(false);
    setName('');
    setDescription('');
    loadResources();
  };

  const toggleActive = async (r: Resource) => {
    await apiFetch(`/admin/resources/${r.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...r, is_active: !r.is_active }),
    });
    loadResources();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin" className="p-2 hover:bg-slate-200 rounded-lg">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Resource</h1>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="min-h-[44px] px-4 bg-emerald-600 text-white rounded-xl text-sm font-medium inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Resource</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Resource</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Harga Dasar (IDR)</label>
              <input
                type="number"
                required
                min={0}
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Durasi Slot (Menit)</label>
              <input
                type="number"
                required
                min={15}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Buffer Time (Menit)</label>
              <input
                type="number"
                required
                min={0}
                value={buffer}
                onChange={(e) => setBuffer(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Deskripsi</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full min-h-[44px] px-3 border rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">
              Batal
            </button>
            <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium">
              Simpan
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {resources.map((r) => (
          <div key={r.id} className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-slate-900">{r.name}</h2>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    r.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {r.is_active ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">{r.description}</p>
              <div className="text-sm font-semibold text-slate-800 mt-2">
                {formatRupiah(r.base_price_idr)} &bull; {r.slot_duration_minutes} mnt (+{r.buffer_minutes} mnt buffer)
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => toggleActive(r)}
                className="min-h-[40px] px-3 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {r.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
