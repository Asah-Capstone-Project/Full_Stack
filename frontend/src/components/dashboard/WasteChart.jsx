import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, RefreshCw, Trash2 } from 'lucide-react';
import {
  formatChartAxisDate,
  formatDecimal,
  formatInteger,
  formatPercent,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

const HIGH_WASTE_RATE_THRESHOLD = 5;
const HIGH_WASTE_PCS_THRESHOLD = 10;

function WasteTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0]?.payload;
  if (!row) {
    return null;
  }

  return (
    <div className="rounded-xl bg-brand-secondary px-3.5 py-2.5 text-neutral-surface shadow-lg border border-brand-primary/25 min-w-[180px]">
      <p className="text-[11px] font-bold text-brand-primary mb-2">
        {formatShortDateWita(row.date)}
      </p>
      <div className="space-y-1 text-[11.5px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-brand-yellow-soft/80">Total Produksi</span>
          <strong className="font-semibold">
            {row.total_produced !== null
              ? `${formatInteger(row.total_produced)} pcs`
              : '—'}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-brand-yellow-soft/80">Sisa (Waste)</span>
          <strong className="font-semibold">
            {row.total_waste !== null
              ? `${formatInteger(row.total_waste)} pcs`
              : '—'}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-neutral-surface/15">
          <span className="text-brand-yellow-soft/80">Rasio Sisa</span>
          <strong className="font-bold text-brand-primary">
            {formatPercent(row.waste_rate_percent)}
          </strong>
        </div>
      </div>
    </div>
  );
}

export default function WasteChart({ wasteState, onRetry }) {
  const { chartData, avgWaste, avgWasteRate, peakSpike, hasAnyWasteData } =
    useMemo(() => {
      const points = Array.isArray(wasteState.data?.points)
        ? wasteState.data.points
        : [];
      const totalPoints = points.length;

      const parsedPoints = points.map((point) => {
        const totalProduced = toSafeNumber(point.total_produced);
        const totalWaste = toSafeNumber(point.total_waste);
        const wasteRate = toSafeNumber(point.waste_rate_percent);

        const isHigh =
          (wasteRate !== null && wasteRate > HIGH_WASTE_RATE_THRESHOLD) ||
          (totalWaste !== null && totalWaste >= HIGH_WASTE_PCS_THRESHOLD);

        return {
          date: point.date,
          axisLabel: formatChartAxisDate(point.date, totalPoints),
          total_produced: totalProduced,
          total_waste: totalWaste,
          waste_rate_percent: wasteRate,
          isHigh,
        };
      });

      const validWastePoints = parsedPoints.filter(
        (pt) => pt.total_waste !== null,
      );
      const validRatePoints = parsedPoints.filter(
        (pt) => pt.waste_rate_percent !== null,
      );

      const sumWaste = validWastePoints.reduce(
        (acc, pt) => acc + pt.total_waste,
        0,
      );
      const sumRate = validRatePoints.reduce(
        (acc, pt) => acc + pt.waste_rate_percent,
        0,
      );
      const highest = validWastePoints.reduce(
        (best, pt) =>
          !best || pt.total_waste > best.total_waste ? pt : best,
        null,
      );

      const average =
        validWastePoints.length > 0 ? sumWaste / validWastePoints.length : null;
      const averageRate =
        validRatePoints.length > 0 ? sumRate / validRatePoints.length : null;

      // Tandai lonjakan tertinggi jika belum ada yang melewati batas absolut namun jauh di atas rata-rata
      const enrichedPoints = parsedPoints.map((pt) => ({
        ...pt,
        isHighlighted:
          pt.isHigh ||
          (average !== null &&
            pt.total_waste !== null &&
            pt.total_waste > 0 &&
            highest &&
            pt.date === highest.date &&
            pt.total_waste > average * 1.5),
      }));

      const flaggedSpike =
        enrichedPoints.find((pt) => pt.isHighlighted && pt.date === highest?.date) ||
        null;

      return {
        chartData: enrichedPoints,
        avgWaste: average,
        avgWasteRate: averageRate,
        peakSpike: flaggedSpike,
        hasAnyWasteData: validWastePoints.length > 0,
      };
    }, [wasteState.data]);

  const isEfficient =
    avgWasteRate !== null
      ? avgWasteRate <= HIGH_WASTE_RATE_THRESHOLD
      : avgWaste !== null && avgWaste < HIGH_WASTE_PCS_THRESHOLD;

  return (
    <section
      aria-label="Grafik sisa produk atau waste harian"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs flex flex-col justify-between gap-4"
    >
      {/* Header Kartu */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-heading-2 text-brand-secondary">
            Sisa Produk (Waste) Harian
          </h2>
          <p className="text-label-caption text-text-muted">
            Jumlah produk tidak terjual per hari (target rasio ≤ 5%)
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
            peakSpike
              ? 'bg-brand-accent/10 text-brand-accent'
              : 'border border-neutral-border bg-neutral-bg text-text-muted'
          }`}
        >
          {peakSpike
            ? `Puncak: ${formatInteger(peakSpike.total_waste)} pcs`
            : `Target: < ${HIGH_WASTE_PCS_THRESHOLD} pcs/hari`}
        </span>
      </div>

      {/* State: Error */}
      {wasteState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-brand-accent/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2 text-brand-accent">
            <AlertCircle
              className="h-4 w-4 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p className="text-label-caption font-medium">
              {wasteState.error.message}
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-surface px-3 py-1.5 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : wasteState.loading ? (
        <div className="h-[230px] w-full rounded-2xl bg-neutral-bg animate-pulse" />
      ) : !hasAnyWasteData ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-bg/60 py-10 px-4 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <Trash2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-body-medium font-semibold text-brand-secondary">
            Data sisa produksi belum tersedia
          </p>
          <p className="text-label-caption text-text-muted max-w-sm mx-auto">
            Sisa produk harian dihitung otomatis bila jumlah produksi dicatat
            lengkap pada data penjualan harian.
          </p>
        </div>
      ) : (
        <>
          <div className="h-[230px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 16, right: 10, left: -16, bottom: 4 }}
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
                  minTickGap={12}
                />
                <YAxis
                  tick={{ fill: '#6B5E57', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  content={<WasteTooltip />}
                  cursor={{ fill: '#FFF6D6', opacity: 0.45 }}
                />
                <ReferenceLine
                  y={HIGH_WASTE_PCS_THRESHOLD}
                  stroke="#BC0A0F"
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
                />
                <Bar
                  dataKey="total_waste"
                  name="Sisa Produk"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={36}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.date}
                      fill={entry.isHighlighted ? '#BC0A0F' : '#FFC700'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Footer Rata-rata Waste Harian */}
          <div className="rounded-xl border border-neutral-border/70 bg-neutral-bg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-text-muted">
              <CheckCircle2
                className={`h-3.5 w-3.5 shrink-0 ${
                  isEfficient ? 'text-brand-secondary' : 'text-brand-accent'
                }`}
                aria-hidden="true"
              />
              <span>
                Rata-rata Waste:{' '}
                <strong className="font-semibold text-brand-secondary">
                  {avgWaste !== null ? `${formatDecimal(avgWaste, 1)} pcs/hari` : '—'}
                </strong>
              </span>
            </span>

            <span
              className={`font-semibold ${
                isEfficient ? 'text-brand-secondary' : 'text-brand-accent'
              }`}
            >
              {isEfficient ? 'Sangat Efisien' : 'Perlu Perhatian'}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
