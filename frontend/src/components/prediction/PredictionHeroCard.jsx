import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  History,
  Info,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  formatCompactDateRange,
  formatFullDateWita,
  formatInteger,
} from '../../utils/formatters';

function formatElapsedSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function PredictionHeroCard({
  targetDateIso,
  readinessState,
  hasLatestForTarget,
  isRequesting,
  isPolling,
  elapsedSeconds,
  onRequestPrediction,
}) {
  const isBusy = isRequesting || isPolling;
  const readiness = readinessState.data;
  const targetDateText = formatFullDateWita(targetDateIso);

  const insufficientProducts = Array.isArray(readiness?.products)
    ? readiness.products.filter((item) => !item.data_ready)
    : [];

  return (
    <section
      aria-label="Aksi permintaan prediksi produksi harian"
      className="relative overflow-hidden rounded-[24px] lg:rounded-[28px] bg-brand-primary p-5 md:p-7 lg:p-8 shadow-[0_18px_40px_-18px_rgba(255,199,0,0.48)]"
    >
      {/* Dekorasi Cahaya Halus Token Brand */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 h-56 w-56 rounded-full bg-brand-yellow-soft/50 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-brand-secondary/[0.06] blur-2xl"
      />

      <div className="relative z-10 space-y-5">
        {/* Baris Atas: Judul & Tombol Aksi */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 min-w-0 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-secondary px-3 py-1 text-[11px] leading-4 font-semibold text-brand-yellow-soft">
              <Sparkles
                className="h-3.5 w-3.5 text-brand-primary shrink-0"
                aria-hidden="true"
              />
              <span>Rekomendasi Produksi AI • Otomatis Besok (WITA)</span>
            </div>

            <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] lg:text-[36px] lg:leading-[42px] font-bold tracking-tight text-brand-secondary">
              Prediksi Produksi Harian
            </h1>

            <p className="text-[13.5px] leading-[20px] md:text-body-regular text-brand-secondary/85">
              Target produksi untuk{' '}
              <strong className="font-bold text-brand-secondary">
                {targetDateText}
              </strong>{' '}
              bagi seluruh produk aktif Bananettes berdasarkan riwayat penjualan
              tercatat.
            </p>
          </div>

          {/* Tombol CTA Utama & Navigasi Sekunder */}
          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end shrink-0">
            <button
              type="button"
              onClick={onRequestPrediction}
              disabled={isBusy}
              className="inline-flex items-center justify-center gap-2 rounded-2xl lg:rounded-xl bg-brand-secondary px-5 py-3.5 lg:py-3 text-body-medium font-semibold text-neutral-surface shadow-[0_10px_22px_-8px_rgba(61,18,0,0.45)] transition-opacity hover:opacity-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-75 w-full sm:w-auto"
            >
              {isBusy ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin text-brand-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {isPolling
                      ? `Memantau Proses... (${formatElapsedSeconds(elapsedSeconds)})`
                      : `Memproses AI... (${formatElapsedSeconds(elapsedSeconds)})`}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles
                    className="h-4 w-4 text-brand-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {hasLatestForTarget
                      ? 'Perbarui Prediksi Besok'
                      : 'Minta Prediksi Besok'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/riwayat"
                className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-neutral-surface/90 px-3.5 py-2 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-surface transition-colors shadow-2xs"
              >
                <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Riwayat Prediksi</span>
              </Link>
              <Link
                to="/data-penjualan"
                className="inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-neutral-surface/90 px-3.5 py-2 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-surface transition-colors shadow-2xs"
              >
                <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Data Penjualan</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Indikator Proses AI Berjalan + Timer */}
        {isBusy && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-neutral-surface border border-brand-secondary/15 p-4 shadow-xs space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-brand-secondary font-semibold text-[13px]">
                <Loader2
                  className="h-4 w-4 animate-spin text-brand-secondary shrink-0"
                  aria-hidden="true"
                />
                <span>
                  {isPolling
                    ? 'Prediksi untuk besok sedang diproses di server'
                    : 'Menghubungi layanan AI untuk menghitung rekomendasi besok'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-yellow-soft px-2.5 py-1 text-[11.5px] font-bold text-brand-secondary font-mono">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{formatElapsedSeconds(elapsedSeconds)}</span>
              </span>
            </div>
            <p className="text-label-caption text-text-muted leading-5">
              {isPolling
                ? 'Sistem otomatis memeriksa status setiap 5 detik hingga hasil selesai disimpan. Mohon tunggu sebentar dan jangan tutup halaman.'
                : 'Proses forecast dan penyusunan ringkasan AI dapat memakan waktu hingga 90 detik (terutama bila layanan sedang menyala). Rekomendasi terakhir di bawah tetap aman.'}
            </p>
          </div>
        )}

        {/* Strip Status Kesiapan Data (GET /predictions/readiness) */}
        {!isBusy && readinessState.loading && (
          <div className="rounded-2xl bg-neutral-surface/90 p-3.5 animate-pulse flex items-center justify-between gap-3">
            <div className="h-4 w-56 rounded bg-neutral-border" />
            <div className="h-4 w-28 rounded bg-neutral-border/70" />
          </div>
        )}

        {!isBusy && !readinessState.loading && readiness && (
          <div className="rounded-2xl bg-neutral-surface/95 border border-brand-secondary/10 p-4 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {readiness.data_ready ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-brand-secondary"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-brand-accent"
                    aria-hidden="true"
                  />
                )}
                <p className="text-[13px] leading-5 font-semibold text-brand-secondary">
                  {readiness.data_ready
                    ? `Data historis siap diprediksi (minimal ${formatInteger(readiness.required_days)} hari per produk terpenuhi)`
                    : readiness.blocking_code === 'NO_ACTIVE_PRODUCTS'
                      ? 'Belum ada produk aktif untuk diprediksi.'
                      : `Data penjualan belum cukup untuk prediksi (butuh minimal ${formatInteger(readiness.required_days)} hari per produk)`}
                </p>
              </div>

              {readiness.history_window?.start_date &&
                readiness.history_window?.end_date && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-bg border border-neutral-border px-3 py-1 text-[11px] font-medium text-text-muted shrink-0 self-start sm:self-auto">
                    <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      Jendela:{' '}
                      {formatCompactDateRange(
                        readiness.history_window.start_date,
                        readiness.history_window.end_date,
                      )}
                    </span>
                  </span>
                )}
            </div>

            {/* Daftar Produk Belum Memenuhi Syarat Minimum */}
            {!readiness.data_ready && insufficientProducts.length > 0 && (
              <div className="space-y-2.5 pt-1 border-t border-neutral-border/70">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {insufficientProducts.map((prod) => (
                    <div
                      key={prod.product_id}
                      className="rounded-xl border border-brand-accent/20 bg-brand-accent/5 px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-semibold text-brand-secondary truncate">
                        {prod.product_name}
                      </span>
                      <span className="font-bold text-brand-accent shrink-0">
                        {formatInteger(prod.recorded_days)}/
                        {formatInteger(prod.required_days)} hr
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-label-caption text-text-muted">
                    Tambahkan catatan penjualan harian agar seluruh produk aktif
                    memenuhi batas minimum riwayat.
                  </p>
                  <Link
                    to="/data-penjualan"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-3.5 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 shrink-0"
                  >
                    <Database className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lengkapi Data Penjualan</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Catatan Umur Data (bila data_age_days > 1 sesuai Kontrak v1.4) */}
            {readiness.note && (
              <div className="flex items-start gap-2 rounded-xl bg-brand-yellow-soft/80 border border-brand-primary/50 px-3 py-2 text-[12px] leading-5 text-brand-secondary">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{readiness.note}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
