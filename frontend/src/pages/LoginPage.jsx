import { Fragment, useEffect, useState } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import logoBananettes from '../assets/logo-bananettes.svg';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import { PRODUCTS } from '../constants/products';
import { useAuth } from '../context/AuthContext';
import { loginUser } from '../services/authService';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_RATE_LIMIT_SECONDS = 60;

function getSafeRedirectPath(queryRedirect, stateFrom) {
  const fromPath =
    typeof stateFrom?.pathname === 'string'
      ? `${stateFrom.pathname}${stateFrom.search || ''}${stateFrom.hash || ''}`
      : null;

  const candidates = [queryRedirect, fromPath];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string') {
      continue;
    }

    const trimmed = candidate.trim();
    if (
      trimmed.startsWith('/') &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/\\') &&
      !trimmed.startsWith('/login')
    ) {
      return trimmed;
    }
  }

  return '/';
}

function getUtf8ByteLength(value) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).length;
  }
  return value.length;
}

function validateLoginForm({ email, password }) {
  const errors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Email wajib diisi.';
  } else if (trimmedEmail.length > 254) {
    errors.email = 'Email maksimal 254 karakter.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Format email tidak valid.';
  }

  if (!password) {
    errors.password = 'Kata sandi wajib diisi.';
  } else if (password.length < 8) {
    errors.password = 'Kata sandi minimal 8 karakter.';
  } else if (password.length > 72 || getUtf8ByteLength(password) > 72) {
    errors.password = 'Kata sandi maksimal 72 karakter.';
  }

  return errors;
}

function formatCountdown(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [dismissedQueryNotice, setDismissedQueryNotice] = useState(false);

  const safeRedirectPath = getSafeRedirectPath(
    searchParams.get('redirect'),
    location.state?.from,
  );
  const reason = searchParams.get('reason');
  const isRateLimited = cooldownSeconds > 0;

  useEffect(() => {
    if (!isRateLimited) {
      return undefined;
    }

    const timerId = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isRateLimited]);

  if (isAuthenticated) {
    return <Navigate to={safeRedirectPath} replace />;
  }

  const activeFormError =
    formError?.code === ERROR_CODES.RATE_LIMITED && cooldownSeconds === 0
      ? null
      : formError;

  const showSessionExpiredNotice =
    !dismissedQueryNotice && !activeFormError && reason === 'expired';
  const showInactiveQueryNotice =
    !dismissedQueryNotice && !activeFormError && reason === 'inactive';

  const handleEmailChange = (event) => {
    setEmail(event.target.value);
    if (fieldErrors.email) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.email;
        return next;
      });
    }
    if (formError && formError.code !== ERROR_CODES.RATE_LIMITED) {
      setFormError(null);
    }
  };

  const handlePasswordChange = (event) => {
    setPassword(event.target.value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.password;
        return next;
      });
    }
    if (formError && formError.code !== ERROR_CODES.RATE_LIMITED) {
      setFormError(null);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isSubmitting || cooldownSeconds > 0) {
      return;
    }

    const validationErrors = validateLoginForm({ email, password });
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setDismissedQueryNotice(true);
    setIsSubmitting(true);

    try {
      const data = await loginUser({ email, password });
      login(data.access_token, data.user);
      navigate(safeRedirectPath, { replace: true });
    } catch (err) {
      const code = err?.code || ERROR_CODES.INTERNAL_ERROR;

      if (code === ERROR_CODES.VALIDATION_FAILED) {
        const nextFieldErrors = {};
        let hasOtherErrors = false;

        if (Array.isArray(err?.details)) {
          for (const detail of err.details) {
            const field = detail?.field;
            const detailMessage =
              detail?.message || ERROR_MESSAGES[ERROR_CODES.VALIDATION_FAILED];

            if (field === 'email' || field === 'password') {
              if (!nextFieldErrors[field]) {
                nextFieldErrors[field] = detailMessage;
              }
            } else {
              hasOtherErrors = true;
            }
          }
        }

        setFieldErrors(nextFieldErrors);

        if (hasOtherErrors || Object.keys(nextFieldErrors).length === 0) {
          setFormError({
            code,
            message:
              err?.message || ERROR_MESSAGES[ERROR_CODES.VALIDATION_FAILED],
            requestId: err?.requestId || null,
          });
        }
      } else if (code === ERROR_CODES.INVALID_CREDENTIALS) {
        setFormError({
          code,
          message: 'Email atau kata sandi salah.',
          requestId: null,
        });
      } else if (code === ERROR_CODES.ACCOUNT_INACTIVE) {
        setFormError({
          code,
          message: 'Akun ini tidak dapat digunakan.',
          requestId: null,
        });
      } else if (code === ERROR_CODES.RATE_LIMITED) {
        const waitSeconds =
          typeof err?.retryAfter === 'number' && err.retryAfter > 0
            ? Math.ceil(err.retryAfter)
            : DEFAULT_RATE_LIMIT_SECONDS;

        setCooldownSeconds(waitSeconds);
        setFormError({
          code,
          message: ERROR_MESSAGES[ERROR_CODES.RATE_LIMITED],
          requestId: null,
        });
      } else if (code === ERROR_CODES.NETWORK_ERROR) {
        setFormError({
          code,
          message:
            err?.message || ERROR_MESSAGES[ERROR_CODES.NETWORK_ERROR],
          requestId: err?.requestId || null,
        });
      } else {
        setFormError({
          code,
          message:
            err?.message ||
            ERROR_MESSAGES[code] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
          requestId: err?.requestId || null,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeErrorMessage =
    activeFormError?.code === ERROR_CODES.RATE_LIMITED
      ? `Terlalu banyak percobaan. Coba lagi dalam ${formatCountdown(cooldownSeconds)}.`
      : activeFormError?.message;

  const isSubmitDisabled = isSubmitting || cooldownSeconds > 0;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-neutral-bg flex flex-col items-center justify-center px-5 py-7 sm:px-6 lg:px-10 lg:py-10">
      {/* Dekorasi Ambient Glow Desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-brand-primary/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed -bottom-32 -right-24 h-[460px] w-[460px] rounded-full bg-brand-primary/20 blur-3xl"
      />

      {/* Kontainer Utama: Mobile 2 Kartu Bertumpuk | Desktop 1 Kartu Split Terpusat */}
      <div className="relative z-10 w-full max-w-[400px] lg:max-w-[960px] flex flex-col gap-5 lg:grid lg:grid-cols-[44%_56%] lg:gap-0 lg:rounded-[24px] lg:overflow-hidden lg:border lg:border-neutral-border/80 lg:bg-neutral-surface lg:shadow-[0_24px_60px_-15px_rgba(61,18,0,0.12)]">
        {/* Panel Brand Kuning: Atas di Mobile | Kiri di Desktop */}
        <aside className="relative overflow-hidden rounded-[28px] bg-brand-primary px-6 py-7 shadow-[0_16px_36px_-14px_rgba(255,199,0,0.5)] lg:rounded-none lg:shadow-none lg:px-9 lg:py-10 xl:px-10 xl:py-11">
          {/* Pencahayaan Gradien Halus Menggunakan Token Brand */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 -left-10 h-36 w-36 rounded-full bg-brand-yellow-soft/40 lg:top-[-15%] lg:left-auto lg:-right-20 lg:h-72 lg:w-72 lg:bg-brand-yellow-soft/45 lg:blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 -right-12 h-44 w-44 rounded-full bg-brand-secondary/[0.07] lg:hidden"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-6 -right-4 h-28 w-28 rounded-full bg-brand-primary/60 lg:hidden"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 right-1 h-16 w-16 rounded-full bg-brand-secondary/[0.06] lg:hidden"
          />

          {/* Konten Hero Mobile (< lg) */}
          <div className="relative z-10 flex flex-col items-center text-center lg:hidden">
            <img
              src={logoBananettes}
              alt="Logo Bananettes"
              className="h-8 w-auto object-contain"
            />

            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-secondary px-3.5 py-1.5 text-[11px] leading-none font-semibold text-brand-yellow-soft">
              <ShieldCheck
                className="h-3.5 w-3.5 shrink-0 text-brand-primary"
                aria-hidden="true"
              />
              <span>Khusus Pemilik Bananettes</span>
            </div>

            <h1 className="mt-4 font-display text-[22px] leading-[28px] font-bold tracking-tight text-brand-secondary">
              Sistem Pendukung Keputusan Produksi Harian
            </h1>

            <p className="mt-2.5 max-w-[280px] text-[12.5px] leading-[18px] text-brand-secondary/80">
              Pantau penjualan, kurangi sisa produk, dan rencanakan produksi
              harian secara akurat.
            </p>
          </div>

          {/* Konten Editorial Showcase Desktop (lg+) */}
          <div className="relative z-10 hidden lg:flex lg:h-full lg:min-h-[540px] lg:flex-col lg:justify-between">
            <div>
              <img
                src={logoBananettes}
                alt="Logo Bananettes"
                className="h-8 xl:h-9 w-auto object-contain"
              />
              <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-brand-secondary/10 px-3 py-1 text-[11px] leading-4 font-semibold text-brand-secondary">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-brand-secondary shrink-0"
                  aria-hidden="true"
                />
                <span>Laporan Harian &amp; Keputusan Produksi</span>
              </div>
            </div>

            <div className="my-8 space-y-4">
              <h1 className="font-display text-[32px] leading-[38px] xl:text-[35px] xl:leading-[42px] font-bold tracking-tight text-brand-secondary">
                Sistem Pendukung Keputusan Produksi Harian.
              </h1>

              <p className="text-[13.5px] leading-[21px] text-brand-secondary/85">
                Pantau penjualan, kurangi sisa produk, dan rencanakan produksi
                Banana Strudel, Banana Nugget, serta Banana Cake setiap hari.
              </p>

              <div className="pt-1 flex flex-nowrap items-center gap-1.5">
                {PRODUCTS.map((product, index) => (
                  <Fragment key={product.id}>
                    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg bg-brand-yellow-soft/80 px-2 py-1 text-[10.5px] xl:px-2.5 xl:text-[11px] leading-4 font-semibold text-brand-secondary">
                      {product.name}
                    </span>
                    {index < PRODUCTS.length - 1 && (
                      <span
                        className="shrink-0 text-[10px] text-brand-secondary/45 select-none"
                        aria-hidden="true"
                      >
                        •
                      </span>
                    )}
                  </Fragment>
                ))}
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-brand-yellow-soft/75 px-3.5 py-1.5 text-[11.5px] leading-4 font-semibold text-brand-secondary">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Khusus Pemilik Bananettes</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Panel Form Login Putih: Bawah di Mobile | Kanan di Desktop */}
        <main className="rounded-[28px] border border-neutral-border/70 bg-neutral-surface px-5 py-6 shadow-[0_14px_34px_-16px_rgba(61,18,0,0.10)] lg:rounded-none lg:border-0 lg:shadow-none lg:px-10 lg:py-10 xl:px-12 xl:py-12 lg:flex lg:flex-col lg:justify-center">
          {/* Header Form Mobile (< lg) */}
          <div className="mb-5 flex items-start gap-3.5 lg:hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-bg text-brand-secondary">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-heading-2 text-brand-secondary leading-[25px]">
                Masuk ke Bananettes SPK
              </h2>
              <p className="mt-1 text-[12.5px] leading-[18px] text-text-muted">
                Masukkan akun pemilik untuk membuka dashboard produksi.
              </p>
            </div>
          </div>

          {/* Header Form Desktop (lg+) */}
          <div className="mb-6 hidden space-y-1.5 lg:block">
            <p className="text-[10.5px] leading-4 font-semibold uppercase tracking-[0.14em] text-text-muted">
              PORTAL MASUK PEMILIK
            </p>
            <h2 className="text-heading-1 text-brand-secondary">
              Selamat Datang
            </h2>
            <p className="text-body-regular text-text-muted">
              Masuk untuk mengakses dashboard penjualan dan rekomendasi
              produksi.
            </p>
          </div>

          {/* Banner Query Param: Sesi Berakhir */}
          {showSessionExpiredNotice && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-lg lg:rounded-xl border border-brand-primary bg-brand-yellow-soft px-3.5 py-3 text-brand-secondary"
            >
              <Clock
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-secondary"
                aria-hidden="true"
              />
              <p className="text-label-caption leading-5">
                Sesi Anda telah berakhir demi keamanan. Silakan masukkan kembali
                email dan kata sandi Anda untuk melanjutkan sesi kerja.
              </p>
            </div>
          )}

          {/* Banner Query Param: Akun Tidak Aktif */}
          {showInactiveQueryNotice && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg lg:rounded-xl border border-brand-accent/20 bg-brand-accent/10 px-3.5 py-3 text-brand-accent"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-[12.5px] leading-5 font-medium">
                Akun ini tidak dapat digunakan.
              </p>
            </div>
          )}

          {/* Banner Error Login Umum */}
          {activeFormError && (
            <div
              role="alert"
              className={`mb-5 rounded-lg lg:rounded-xl border px-3.5 py-3 ${
                activeFormError.code === ERROR_CODES.RATE_LIMITED
                  ? 'border-brand-primary bg-brand-yellow-soft text-brand-secondary'
                  : 'border-brand-accent/20 bg-brand-accent/10 text-brand-accent'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {activeFormError.code === ERROR_CODES.RATE_LIMITED ? (
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[12.5px] leading-5 font-medium">
                    {activeErrorMessage}
                  </p>
                  {activeFormError.requestId && (
                    <p className="text-[11px] leading-4 opacity-80 font-mono break-all">
                      ID: {activeFormError.requestId}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Formulir Login */}
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Field 1: Email */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-email"
                  className="text-[12.5px] font-semibold text-brand-secondary lg:text-[11px] lg:font-bold lg:uppercase lg:tracking-wider"
                >
                  <span className="lg:hidden">Email Pemilik</span>
                  <span className="hidden lg:inline">EMAIL</span>
                </label>
                {fieldErrors.email && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-accent">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-brand-accent"
                      aria-hidden="true"
                    />
                    <span>Periksa input</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="pemilik@bananettes.id"
                  value={email}
                  onChange={handleEmailChange}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? 'login-email-error' : undefined
                  }
                  className={`h-12 w-full rounded-lg lg:rounded-xl border pl-10 pr-3.5 text-body-regular text-text-primary placeholder:text-text-muted/70 outline-none transition-colors disabled:opacity-60 ${
                    fieldErrors.email
                      ? 'border-brand-accent bg-neutral-surface focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/15'
                      : 'border-neutral-border/80 bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
                  }`}
                />
              </div>

              {fieldErrors.email && (
                <p
                  id="login-email-error"
                  className="text-label-caption text-brand-accent"
                >
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Field 2: Kata Sandi */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="text-[12.5px] font-semibold text-brand-secondary lg:text-[11px] lg:font-bold lg:uppercase lg:tracking-wider"
                >
                  <span className="lg:hidden">Kata Sandi</span>
                  <span className="hidden lg:inline">KATA SANDI</span>
                </label>
                {fieldErrors.password && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-accent">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-brand-accent"
                      aria-hidden="true"
                    />
                    <span>Periksa input</span>
                  </span>
                )}
              </div>

              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={handlePasswordChange}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? 'login-password-error' : undefined
                  }
                  className={`h-12 w-full rounded-lg lg:rounded-xl border pl-10 pr-11 text-body-regular text-text-primary placeholder:text-text-muted/70 outline-none transition-colors disabled:opacity-60 ${
                    fieldErrors.password
                      ? 'border-brand-accent bg-neutral-surface focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/15'
                      : 'border-neutral-border/80 bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isSubmitting}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  className="absolute inset-y-0 right-0 flex items-center justify-center px-3.5 text-text-muted hover:text-brand-secondary transition-colors cursor-pointer disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {fieldErrors.password && (
                <p
                  id="login-password-error"
                  className="text-label-caption text-brand-accent"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Tombol Submit */}
            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="mt-1.5 flex h-12 w-full items-center justify-center gap-2 rounded-lg lg:rounded-xl bg-brand-secondary px-5 text-body-medium font-semibold text-neutral-surface shadow-[0_10px_22px_-8px_rgba(61,18,0,0.45)] transition-all hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <span>Masuk ke Dashboard</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {/* Catatan Keamanan Bawah Form */}
          <div className="mt-5 pt-4 lg:mt-6 lg:pt-5 border-t border-neutral-border/80 flex items-center justify-center gap-2 text-center text-[11.5px] leading-[17px] text-text-muted">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0 text-text-muted"
              aria-hidden="true"
            />
            <span>Sesi berlaku 1 jam dengan token terenkripsi.</span>
          </div>
        </main>
      </div>

      {/* Footer Copyright di Bawah Kartu */}
      <footer className="relative z-10 mt-5 lg:mt-6 text-center text-[11.5px] leading-4 text-text-muted">
        © 2026 Bananettes SPK • Sistem Internal Pemilik
      </footer>
    </div>
  );
}
