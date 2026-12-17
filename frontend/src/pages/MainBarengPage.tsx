import React, { useState } from 'react';
import { Users, MapPin, Calendar, Clock, CheckCircle2 } from 'lucide-react';
import { formatRupiah } from '../utils/format';

interface MabarRoom {
  id: string;
  title: string;
  venue: string;
  date: string;
  time: string;
  joined: number;
  maxPlayers: number;
  pricePerPerson: number;
  level: 'Santai' | 'Menengah' | 'Kompetitif';
}

const SAMPLE_ROOMS: MabarRoom[] = [
  {
    id: 'm1',
    title: 'Mabar Futsal Jumat Malam',
    venue: 'Lapangan A (Rumput Sintetis)',
    date: 'Jumat, 18 Des 2026',
    time: '19:00 - 20:00 WIB',
    joined: 11,
    maxPlayers: 14,
    pricePerPerson: 25000,
    level: 'Santai',
  },
  {
    id: 'm2',
    title: 'Fun Sparring Vinyl Pro',
    venue: 'Lapangan B (Vinyl Pro)',
    date: 'Sabtu, 19 Des 2026',
    time: '20:00 - 21:00 WIB',
    joined: 8,
    maxPlayers: 12,
    pricePerPerson: 22000,
    level: 'Menengah',
  },
  {
    id: 'm3',
    title: 'Mini Soccer 7v7 Weekend',
    venue: 'Mini Soccer Outdoor',
    date: 'Minggu, 20 Des 2026',
    time: '16:00 - 17:00 WIB',
    joined: 12,
    maxPlayers: 14,
    pricePerPerson: 40000,
    level: 'Kompetitif',
  },
];

export const MainBarengPage: React.FC = () => {
  const [joinedIds, setJoinedIds] = useState<string[]>([]);

  const toggleJoin = (id: string) => {
    setJoinedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-rose-700 via-red-600 to-amber-600 rounded-3xl p-6 sm:p-10 text-white shadow-lg">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-white/20 px-3 py-1 rounded-full">
            Komunitas BookSlot
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold">Cari Kawan Mabar Jadi Mudah &amp; Aman</h1>
          <p className="text-rose-50 text-sm sm:text-base">
            Gabung sesi main bareng yang sudah memiliki jadwal lapangan terkonfirmasi, patungan transparan, dan langsung main!
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SAMPLE_ROOMS.map((room) => {
          const isJoined = joinedIds.includes(room.id);
          const count = room.joined + (isJoined ? 1 : 0);
          return (
            <div key={room.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700">
                    {room.level}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    {count}/{room.maxPlayers} Pemain
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{room.title}</h2>
                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{room.venue}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{room.date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{room.time}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-500">Patungan / orang</div>
                  <div className="text-base font-extrabold text-slate-900">{formatRupiah(room.pricePerPerson)}</div>
                </div>
                <button
                  onClick={() => toggleJoin(room.id)}
                  className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isJoined
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-600 hover:bg-rose-700 text-white'
                  }`}
                >
                  {isJoined && <CheckCircle2 className="w-4 h-4" />}
                  <span>{isJoined ? 'Terdaftar' : 'Gabung Mabar'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
