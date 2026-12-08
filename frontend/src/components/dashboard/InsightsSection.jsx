import {
  AlertCircle,
  AlertTriangle,
  Award,
  Info,
  Lightbulb,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { getProductColor } from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import { formatCompactDateRange } from '../../utils/formatters';

const CATEGORY_CONFIG = {
  tren: {
    label: 'Tren Permintaan',
    badgeClass: 'bg-brand-yellow-soft text-brand-secondary',
    icon: TrendingUp,
  },
  sisa: {
    label: 'Peringatan Sisa Produk',
    badgeClass: 'bg-brand-accent/10 text-brand-accent',
    icon: AlertTriangle,
  },
  produk: {
    label: 'Performa Produk',
    badgeClass: 'bg-neutral-bg text-brand-secondary border border-neutral-border',
    icon: Award,
  },
  lainnya: {
    label: 'Temuan Operasional',
    badgeClass: 'bg-neutral-bg text-text-muted border border-neutral-border',
    icon: Sparkles,
  },
};

function InsightSkeleton() {
  return (
    <div className="rounded-2xl border border-neutral-border bg-neutral-surface p-5 space-y-3 animate-pulse">
      <div className="h-5 w-32 rounded-full bg-neutral-border/70" />
      <div className="h-5 w-4/5 rounded bg-neutral-border" />
      <div className="space-y-1.5">
        <div className="h-3.5 w-full rounded bg-neutral-border/60" />
        <div className="h-3.5 w-11/12 rounded bg-neutral-border/60" />
        <div className="h-3.5 w-2/3 rounded bg-neutral-border/60" />
      </div>
      <div className="h-12 w-full rounded-xl bg-neutral-bg" />
    </div>
  );
}

export default function InsightsSection({
  insightsState,
  products = [],
  onRetry,
}) {
  const insights = insightsState.data;
  const items = Array.isArray(insights?.items) ? insights.items : [];

  return (
    <section aria-label="Ringkasan temuan dan saran bisnis" className="space-y-4">
      {/* Header Section (sesuai mockup Desktop & Mobile) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-primary text-brand-secondary shadow-2xs">
            <Lightbulb className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-heading-3 text-brand-secondary">
              Ringkasan Temuan &amp; Saran Bisnis Hari Ini
            </h2>
            <p className="text-label-caption text-text-muted">
              Evaluasi berkala pola konsumsi dan rekomendasi produksi harian
            </p>
          </div>
        </div>

        <span className="shrink-0 rounded-full border border-neutral-border bg-neutral-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-text-muted">
          AI SPK
        </span>
      </div>

      {/* State: Error */}
      {insightsState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-neutral-surface p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <AlertCircle
              className="h-4 w-4 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-body-medium font-semibold">
                Gagal memuat temuan bisnis
              </p>
              <p className="text-label-caption text-text-muted">
                {insightsState.error.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : insightsState.loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <InsightSkeleton />
          <InsightSkeleton />
          <InsightSkeleton />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-neutral-border bg-neutral-surface p-5 flex items-start gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <Info className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-body-medium font-semibold text-brand-secondary">
              Belum Ada Temuan Tersedia
            </p>
            <p className="text-body-regular text-text-muted">
              {insights?.note ||
                'Belum ada temuan untuk filter produk dan periode ini.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {items.map((item) => {
            const config =
              CATEGORY_CONFIG[item.category] || CATEGORY_CONFIG.lainnya;
            const CategoryIcon = config.icon;
            const productChips = Array.isArray(item.product_ids)
              ? item.product_ids
                  .map((id) => {
                    const matched =
                      products.find((prod) => prod.id === id) ||
                      getProductMeta(id);
                    if (!matched) {
                      return null;
                    }
                    const name = matched.name || '';
                    const shortName =
                      matched.shortName ||
                      getProductMeta(name)?.shortName ||
                      name;
                    return {
                      id,
                      label: shortName,
                      color: getProductColor(name),
                    };
                  })
                  .filter(Boolean)
              : [];

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] leading-4 font-semibold ${config.badgeClass}`}
                  >
                    <CategoryIcon
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{config.label}</span>
                  </span>

                  <h3 className="font-display text-[16px] leading-[22px] font-bold text-brand-secondary">
                    {item.title}
                  </h3>

                  <p className="text-[13px] leading-[20px] text-text-muted">
                    {item.description}
                  </p>
                </div>

                <div className="rounded-xl border border-neutral-border/70 bg-neutral-bg px-3.5 py-2.5 space-y-1">
                  <p className="text-[10px] leading-3.5 font-bold uppercase tracking-wider text-text-muted">
                    PERIODE TEMUAN
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-[12px] leading-4 font-semibold text-brand-secondary">
                      {formatCompactDateRange(
                        item.period_start,
                        item.period_end,
                      )}
                    </p>
                    {productChips.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {productChips.map((chip) => (
                          <span
                            key={chip.id}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted"
                          >
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: chip.color }}
                              aria-hidden="true"
                            />
                            <span>{chip.label}</span>
                          </span>
                        ))}
                      </div>
                    )}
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
