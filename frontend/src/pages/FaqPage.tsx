import React, { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

const FAQS = [
  {
    q: 'Bagaimana cara memesan lapangan di BookSlot?',
    a: 'Pilih lapangan di halaman Sewa Lapangan, tentukan tanggal (maksimal 14 hari ke depan), pilih slot jam yang berstatus Tersedia, lalu klik "Kunci Slot & Lanjut Bayar".',
  },
  {
    q: 'Berapa lama waktu yang saya miliki untuk menyelesaikan pembayaran?',
    a: 'Setelah menekan tombol kunci slot, sistem akan menahan slot Anda selama 10 menit (status LOCKED). Jika melewati batas waktu tersebut, slot otomatis dilepas kembali agar bisa dipesan pengguna lain.',
  },
  {
    q: 'Apakah saya bisa membatalkan atau mengubah jadwal (reschedule)?',
    a: 'Ya, Anda dapat membatalkan atau mengubah jadwal secara mandiri melalui menu Jadwal Saya maksimal 3 jam sebelum jam mulai. Perubahan jadwal (reschedule) dapat dilakukan maksimal 1 kali per pesanan.',
  },
  {
    q: 'Bagaimana jika saya membatalkan pesanan yang sudah dibayar?',
    a: 'Slot akan langsung dilepas saat pembatalan berhasil. Untuk MVP saat ini, pengembalian dana (refund) diproses secara manual oleh admin.',
  },
  {
    q: 'Zona waktu apa yang digunakan pada jadwal?',
    a: 'Seluruh jadwal operasional, slot waktu, dan batas waktu pembatalan menggunakan Waktu Indonesia Barat (WIB / Asia/Jakarta, UTC+07:00).',
  },
  {
    q: 'Apakah mungkin terjadi double-booking jika dua orang memesan bersamaan?',
    a: 'Tidak. BookSlot menggunakan PostgreSQL Exclusion Constraint sehingga jika dua orang menekan tombol kunci pada slot yang sama secara bersamaan, hanya satu yang berhasil dan yang lain akan mendapat notifikasi bahwa slot sudah diambil.',
  },
];

export const FaqPage: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-2">
        <HelpCircle className="w-10 h-10 text-emerald-600 mx-auto" />
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Pertanyaan Umum (FAQ)</h1>
        <p className="text-sm text-slate-600">
          Informasi lengkap seputar cara pemesanan, pembayaran, pembatalan, dan aturan jadwal di BookSlot.
        </p>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={idx} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <button
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full min-h-[56px] px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-slate-900 hover:bg-slate-50"
              >
                <span className="text-sm sm:text-base">{item.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-sm text-slate-600 border-t border-slate-100 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
