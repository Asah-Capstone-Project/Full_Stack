import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Star,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import { getProductColor } from '../../constants/productColors';
import {
  formatFullDateWita,
  formatInteger,
  formatPercent,
  formatRupiah,
  formatShortWeekdayDateWita,
  formatTimeWita,
  toSafeNumber,
} from '../../utils/formatters';

function KpiSkeleton() {
  return (
    <div className="rounded-2xl bg-neutral-surface p-4 shadow-xs animate-pulse space-y-2.5">
      <div className="h-3 w-24 rounded bg-neutral-border/80" />
      <div className="h-7 w-28 rounded bg-neutral-border" />
      <div className="h-3 w-32 rounded bg-neutral-border/70" />
    </div>
  );
}

export default function DashboardHero({
  displayName,
  periodLabel,
  summaryState,
  topProductsState,
  lastUpdate,
  onRetrySummary,
}) {
  const todayFull = formatFullDateWita();
  const todayShort = formatShortWeekdayDateWita();
  const lastSyncTime =
    formatTimeWita(lastUpdate?.last_prediction?.completed_at) ||
    formatTimeWita(lastUpdate?.last_sale_recorded_at);

  const summary = summaryState.data;
  const topProduct =
    Array.isArray(topProductsState.data) && topProductsState.data.length > 0
      ? topProductsState.data[0]
      : null;

  const totalSold = toSafeNumber(summary?.total_sold);
  const totalWaste = toSafeNumber(summary?.total_waste);
  const wasteRate = toSafeNumber(summary?.waste_rate_percent);
  const totalRevenue = toSafeNumber(summary?.total_revenue);
  const completeness = toSafeNumber(summary?.completeness_percent);
  const recordedEntries = toSafeNumber(summary?.recorded_entries) ?? 0;
  const expectedEntries = toSafeNumber(summary?.expected_entries) ?? 0;

  const isWasteHigh = wasteRate !== null && wasteRate > 5;

  return (
    <section
      aria-label="Ringkasan utama dashboard"
      className="relative overflow-hidden rounded-[24px] lg:rounded-[28px] bg-brand-primary p-5 md:p-7 lg:p-8 shadow-[0_18px_40px_-18px_rgba(255,199,0,0.48)]"
    >
      {/* Dekorasi Cahaya Halus Menggunakan Token Brand */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 h-56 w-56 rounded-full bg-brand-yellow-soft/50 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-brand-secondary/[0.06] blur-2xl"
      />

      <div className="relative z-10 space-y-5">
        {/* Baris Header Hero Mobile (< md) */}
        <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-surface/95 px-3 py-1 text-[11px] font-semibold text-brand-secondary shadow-xs">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{todayShort}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-secondary/10 px-2.5 py-1 text-[11px] font-semibold text-brand-secondary">
            <span
              className="h-1.5 w-1.5 rounded-full bg-brand-secondary"
              aria-hidden="true"
            />
            <span>{lastSyncTime ? `Sinkron: ${lastSyncTime}` : 'Zona WITA'}</span>
          </span>
        </div>

        {/* Baris Utama Sapaan & CTA Desktop */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-brand-secondary px-3 py-1 text-[11px] leading-4 font-semibold text-brand-yellow-soft">
              <ClipboardCheck
                className="h-3.5 w-3.5 text-brand-primary shrink-0"
                aria-hidden="true"
              />
              <span>Laporan Harian &amp; Keputusan Produksi</span>
            </div>

            <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] lg:text-[36px] lg:leading-[42px] font-bold tracking-tight text-brand-secondary break-words">
              Halo, {displayName}
            </h1>

            <p className="text-[13px] leading-[19px] md:text-body-regular text-brand-secondary/85">
              <span className="hidden md:inline">{todayFull} • </span>
              Ringkasan performa penjualan &amp; rekomendasi produksi harian.
            </p>
          </div>

          {/* CTA & Highlight Produk Terlaris (Desktop md+) */}
          <div className="hidden md:flex md:flex-col md:items-end gap-2.5 shrink-0">
            <Link
              to="/prediksi"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 py-3 text-body-medium font-semibold text-neutral-surface shadow-[0_10px_20px_-8px_rgba(61,18,0,0.45)] transition-opacity hover:opacity-95"
            >
              <Zap
                className="h-4 w-4 text-brand-primary shrink-0"
                aria-hidden="true"
              />
              <span>Minta Prediksi Besok</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </Link>

            <div className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-surface/95 px-3.5 py-2 text-[12px] leading-4 text-brand-secondary shadow-xs">
              <Star
                className="h-3.5 w-3.5 fill-brand-primary text-brand-primary shrink-0"
                aria-hidden="true"
              />
              {topProductsState.loading ? (
                <span className="text-text-muted">Memuat produk terlaris...</span>
              ) : topProduct ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>Produk Terlaris:</span>
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: getProductColor(topProduct.product_name),
                    }}
                    aria-hidden="true"
                  />
                  <strong className="font-semibold">
                    {topProduct.product_name}
                  </strong>{' '}
                  <span>({formatInteger(topProduct.total_sold)} pcs)</span>
                </span>
              ) : (
                <span className="text-text-muted">
                  Produk Terlaris: Belum ada data
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Kartu Ringkasan KPI (4 Kartu Putih di Dalam Hero) */}
        {summaryState.error ? (
          <div
            role="alert"
            className="rounded-2xl bg-neutral-surface border border-brand-accent/30 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-brand-accent">
              <AlertCircle
                className="h-4 w-4 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-body-medium font-semibold">
                  Gagal memuat ringkasan KPI
                </p>
                <p className="text-label-caption text-text-muted">
                  {summaryState.error.message}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetrySummary}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-3.5 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-90 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : summaryState.loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
            {/* KPI 1: Total Terjual */}
            <article className="rounded-2xl bg-neutral-surface p-3.5 md:p-4 shadow-xs border border-brand-secondary/5 flex flex-col justify-between min-w-0">
              <p className="text-[10.5px] leading-4 font-bold uppercase tracking-wider text-text-muted">
                TOTAL TERJUAL
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                <span className="font-display text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-bold tracking-tight text-brand-secondary">
                  {formatInteger(totalSold)}
                </span>
                <span className="text-label-caption font-semibold text-text-muted">
                  pcs
                </span>
              </div>
              <p className="mt-2 inline-flex items-center gap-1 text-[11px] leading-4 text-text-muted truncate">
                <TrendingUp
                  className="h-3 w-3 shrink-0 text-brand-secondary"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {topProduct
                    ? `${topProduct.product_name} memimpin`
                    : periodLabel}
                </span>
              </p>
            </article>

            {/* KPI 2: Sisa Produk / Waste */}
            <article className="rounded-2xl bg-neutral-surface p-3.5 md:p-4 shadow-xs border border-brand-secondary/5 flex flex-col justify-between min-w-0">
              <p className="text-[10.5px] leading-4 font-bold uppercase tracking-wider text-text-muted">
                SISA PRODUK / WASTE
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                <span className="font-display text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-bold tracking-tight text-brand-secondary">
                  {totalWaste !== null ? formatInteger(totalWaste) : '—'}
                </span>
                {totalWaste !== null && (
                  <span className="text-label-caption font-semibold text-text-muted">
                    pcs
                  </span>
                )}
                {wasteRate !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      isWasteHigh
                        ? 'bg-brand-accent/10 text-brand-accent'
                        : 'bg-brand-yellow-soft text-brand-secondary'
                    }`}
                  >
                    {formatPercent(wasteRate)}
                  </span>
                )}
              </div>
              <p className="mt-2 inline-flex items-center gap-1 text-[11px] leading-4 text-text-muted truncate">
                <CheckCircle2
                  className={`h-3 w-3 shrink-0 ${
                    isWasteHigh ? 'text-brand-accent' : 'text-brand-secondary'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {totalWaste === null
                    ? 'Produksi belum lengkap'
                    : isWasteHigh
                      ? 'Perlu efisiensi produksi'
                      : 'Rasio sisa terkendali'}
                </span>
              </p>
            </article>

            {/* KPI 3: Total Pendapatan */}
            <article className="rounded-2xl bg-neutral-surface p-3.5 md:p-4 shadow-xs border border-brand-secondary/5 flex flex-col justify-between min-w-0">
              <p className="text-[10.5px] leading-4 font-bold uppercase tracking-wider text-text-muted">
                TOTAL PENDAPATAN
              </p>
              <div className="mt-1.5">
                <span className="font-display text-[18px] leading-[26px] md:text-[22px] md:leading-[30px] font-bold tracking-tight text-brand-secondary break-words">
                  {formatRupiah(totalRevenue)}
                </span>
              </div>
              <p className="mt-2 inline-flex items-center gap-1 text-[11px] leading-4 text-text-muted truncate">
                <Wallet
                  className="h-3 w-3 shrink-0 text-brand-secondary"
                  aria-hidden="true"
                />
                <span className="truncate">{periodLabel}</span>
              </p>
            </article>

            {/* KPI 4: Kelengkapan Data */}
            <article className="rounded-2xl bg-neutral-surface p-3.5 md:p-4 shadow-xs border border-brand-secondary/5 flex flex-col justify-between min-w-0">
              <p className="text-[10.5px] leading-4 font-bold uppercase tracking-wider text-text-muted">
                KELENGKAPAN DATA
              </p>
              <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                <span className="font-display text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-bold tracking-tight text-brand-secondary">
                  {completeness !== null ? formatPercent(completeness) : '—'}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-4 text-text-muted truncate">
                {formatInteger(recordedEntries)} / {formatInteger(expectedEntries)}{' '}
                catatan terjual
              </p>
            </article>
          </div>
        )}

        {/* CTA Mobile Penuh Lebar (sesuai mockup Mobile Figma) */}
        <div className="md:hidden space-y-2.5">
          <Link
            to="/prediksi"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-secondary px-5 py-3.5 text-body-medium font-semibold text-neutral-surface shadow-[0_10px_20px_-8px_rgba(61,18,0,0.45)] transition-opacity hover:opacity-95"
          >
            <span>Minta Prediksi Besok</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>

          {topProduct && !topProductsState.loading && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-neutral-surface/90 px-3 py-1.5 text-[11.5px] text-brand-secondary">
              <Star
                className="h-3.5 w-3.5 fill-brand-primary text-brand-primary shrink-0"
                aria-hidden="true"
              />
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{
                  backgroundColor: getProductColor(topProduct.product_name),
                }}
                aria-hidden="true"
              />
              <span className="truncate">
                Terlaris: <strong>{topProduct.product_name}</strong> (
                {formatInteger(topProduct.total_sold)} pcs)
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
