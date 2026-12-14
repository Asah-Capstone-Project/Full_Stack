import { useCallback, useEffect, useState } from 'react';
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  Database,
  History,
  LayoutDashboard,
  LogOut,
  Sparkles,
  TrendingUp,
  User,
} from 'lucide-react';
import logoBananettes from '../../assets/logo-bananettes.svg';
import { useAuth } from '../../context/AuthContext';
import axiosClient from '../../services/axiosClient';
import { PREDICTION_UPDATED_EVENT } from '../../utils/predictionEvents';
import LogoutConfirmModal from './LogoutConfirmModal';

const ENABLE_AI_ASSISTANT =
  import.meta.env.VITE_ENABLE_AI_ASSISTANT !== 'false';

const BASE_NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    desktopLabel: 'Dashboard',
    mobileLabel: 'Dashboard',
    icon: LayoutDashboard,
    end: true,
  },
  {
    to: '/data-penjualan',
    label: 'Data Penjualan',
    desktopLabel: 'Data Penjualan',
    mobileLabel: 'Data',
    icon: Database,
  },
  {
    to: '/prediksi',
    label: 'Prediksi',
    desktopLabel: 'Prediksi Produksi',
    mobileLabel: 'Prediksi',
    icon: TrendingUp,
  },
  {
    to: '/riwayat',
    label: 'Riwayat',
    desktopLabel: 'Riwayat Prediksi',
    mobileLabel: 'Riwayat',
    icon: History,
  },
];

const NAV_ITEMS = ENABLE_AI_ASSISTANT
  ? [
      ...BASE_NAV_ITEMS,
      {
        to: '/asisten-ai',
        label: 'Asisten AI',
        desktopLabel: 'Asisten AI',
        mobileLabel: 'AI',
        icon: Sparkles,
      },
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
  const location = useLocation();
  const [lastUpdate, setLastUpdate] = useState(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const displayName = user?.full_name || 'Pemilik Bananettes';

  useEffect(() => {
    let isCancelled = false;
    let activeController = null;

    async function fetchLastUpdate() {
      if (activeController) {
        activeController.abort();
      }
      const controller = new AbortController();
      activeController = controller;

      try {
        const response = await axiosClient.get('/dashboard/last-update', {
          signal: controller.signal,
        });
        if (!isCancelled && !controller.signal.aborted) {
          const nextData = response?.data?.data;
          if (nextData !== undefined) {
            setLastUpdate((prev) => nextData ?? prev);
          }
        }
      } catch {
        // Senyap bila dibatalkan, backend belum aktif, atau gagal memuat metadata footer
      }
    }

    const handlePredictionUpdated = () => {
      fetchLastUpdate();
    };

    fetchLastUpdate();
    window.addEventListener(PREDICTION_UPDATED_EVENT, handlePredictionUpdated);

    return () => {
      isCancelled = true;
      if (activeController) {
        activeController.abort();
      }
      window.removeEventListener(
        PREDICTION_UPDATED_EVENT,
        handlePredictionUpdated,
      );
    };
  }, [location.pathname]);

  const handleOpenLogoutModal = () => {
    setIsLogoutModalOpen(true);
  };

  const handleCancelLogout = useCallback(() => {
    if (!isLoggingOut) {
      setIsLogoutModalOpen(false);
    }
  }, [isLoggingOut]);

  const handleConfirmLogout = useCallback(async () => {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);
    try {
      await Promise.resolve(logout());
      setIsLogoutModalOpen(false);
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  }, [isLoggingOut, logout, navigate]);

  const formattedSaleDate = formatSaleDateWita(lastUpdate?.last_sale_date);
  const formattedPredictionTime = formatDateTimeWita(
    lastUpdate?.last_prediction?.completed_at,
  );
  const hasOperationalUpdate = Boolean(
    formattedSaleDate || formattedPredictionTime,
  );

  return (
    <div className="min-h-screen flex flex-col bg-neutral-bg text-text-primary overflow-x-hidden">
      {/* Desktop TopNavbar (1:1 Mockup Figma) */}
      <header className="sticky top-0 z-40 hidden md:block bg-neutral-bg/95 backdrop-blur-md border-b border-neutral-border/60">
        <div className="editorial-container flex items-center justify-between gap-3 h-[76px]">
          {/* Logo Bananettes */}
          <Link
            to="/"
            aria-label="Beranda Bananettes SPK"
            className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-lg"
          >
            <img
              src={logoBananettes}
              alt="Logo Bananettes"
              className="h-5 lg:h-[26px] w-auto shrink-0 object-contain"
            />
          </Link>

          {/* Pill Navigasi Utama di Tengah */}
          <nav
            aria-label="Navigasi utama"
            className="inline-flex items-center gap-0.5 lg:gap-1 rounded-full bg-neutral-border/50 p-1 lg:p-1.5 min-w-0"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `inline-flex items-center justify-center rounded-full px-3 lg:px-4 xl:px-5 py-2 text-[12.5px] lg:text-[13.5px] leading-5 whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-xs'
                      : 'text-brand-secondary/85 font-medium hover:text-brand-secondary hover:bg-neutral-surface/70'
                  }`
                }
              >
                <span className="lg:hidden">{item.label}</span>
                <span className="hidden lg:inline">{item.desktopLabel}</span>
              </NavLink>
            ))}
          </nav>

          {/* Akun Pengguna Pill + Ikon Keluar */}
          <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
            <div
              className="inline-flex items-center gap-2.5 rounded-full bg-neutral-surface border border-neutral-border/75 pl-3.5 pr-1.5 py-1 shadow-2xs"
              title={displayName}
            >
              <span className="text-[12.5px] lg:text-[13px] leading-5 font-semibold text-brand-secondary truncate max-w-[96px] lg:max-w-[150px]">
                {displayName}
              </span>
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-secondary text-neutral-surface"
                aria-hidden="true"
              >
                <User className="h-4 w-4" />
              </span>
            </div>

            <button
              type="button"
              onClick={handleOpenLogoutModal}
              aria-label="Keluar"
              title="Keluar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-accent hover:bg-brand-accent/10 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/40"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile TopBar (1:1 Mockup Figma, bersih pada lebar 390px) */}
      <header className="sticky top-0 z-40 md:hidden bg-neutral-bg/95 backdrop-blur-md border-b border-neutral-border/60">
        <div className="editorial-container flex items-center justify-between gap-2 h-16">
          <Link
            to="/"
            aria-label="Beranda Bananettes SPK"
            className="flex items-center shrink-0"
          >
            <img
              src={logoBananettes}
              alt="Logo Bananettes"
              className="h-5 w-auto max-w-[120px] shrink-0 object-contain"
            />
          </Link>

          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="inline-flex items-center gap-2 rounded-full bg-neutral-surface border border-neutral-border/75 pl-3 pr-1 py-1 shadow-2xs min-w-0"
              title={displayName}
            >
              <span className="text-[12px] leading-4 font-semibold text-brand-secondary truncate max-w-[96px]">
                {displayName}
              </span>
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-secondary text-neutral-surface"
                aria-hidden="true"
              >
                <User className="h-3.5 w-3.5" />
              </span>
            </div>

            <button
              type="button"
              onClick={handleOpenLogoutModal}
              aria-label="Keluar"
              title="Keluar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-brand-accent hover:bg-brand-accent/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="flex-1 w-full">
        <div className="editorial-container py-5 pb-24 md:py-7 md:pb-10">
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
                <span
                  className="hidden sm:inline text-neutral-border"
                  aria-hidden="true"
                >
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

      {/* Mobile BottomNav (1:1 Mockup Figma) */}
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
                aria-label={item.label}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 px-1 min-w-0 transition-colors ${
                    isActive
                      ? 'text-brand-secondary font-bold'
                      : 'text-text-muted font-medium hover:text-brand-secondary'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 inset-x-4 h-[2.5px] rounded-b-full transition-colors ${
                        isActive ? 'bg-brand-secondary' : 'bg-transparent'
                      }`}
                    />
                    <Icon
                      className="h-[19px] w-[19px] shrink-0"
                      strokeWidth={isActive ? 2.25 : 1.75}
                      aria-hidden="true"
                    />
                    <span className="text-[10.5px] leading-tight truncate max-w-full">
                      {item.mobileLabel}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Modal Konfirmasi Keluar (tetap ter-render agar transisi enter/exit mulus) */}
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        isLoggingOut={isLoggingOut}
        onCancel={handleCancelLogout}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
