import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bot,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  TrendingUp,
} from 'lucide-react';
import logoBananettes from '../../assets/logo-bananettes.svg';
import { useAuth } from '../../context/AuthContext';
import axiosClient from '../../services/axiosClient';

const ENABLE_AI_ASSISTANT =
  import.meta.env.VITE_ENABLE_AI_ASSISTANT !== 'false';

const BASE_NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/data-penjualan', label: 'Data Penjualan', icon: Database },
  { to: '/prediksi', label: 'Prediksi', icon: TrendingUp },
  { to: '/riwayat', label: 'Riwayat', icon: History },
];

const NAV_ITEMS = ENABLE_AI_ASSISTANT
  ? [
      ...BASE_NAV_ITEMS,
      { to: '/asisten-ai', label: 'Asisten AI', icon: Bot },
    ]
  : BASE_NAV_ITEMS;

const WITA_TIMEZONE = 'Asia/Makassar';

function formatSaleDateWita(dateString) {
  if (!dateString || typeof dateString !== 'string') {
    return null;
  }

  const parsed = new Date(`${dateString}T00:00:00+08:00`);
  if (Number.isNaN(parsed.getTime())) {
    return dateString;
  }

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: WITA_TIMEZONE,
  }).format(parsed);
}

function formatDateTimeWita(isoString) {
  if (!isoString) {
    return null;
  }

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: WITA_TIMEZONE,
  }).format(parsed);

  return `${formatted} WITA`;
}

export default function MainLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [lastUpdate, setLastUpdate] = useState(null);

  const displayName = user?.full_name || 'Pemilik Bananettes';

  useEffect(() => {
    let isCancelled = false;

    async function fetchLastUpdate() {
      try {
        const response = await axiosClient.get('/dashboard/last-update');
        if (!isCancelled) {
          setLastUpdate(response?.data?.data || null);
        }
      } catch {
        // Senyap bila backend belum aktif atau gagal memuat metadata footer
      }
    }

    fetchLastUpdate();

    return () => {
      isCancelled = true;
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const formattedSaleDate = formatSaleDateWita(lastUpdate?.last_sale_date);
  const formattedPredictionTime = formatDateTimeWita(
    lastUpdate?.last_prediction?.completed_at,
  );
  const hasOperationalUpdate = Boolean(
    formattedSaleDate || formattedPredictionTime,
  );

  return (
    <div className="min-h-screen flex flex-col bg-neutral-bg text-text-primary overflow-x-hidden">
      {/* Desktop TopNavbar */}
      <header className="sticky top-0 z-40 hidden md:block bg-neutral-surface border-b border-neutral-border">
        <div className="editorial-container flex items-center justify-between gap-2 lg:gap-3 h-16">
          <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
            <img
              src={logoBananettes}
              alt="Logo Bananettes"
              className="h-4 lg:h-6 w-auto shrink-0 object-contain"
            />
            <span
              className="hidden lg:block h-5 w-px bg-neutral-border"
              aria-hidden="true"
            />
            <span className="font-display text-[14px] leading-[22px] lg:text-[16px] lg:leading-[24px] font-semibold text-brand-secondary whitespace-nowrap">
              Bananettes SPK
            </span>
          </div>

          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-0.5 lg:gap-1.5 min-w-0"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-2 lg:px-3 py-2 rounded-t-lg border-b-2 text-[12px] lg:text-[14px] leading-5 font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-brand-yellow-soft text-brand-secondary border-brand-primary font-semibold'
                        : 'border-transparent text-text-muted hover:text-brand-secondary hover:bg-neutral-bg'
                    }`
                  }
                >
                  <Icon
                    className="w-4 h-4 hidden xl:block shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 lg:gap-3 shrink-0">
            <span
              className="text-label-caption lg:text-[14px] lg:leading-[20px] font-medium text-text-primary truncate max-w-[80px] lg:max-w-[180px]"
              title={displayName}
            >
              {displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-lg border border-neutral-border text-[12px] lg:text-[14px] font-medium text-brand-accent hover:bg-brand-yellow-soft transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile TopBar */}
      <header className="sticky top-0 z-40 md:hidden bg-neutral-surface border-b border-neutral-border">
        <div className="editorial-container flex items-center justify-between gap-2 h-14">
          <div className="flex items-center gap-1.5 shrink-0">
            <img
              src={logoBananettes}
              alt="Logo Bananettes"
              className="h-4 w-auto max-w-[84px] shrink-0 object-contain"
            />
            <span className="font-display text-[13px] leading-[18px] font-semibold text-brand-secondary whitespace-nowrap">
              Bananettes SPK
            </span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span
              className="text-label-caption text-text-muted truncate max-w-[84px]"
              title={displayName}
            >
              {displayName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-label-caption font-semibold text-brand-accent hover:bg-brand-yellow-soft transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="flex-1 w-full">
        <div className="editorial-container py-6 pb-24 md:py-8 md:pb-10">
          {children ?? <Outlet />}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-border bg-neutral-surface pb-20 md:pb-0">
        <div className="editorial-container py-4 flex flex-col gap-1.5 md:flex-row md:items-center md:justify-between text-label-caption text-text-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {hasOperationalUpdate ? (
              <>
                <span>
                  Data penjualan terakhir:{' '}
                  <strong className="font-semibold text-text-primary">
                    {formattedSaleDate || 'Belum ada data'}
                  </strong>
                </span>
                <span className="hidden sm:inline text-neutral-border" aria-hidden="true">
                  |
                </span>
                <span>
                  Prediksi terakhir:{' '}
                  <strong className="font-semibold text-text-primary">
                    {formattedPredictionTime || 'Belum ada prediksi'}
                  </strong>
                </span>
              </>
            ) : (
              <span>Data operasional mengikuti waktu WITA (Asia/Makassar)</span>
            )}
          </div>
          <span className="shrink-0">© 2026 Bananettes SPK</span>
        </div>
      </footer>

      {/* Mobile BottomNav */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-40 md:hidden bg-neutral-surface border-t border-neutral-border"
      >
        <div
          className={`grid ${
            ENABLE_AI_ASSISTANT ? 'grid-cols-5' : 'grid-cols-4'
          } h-16`}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 px-1 min-w-0 border-t-2 transition-colors ${
                    isActive
                      ? 'bg-brand-yellow-soft text-brand-secondary border-brand-primary font-semibold'
                      : 'border-transparent text-text-muted hover:text-brand-secondary'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-[10px] leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
