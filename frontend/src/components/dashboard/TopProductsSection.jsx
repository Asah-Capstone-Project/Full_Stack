import { Link } from 'react-router-dom';
import { AlertCircle, Award, RefreshCw, Trophy } from 'lucide-react';
import { getProductMeta } from '../../constants/products';
import {
  formatInteger,
  formatPercent,
  formatRupiah,
  toSafeNumber,
} from '../../utils/formatters';

function TopProductSkeleton() {
  return (
    <div className="rounded-2xl border border-neutral-border bg-neutral-surface p-4 space-y-3 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-5 w-32 rounded bg-neutral-border" />
        <div className="h-5 w-10 rounded-full bg-neutral-border/70" />
      </div>
      <div className="h-2 w-full rounded-full bg-neutral-bg" />
      <div className="flex justify-between">
        <div className="h-4 w-20 rounded bg-neutral-border/70" />
        <div className="h-4 w-24 rounded bg-neutral-border/70" />
      </div>
    </div>
  );
}

export default function TopProductsSection({ topProductsState, onRetry }) {
  const items = Array.isArray(topProductsState.data)
    ? topProductsState.data
    : [];
  const maxSold = items.reduce(
    (max, item) => Math.max(max, toSafeNumber(item.total_sold) ?? 0),
    0,
  );

  return (
    <section
      aria-label="Peringkat produk terlaris"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <Trophy className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-heading-3 text-brand-secondary">
              Peringkat Produk Terlaris
            </h2>
            <p className="text-label-caption text-text-muted">
              Perbandingan volume terjual, pendapatan, dan rasio sisa per produk
            </p>
          </div>
        </div>

        <span className="text-label-caption text-text-muted">
          {items.length} produk tercatat
        </span>
      </div>

      {topProductsState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-brand-accent/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <AlertCircle
              className="h-4 w-4 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p className="text-body-medium">{topProductsState.error.message}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-neutral-surface border border-neutral-border px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : topProductsState.loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <TopProductSkeleton />
          <TopProductSkeleton />
          <TopProductSkeleton />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-bg/60 p-6 text-center space-y-2.5">
          <p className="text-body-medium font-semibold text-brand-secondary">
            Belum ada data penjualan produk pada periode ini
          </p>
          <p className="text-label-caption text-text-muted max-w-md mx-auto">
            Catat penjualan harian atau impor berkas CSV/XLSX terlebih dahulu
            untuk melihat peringkat produk terlaris.
          </p>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center justify-center rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
          >
            Input Data Penjualan
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {items.map((item) => {
            const productMeta = getProductMeta(
              item.product_id || item.product_name,
            );
            const accentColor = productMeta?.color || '#3D1200';
            const totalSold = toSafeNumber(item.total_sold) ?? 0;
            const wasteRate = toSafeNumber(item.waste_rate_percent);
            const barWidth =
              maxSold > 0 ? Math.max(8, Math.round((totalSold / maxSold) * 100)) : 0;
            const isTop = item.rank === 1;

            return (
              <article
                key={item.product_id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  isTop
                    ? 'border-brand-primary bg-brand-yellow-soft/35'
                    : 'border-neutral-border bg-neutral-bg/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    />
                    <h3 className="text-body-medium font-bold text-brand-secondary truncate">
                      {item.product_name}
                    </h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${
                      isTop
                        ? 'bg-brand-primary text-brand-secondary'
                        : 'bg-neutral-surface border border-neutral-border text-text-muted'
                    }`}
                  >
                    {isTop && <Award className="h-3 w-3" aria-hidden="true" />}
                    <span>#{item.rank}</span>
                  </span>
                </div>

                {/* Bar Proporsional Penjualan */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-border/60">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: accentColor,
                    }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Terjual
                    </p>
                    <p className="text-[13px] font-bold text-brand-secondary truncate">
                      {formatInteger(totalSold)} pcs
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Pendapatan
                    </p>
                    <p className="text-[12.5px] font-semibold text-text-primary truncate">
                      {formatRupiah(item.total_revenue)}
                    </p>
                  </div>

                  <div className="min-w-0 text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                      Rasio Sisa
                    </p>
                    <p
                      className={`text-[13px] font-bold ${
                        wasteRate !== null && wasteRate > 5
                          ? 'text-brand-accent'
                          : 'text-brand-secondary'
                      }`}
                    >
                      {formatPercent(wasteRate)}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
