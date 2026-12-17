import React, { useState } from 'react';
import { ShieldCheck, BarChart3, Clock, CheckCircle2 } from 'lucide-react';

export const PartnerPage: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-6 sm:p-10 text-white shadow-lg">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-full">
            BookSlot untuk Pengelola Lapangan
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold">Kelola Jadwal Lapangan Tanpa Double-Booking</h1>
          <p className="text-slate-300 text-sm sm:text-base">
            Tinggalkan pencatatan manual di WhatsApp dan buku. Pantau okupansi harian, atur tarif dinamis, dan terima booking 24/7.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <ShieldCheck className="w-6 h-6 text-emerald-600" />
          <h3 className="font-bold text-slate-900">Zero Double-Booking</h3>
          <p className="text-xs text-slate-600">Sistem penguncian slot otomatis di level database PostgreSQL.</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <Clock className="w-6 h-6 text-emerald-600" />
          <h3 className="font-bold text-slate-900">Tarif Dinamis &amp; Blackout</h3>
          <p className="text-xs text-slate-600">Atur harga malam/akhir pekan serta blokir jadwal perawatan dengan mudah.</p>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 hover:scale-[1.03] hover:shadow-md transition-all duration-300 ease-out">
          <BarChart3 className="w-6 h-6 text-emerald-600" />
          <h3 className="font-bold text-slate-900">Dashboard Operasional</h3>
          <p className="text-xs text-slate-600">Check-in pelanggan dalam 2 klik dan rekap estimasi pendapatan harian.</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl">
        <h2 className="text-lg font-bold text-slate-900 mb-3">Tertarik Bergabung?</h2>
        {submitted ? (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl text-sm flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Terima kasih! Tim kami akan menghubungi Anda melalui WhatsApp.</span>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
            className="space-y-3"
          >
            <input
              required
              placeholder="Nama Venue / Lapangan"
              className="w-full min-h-[44px] px-3 border border-slate-300 rounded-lg text-sm"
            />
            <input
              required
              placeholder="Nomor WhatsApp Pengelola"
              className="w-full min-h-[44px] px-3 border border-slate-300 rounded-lg text-sm"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm"
            >
              Ajukan Kemitraan
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
