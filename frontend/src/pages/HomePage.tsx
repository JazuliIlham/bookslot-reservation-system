import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  MapPin,
  ArrowRight,
  Search,
  Star,
  ShieldCheck,
  Zap,
  CalendarCheck,
  Wifi,
  Car,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import { Resource } from '../types';
import { formatRupiah } from '../utils/format';

const VENUE_META: Record<string, { tag: string; rating: string; reviews: number; image: string; facilities: string[] }> = {
  'Lapangan A (Rumput Sintetis)': {
    tag: 'Indoor • FIFA Standard',
    rating: '4.9',
    reviews: 128,
    image: '/venue-sintetis-user.jpeg',
    facilities: ['Lampu LED', 'Ruang Ganti', 'Parkir Luas'],
  },
  'Lapangan B (Vinyl Pro)': {
    tag: 'Indoor • Interlock Vinyl',
    rating: '4.8',
    reviews: 94,
    image: '/venue-vinyl.jpg',
    facilities: ['Anti-Slip', 'Kantin', 'Wi-Fi'],
  },
  'Mini Soccer Outdoor': {
    tag: 'Outdoor • 7v7 Premium',
    rating: '4.9',
    reviews: 76,
    image: '/venue-minisoccer-user.webp',
    facilities: ['Lampu Sorot', 'Tribun', 'Parkir Luas'],
  },
  'Lapangan C (Rumput Hybrid)': {
    tag: 'Indoor • Hybrid Turf',
    rating: '4.8',
    reviews: 64,
    image: '/venue-hybrid.webp',
    facilities: ['Empuk & Aman', 'Ruang Ganti', 'Kantin'],
  },
  'Lapangan D (Indoor AC VIP)': {
    tag: 'Indoor • AC & VIP Lounge',
    rating: '5.0',
    reviews: 52,
    image: '/venue-vip.jpg',
    facilities: ['Full AC', 'Papan Skor Digital', 'Wi-Fi'],
  },
  'Mini Soccer Rooftop': {
    tag: 'Outdoor • Rooftop View',
    rating: '4.9',
    reviews: 41,
    image: '/venue-rooftop.jpg',
    facilities: ['City View', 'Lampu Sorot', 'Parkir Luas'],
  },
};

export const HomePage: React.FC = () => {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'INDOOR' | 'OUTDOOR'>('ALL');

  useEffect(() => {
    apiFetch<{ resources: Resource[] }>('/resources')
      .then((res) => setResources(res.resources))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      const matchSearch =
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        (r.description || '').toLowerCase().includes(search.toLowerCase());
      if (!matchSearch) return false;
      if (filterType === 'INDOOR') return !r.name.toLowerCase().includes('outdoor');
      if (filterType === 'OUTDOOR') return r.name.toLowerCase().includes('outdoor');
      return true;
    });
  }, [resources, search, filterType]);

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="relative overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600 rounded-3xl p-6 sm:p-10 text-white shadow-lg">
        <div className="relative z-10 max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider bg-white/15 backdrop-blur px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            Booking Lapangan Real-Time (WIB)
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">
            Main Futsal &amp; Mini Soccer Tanpa Ribet Chat Admin
          </h1>
          <p className="text-emerald-50 text-sm sm:text-base">
            Cek jadwal kosong secara langsung, kunci slot otomatis 10 menit saat pembayaran, dan kelola reschedule mandiri kapan saja.
          </p>

          {/* Search & Filter */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari lapangan (misal: Sintetis, Vinyl, Mini Soccer)..."
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl text-slate-900 text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
              />
            </div>
            <div className="flex gap-1.5 bg-white/15 p-1 rounded-xl backdrop-blur">
              {(['ALL', 'INDOOR', 'OUTDOOR'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    filterType === t ? 'bg-white text-emerald-800 shadow-sm' : 'text-white hover:bg-white/10'
                  }`}
                >
                  {t === 'ALL' ? 'Semua' : t === 'INDOOR' ? 'Indoor' : 'Outdoor'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Resource Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Pilih Lapangan Tersedia</h2>
          <span className="text-xs text-slate-500">{filtered.length} lapangan ditemukan</span>
        </div>

        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 animate-pulse h-80" />
            ))}
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm">
            Gagal memuat daftar lapangan: {error}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-500 text-sm">
            Tidak ada lapangan yang cocok dengan pencarian Anda.
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {filtered.map((r) => {
              const meta = VENUE_META[r.name] || {
                tag: `${r.vertical} • Standar`,
                rating: '4.8',
                reviews: 50,
                image: '/venue-sintetis.jpg',
                facilities: ['Parkir', 'Ruang Ganti'],
              };

              return (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-lg transition-all group"
                >
                  <div>
                    {/* Visual Header with Photo */}
                    <div className="relative h-44 bg-slate-900 overflow-hidden">
                      <img
                        src={meta.image}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 ease-out"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent p-4 flex flex-col justify-between text-white">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold bg-black/50 backdrop-blur px-2.5 py-1 rounded-full">
                            {meta.tag}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold bg-white text-slate-900 px-2 py-0.5 rounded-full">
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                            {meta.rating} ({meta.reviews})
                          </span>
                        </div>
                        <div className="text-xs text-white/95 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{r.slot_duration_minutes} menit / sesi (+{r.buffer_minutes} mnt jeda)</span>
                        </div>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-5 space-y-3">
                      <h3 className="text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                        {r.name}
                      </h3>
                      <p className="text-sm text-slate-600 line-clamp-2">
                        {r.description || 'Fasilitas lapangan standar pertandingan.'}
                      </p>

                      {/* Facilities */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {meta.facilities.map((f) => (
                          <span
                            key={f}
                            className="text-[11px] font-medium bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md inline-flex items-center gap-1"
                          >
                            {f === 'Wi-Fi' && <Wifi className="w-3 h-3 text-emerald-600" />}
                            {f === 'Parkir Luas' && <Car className="w-3 h-3 text-emerald-600" />}
                            {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-slate-500">Mulai dari</div>
                      <div className="text-lg font-extrabold text-emerald-700">{formatRupiah(r.base_price_idr)}</div>
                    </div>
                    <Link
                      to={`/resources/${r.id}`}
                      className="min-h-[44px] px-4 inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition-colors"
                    >
                      <span>Lihat Jadwal</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SOP Alur Booking */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="text-center space-y-1">
          <h2 className="text-lg font-bold text-slate-900">Standard Operasional Prosedur (Alur Booking)</h2>
          <p className="text-xs text-slate-500">Ikuti 5 langkah mudah berikut untuk memesan lapangan di BookSlot</p>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-100">
          <img
            src="/sop-booking.jpg"
            alt="Alur Booking Lapangan BookSlot"
            className="w-full h-auto object-contain mx-auto hover:scale-[1.03] transition-transform duration-300 ease-out"
          />
        </div>
      </div>

      {/* Cara Pesan & Keunggulan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex gap-3.5 items-start hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Kunci Slot 10 Menit</h3>
            <p className="text-xs text-slate-600 mt-1">
              Slot yang Anda pilih langsung dikunci sementara agar tidak diambil orang lain saat Anda membayar.
            </p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex gap-3.5 items-start hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Anti Double-Booking</h3>
            <p className="text-xs text-slate-600 mt-1">
              Dijamin oleh database PostgreSQL Exclusion Constraint sehingga jadwal tidak pernah bentrok.
            </p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex gap-3.5 items-start hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Ubah Jadwal Mandiri</h3>
            <p className="text-xs text-slate-600 mt-1">
              Batal atau reschedule mandiri hingga 3 jam sebelum jam mulai melalui menu Jadwal Saya.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3 text-xs text-slate-600">
        <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Seluruh jadwal ditampilkan dalam zona waktu <strong>WIB (Asia/Jakarta, UTC+07:00)</strong>.
        </span>
      </div>
    </div>
  );
};
