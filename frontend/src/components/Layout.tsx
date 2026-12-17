import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-xl text-emerald-700">
            <Calendar className="w-6 h-6" />
            <span>BookSlot</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4 text-sm font-medium">
            <Link to="/" className="text-slate-600 hover:text-emerald-700 px-2 py-2">
              Sewa Lapangan
            </Link>
            <Link to="/main-bareng" className="hidden md:inline-block text-slate-600 hover:text-emerald-700 px-2 py-2">
              Main Bareng
            </Link>
            <Link to="/partner-with-us" className="hidden md:inline-block text-slate-600 hover:text-emerald-700 px-2 py-2">
              Partner With Us
            </Link>
            <Link to="/faq" className="hidden md:inline-block text-slate-600 hover:text-emerald-700 px-2 py-2">
              FAQ
            </Link>

            {user?.role === 'CUSTOMER' && (
              <Link to="/my-bookings" className="text-slate-600 hover:text-emerald-700 px-2 py-2">
                Jadwal Saya
              </Link>
            )}

            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="flex items-center gap-1 text-amber-700 bg-amber-50 hover:bg-amber-100 px-3 py-2 rounded-lg"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Admin Panel</span>
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1 text-slate-700 bg-slate-100 px-3 py-1.5 rounded-full">
                  <UserIcon className="w-3.5 h-3.5" />
                  {user.full_name}
                </span>
                <button
                  onClick={handleLogout}
                  className="min-h-[44px] px-3 flex items-center gap-1 text-red-600 hover:bg-red-50 rounded-lg"
                  title="Keluar"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="min-h-[44px] px-4 flex items-center text-slate-700 hover:bg-slate-100 rounded-lg"
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  className="min-h-[44px] px-4 flex items-center bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg"
                >
                  Daftar
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">{children}</main>

      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-6xl mx-auto px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
          <div className="col-span-2 md:col-span-1 space-y-2">
            <div className="flex items-center gap-2 font-bold text-lg text-emerald-700">
              <Calendar className="w-5 h-5" />
              <span>BookSlot</span>
            </div>
            <p className="text-xs text-slate-500">
              Platform reservasi lapangan berbasis waktu dengan proteksi anti double-booking.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-slate-900">Ekosistem</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><Link to="/" className="hover:text-emerald-700">Sewa Lapangan</Link></li>
              <li><Link to="/main-bareng" className="hover:text-emerald-700">Main Bareng</Link></li>
              <li><Link to="/partner-with-us" className="hover:text-emerald-700">Partner With Us</Link></li>
              <li><Link to="/faq" className="hover:text-emerald-700">FAQ</Link></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-slate-900">Operasional</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>Zona Waktu: WIB (UTC+07:00)</li>
              <li>Lock Sementara: 10 Menit</li>
              <li>Cut-off Batal/Reschedule: 3 Jam</li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-slate-900">Akses Cepat</div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              <li><Link to="/my-bookings" className="hover:text-emerald-700">Jadwal Saya</Link></li>
              <li><Link to="/admin/login" className="hover:text-emerald-700">Portal Admin</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
          &copy; 2026 BookSlot MVP. Seluruh hak cipta dilindungi.
        </div>
      </footer>
    </div>
  );
};
