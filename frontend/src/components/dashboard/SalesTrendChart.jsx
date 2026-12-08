import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, RefreshCw, TrendingUp } from 'lucide-react';
import {
  getProductColor,
  sortProductsByDisplayOrder,
} from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatChartAxisDate,
  formatInteger,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

function SalesTrendTooltip({ active, payload, seriesList }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0]?.payload;
  if (!row) {
    return null;
  }

  const entries = seriesList.map((series) => ({
    ...series,
    sold: toSafeNumber(row[series.product_id]),
    produced: toSafeNumber(row[`produced_${series.product_id}`]),
  }));

  const hasAnyValue = entries.some((entry) => entry.sold !== null);
  const dayTotal = entries.reduce(
    (sum, entry) => sum + (entry.sold ?? 0),
    0,
  );

  return (
    <div className="rounded-xl bg-brand-secondary px-3.5 py-2.5 text-neutral-surface shadow-lg border border-brand-primary/25 min-w-[190px] max-w-[260px]">
      <p className="text-[11px] font-bold text-brand-primary mb-2">
        {formatShortDateWita(row.date)}
      </p>

      <div className="space-y-1.5">
        {entries.map((entry) => (
          <div
            key={entry.product_id}
            className="flex items-start justify-between gap-3 text-[11.5px]"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span
                className="h-2 w-2 rounded-full shrink-0 ring-1 ring-neutral-surface/40"
                style={{ backgroundColor: entry.color }}
                aria-hidden="true"
              />
              <span className="truncate text-brand-yellow-soft/90">
                {entry.shortName}
              </span>
            </span>
            <span className="text-right shrink-0">
              <strong className="font-semibold text-neutral-surface">
                {entry.sold !== null ? `${formatInteger(entry.sold)} pcs` : '—'}
              </strong>
              {entry.produced !== null && (
                <span className="block text-[10px] text-brand-yellow-soft/70">
                  Prod: {formatInteger(entry.produced)} pcs
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      {hasAnyValue && seriesList.length > 1 && (
        <div className="mt-2 pt-2 border-t border-neutral-surface/15 flex items-center justify-between text-[11.5px]">
          <span className="text-brand-yellow-soft/80">Total Hari</span>
          <strong className="font-bold text-brand-primary">
            {formatInteger(dayTotal)} pcs
          </strong>
        </div>
      )}
    </div>
  );
}

export default function SalesTrendChart({
  trendState,
  periodLabel,
  onRetry,
}) {
  const { chartData, seriesList, stats, hasAnyPoint } = useMemo(() => {
    const rawSeries = Array.isArray(trendState.data?.series)
      ? trendState.data.series
      : [];

    const normalizedSeries = sortProductsByDisplayOrder(rawSeries).map(
      (series) => {
        const meta = getProductMeta(series.product_name || series.product_id);
        return {
          product_id: series.product_id,
          product_name: series.product_name,
          shortName: meta?.shortName || series.product_name,
          color: getProductColor(series.product_name || meta?.name),
          points: Array.isArray(series.points) ? series.points : [],
        };
      },
    );

    const byDate = new Map();
    for (const series of normalizedSeries) {
      for (const point of series.points) {
        if (!point?.date) {
          continue;
        }
        if (!byDate.has(point.date)) {
          byDate.set(point.date, { date: point.date });
        }
        const entry = byDate.get(point.date);
        entry[series.product_id] = toSafeNumber(point.quantity_sold);
        entry[`produced_${series.product_id}`] = toSafeNumber(
          point.quantity_produced,
        );
      }
    }

    const sortedDates = Array.from(byDate.keys()).sort();
    const totalPoints = sortedDates.length;

    const mergedRows = sortedDates.map((date) => ({
      ...byDate.get(date),
      axisLabel: formatChartAxisDate(date, totalPoints),
    }));

    let daysWithData = 0;
    let totalAcrossDays = 0;
    let peakDay = null;

    for (const row of mergedRows) {
      let daySum = 0;
      let rowHasValue = false;

      for (const series of normalizedSeries) {
        const val = row[series.product_id];
        if (val !== null && val !== undefined) {
          daySum += val;
          rowHasValue = true;
        }
      }

      if (rowHasValue) {
        daysWithData += 1;
        totalAcrossDays += daySum;
        if (!peakDay || daySum > peakDay.total) {
          peakDay = {
            date: row.date,
            label: formatShortDateWita(row.date),
            total: daySum,
          };
        }
      }
    }

    const averageDaily =
      daysWithData > 0 ? Math.round(totalAcrossDays / daysWithData) : null;

    return {
      chartData: mergedRows,
      seriesList: normalizedSeries,
      stats: {
        averageDaily,
        peakDay,
      },
      hasAnyPoint: daysWithData > 0,
    };
  }, [trendState.data]);

  return (
    <section
      aria-label="Grafik tren penjualan per produk"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs space-y-5"
    >
      {/* Header Grafik */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="space-y-1">
          <p className="text-[10.5px] leading-4 font-bold uppercase tracking-[0.14em] text-text-muted">
            DINAMIKA PENJUALAN DAPUR
          </p>
          <h2 className="text-heading-2 text-brand-secondary">
            Tren Penjualan per Produk{' '}
            <span className="font-normal text-text-muted text-[16px]">
              ({periodLabel})
            </span>
          </h2>
          <p className="text-label-caption text-text-muted">
            Pantau dinamika harian untuk produk unggulan Bananettes (celah garis
            menandakan tanggal tanpa catatan)
          </p>
        </div>

        {/* Legend Produk */}
        {seriesList.length > 0 && (
          <div className="inline-flex flex-wrap items-center gap-3 self-start rounded-full border border-neutral-border bg-neutral-bg px-3.5 py-1.5">
            {seriesList.map((series) => (
              <span
                key={series.product_id}
                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-secondary"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: series.color }}
                  aria-hidden="true"
                />
                <span>{series.product_name}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* State: Error */}
      {trendState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-brand-accent/5 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <AlertCircle
              className="h-4 w-4 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-body-medium font-semibold">
                Gagal memuat grafik tren penjualan
              </p>
              <p className="text-label-caption text-text-muted">
                {trendState.error.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : trendState.loading ? (
        <div className="h-[260px] md:h-[290px] w-full rounded-2xl bg-neutral-bg animate-pulse" />
      ) : !hasAnyPoint ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-bg/60 py-10 px-5 text-center space-y-2.5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-body-medium font-semibold text-brand-secondary">
            Belum ada catatan penjualan pada periode terpilih
          </p>
          <p className="text-label-caption text-text-muted max-w-md mx-auto">
            Tambahkan data penjualan harian agar grafik tren penjualan per
            produk dapat ditampilkan.
          </p>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center justify-center rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
          >
            Ke Halaman Data Penjualan
          </Link>
        </div>
      ) : (
        <>
          <div className="h-[260px] md:h-[290px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#E6E2DC"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: '#6B5E57', fontSize: 11 }}
                  axisLine={{ stroke: '#E6E2DC' }}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fill: '#6B5E57', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  content={<SalesTrendTooltip seriesList={seriesList} />}
                  cursor={{
                    stroke: '#3D1200',
                    strokeWidth: 1,
                    strokeDasharray: '4 4',
                  }}
                />
                {seriesList.map((series) => (
                  <Line
                    key={series.product_id}
                    type="monotone"
                    dataKey={series.product_id}
                    name={series.product_name}
                    stroke={series.color}
                    strokeWidth={2.5}
                    connectNulls={false}
                    dot={{
                      r: 4,
                      fill: series.color,
                      stroke: '#FFFFFF',
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 6,
                      fill: series.color,
                      stroke: '#3D1200',
                      strokeWidth: 2,
                    }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Footer Ringkasan Rata-rata & Hari Puncak (sesuai mockup Desktop) */}
          <div className="rounded-xl border border-neutral-border/70 bg-neutral-bg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-[12px] text-text-muted">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className="h-2 w-2 rounded-full bg-brand-secondary shrink-0"
                aria-hidden="true"
              />
              <span>
                Rata-rata penjualan harian:{' '}
                <strong className="font-semibold text-brand-secondary">
                  {stats.averageDaily !== null
                    ? `${formatInteger(stats.averageDaily)} pcs`
                    : '—'}
                </strong>
              </span>
              {stats.peakDay && (
                <>
                  <span aria-hidden="true">•</span>
                  <span>
                    Hari penjualan tertinggi:{' '}
                    <strong className="font-semibold text-brand-secondary">
                      {stats.peakDay.label} ({formatInteger(stats.peakDay.total)}{' '}
                      pcs)
                    </strong>
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] shrink-0">
              Berdasarkan data penjualan tercatat
            </span>
          </div>
        </>
      )}
    </section>
  );
}
