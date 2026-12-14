import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { getProductColor } from '../../constants/productColors';
import {
  formatDateTimeWita,
  formatFullDateWita,
  formatInteger,
  formatPercent,
  formatRupiah,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

const cardClass =
  'rounded-2xl bg-neutral-surface p-3.5 md:p-4 flex flex-col gap-1 min-w-0';
const labelClass = 'text-[11px] leading-4 font-medium text-text-muted';
const valueClass =
  'font-display text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-bold tracking-tight text-brand-secondary';
const noteClass = 'text-[11px] leading-4 text-text-muted truncate';

function KpiCard({ label, value, unit, badge, note }) {
  return (
    <article className={cardClass}>
      <p className={labelClass}>{label}</p>
      <div className="flex items-baseline gap-1.5 flex-wrap">
        <span className={valueClass}>{value}</span>
        {unit && (
          <span className="text-label-caption font-semibold text-text-muted">
            {unit}
          </span>
        )}
        {badge}
      </div>
      <p className={noteClass}>{note}</p>
    </article>
  );
}

function KpiSkeleton() {
  return (
    <div className={`${cardClass} animate-pulse`}>
      <div className="h-3 w-24 rounded bg-neutral-border/80" />
      <div className="h-7 w-28 rounded bg-neutral-border" />
      <div className="h-3 w-32 rounded bg-neutral-border/70" />
    </div>
  );
}

function TopProduct({ product, loading }) {
  if (loading) return <span className="text-text-muted">Memuat produk terlaris...</span>;
  if (!product) return <span className="text-text-muted">Belum ada produk terlaris</span>;

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: getProductColor(product.product_name) }}
        aria-hidden="true"
      />
      <span>
        Terlaris: <strong className="font-semibold">{product.product_name}</strong> (
        {formatInteger(product.total_sold)} pcs)
      </span>
    </span>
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
  const rawSyncTimestamp =
    lastUpdate?.last_prediction?.completed_at ||
    lastUpdate?.last_sale_recorded_at ||
    null;
  const formattedSyncDateTime = rawSyncTimestamp
    ? formatDateTimeWita(rawSyncTimestamp)
    : null;
  const lastUpdatedLabel =
    formattedSyncDateTime && formattedSyncDateTime !== '—'
      ? `Data terakhir: ${formattedSyncDateTime}`
      : lastUpdate?.last_sale_date
        ? `Data terakhir: ${formatShortDateWita(lastUpdate.last_sale_date)}`
        : null;

  const summary = summaryState.data;
  const topProduct = topProductsState.data?.[0] ?? null;

  const totalSold = toSafeNumber(summary?.total_sold);
  const totalWaste = toSafeNumber(summary?.total_waste);
  const wasteRate = toSafeNumber(summary?.waste_rate_percent);
  const totalRevenue = toSafeNumber(summary?.total_revenue);
  const completeness = toSafeNumber(summary?.completeness_percent);
  const recorded = toSafeNumber(summary?.recorded_entries) ?? 0;
  const expected = toSafeNumber(summary?.expected_entries) ?? 0;

  const isWasteHigh = wasteRate !== null && wasteRate > 5;

  const wasteBadge = wasteRate !== null && (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        isWasteHigh
          ? 'bg-brand-accent/10 text-brand-accent'
          : 'bg-brand-yellow-soft text-brand-secondary'
      }`}
    >
      {formatPercent(wasteRate)}
    </span>
  );

  const wasteNote =
    totalWaste === null
      ? 'Produksi belum lengkap'
      : isWasteHigh
        ? 'Perlu efisiensi produksi'
        : 'Rasio sisa terkendali';

  return (
    <section
      aria-label="Ringkasan utama dashboard"
      className="rounded-[24px] lg:rounded-[28px] bg-brand-primary p-5 md:p-7 lg:p-8"
    >
      {/*
        Mobile : sapaan -> produk terlaris -> KPI -> tombol prediksi
        Desktop: sapaan (kiri) + tombol (kanan) -> KPI -> produk terlaris
      */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_auto] md:gap-5">
        <div className="space-y-1.5 min-w-0 md:col-start-1 md:row-start-1">
          <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] lg:text-[36px] lg:leading-[42px] font-bold tracking-tight text-brand-secondary break-words">
            Halo, {displayName}
          </h1>
          <p className="text-[13px] leading-[19px] md:text-body-regular text-brand-secondary/85">
            {formatFullDateWita()}
            {lastUpdatedLabel && ` • ${lastUpdatedLabel}`}
          </p>
        </div>

        {/* Produk terlaris */}
        <div className="w-fit max-w-full rounded-xl bg-neutral-surface/90 px-3.5 py-2 text-[12px] leading-4 text-brand-secondary md:col-span-2 md:row-start-3">
          <TopProduct product={topProduct} loading={topProductsState.loading} />
        </div>

        {/* KPI */}
        <div className="md:col-span-2 md:row-start-2">
          {summaryState.error ? (
            <div
              role="alert"
              className="rounded-2xl bg-neutral-surface p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 text-brand-accent">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="text-body-medium font-semibold">Gagal memuat ringkasan</p>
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
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
              {summaryState.loading ? (
                [0, 1, 2, 3].map((i) => <KpiSkeleton key={i} />)
              ) : (
                <>
                  <KpiCard
                    label="Total terjual"
                    value={formatInteger(totalSold)}
                    unit="pcs"
                    note={topProduct ? `${topProduct.product_name} memimpin` : periodLabel}
                  />
                  <KpiCard
                    label="Sisa produk"
                    value={totalWaste !== null ? formatInteger(totalWaste) : '—'}
                    unit={totalWaste !== null ? 'pcs' : null}
                    badge={wasteBadge}
                    note={wasteNote}
                  />
                  <KpiCard
                    label="Total pendapatan"
                    value={formatRupiah(totalRevenue)}
                    note={periodLabel}
                  />
                  <KpiCard
                    label="Kelengkapan data"
                    value={completeness !== null ? formatPercent(completeness) : '—'}
                    note={`${formatInteger(recorded)} / ${formatInteger(expected)} catatan`}
                  />
                </>
              )}
            </div>
          )}
        </div>

        {/* Tombol prediksi */}
        <Link
          to="/prediksi"
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 py-3 text-body-medium font-semibold text-neutral-surface transition-opacity hover:opacity-95 md:w-auto md:col-start-2 md:row-start-1 md:self-start"
        >
          <span>Minta Prediksi Besok</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}