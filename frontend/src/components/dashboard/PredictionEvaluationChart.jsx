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
import { AlertCircle, BarChart3, RefreshCw } from 'lucide-react';
import {
  formatChartAxisDate,
  formatDecimal,
  formatInteger,
  formatPercent,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

function EvaluationTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const row = payload[0]?.payload;
  if (!row) {
    return null;
  }

  return (
    <div className="rounded-xl bg-brand-secondary px-3.5 py-2.5 text-neutral-surface shadow-lg border border-brand-primary/25 min-w-[200px]">
      <p className="text-[11px] font-bold text-brand-primary mb-2">
        {formatShortDateWita(row.date)}
        {row.productLabel ? ` • ${row.productLabel}` : ''}
      </p>
      <div className="space-y-1 text-[11.5px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-brand-yellow-soft/80">Prediksi Permintaan</span>
          <strong className="font-semibold">
            {row.predicted_demand !== null
              ? `${formatDecimal(row.predicted_demand, 1)} pcs`
              : '—'}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-brand-yellow-soft/80">Rekomendasi AI</span>
          <strong className="font-semibold">
            {row.recommended_quantity !== null
              ? `${formatInteger(row.recommended_quantity)} pcs`
              : '—'}
          </strong>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-brand-yellow-soft/80">Penjualan Aktual</span>
          <strong className="font-bold text-brand-primary">
            {row.actual_sold !== null
              ? `${formatInteger(row.actual_sold)} pcs`
              : '—'}
          </strong>
        </div>
        {row.absolute_error !== null && (
          <div className="flex items-center justify-between gap-4 pt-1 border-t border-neutral-surface/15">
            <span className="text-brand-yellow-soft/80">Selisih Absolut</span>
            <strong className="font-semibold">
              {formatDecimal(row.absolute_error, 1)} pcs
            </strong>
          </div>
        )}
        {row.absolute_percentage_error !== null && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-brand-yellow-soft/80">Error Persentase</span>
            <strong className="font-semibold">
              {formatPercent(row.absolute_percentage_error)}
            </strong>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PredictionEvaluationChart({
  evaluationState,
  selectedProductId,
  onRetry,
}) {
  const { chartData, metrics, accuracyPercent, hasRows } = useMemo(() => {
    const rawMetrics = evaluationState.data?.metrics || {};
    const rows = Array.isArray(evaluationState.data?.rows)
      ? evaluationState.data.rows
      : [];

    const mae = toSafeNumber(rawMetrics.mae);
    const mapePercent = toSafeNumber(rawMetrics.mape_percent);
    const maeSampleCount = toSafeNumber(rawMetrics.mae_sample_count) ?? 0;
    const mapeSampleCount = toSafeNumber(rawMetrics.mape_sample_count) ?? 0;
    const zeroActualCount = toSafeNumber(rawMetrics.zero_actual_count) ?? 0;

    const accuracy =
      mapePercent !== null ? Math.max(0, Math.min(100, 100 - mapePercent)) : null;

    if (rows.length === 0) {
      return {
        chartData: [],
        metrics: {
          mae,
          mapePercent,
          maeSampleCount,
          mapeSampleCount,
          zeroActualCount,
        },
        accuracyPercent: accuracy,
        hasRows: false,
      };
    }

    // Jika Semua Produk dipilih, agregasikan berdasarkan target_date untuk tampilan grafik yang bersih
    if (!selectedProductId) {
      const grouped = new Map();

      for (const row of rows) {
        if (!row?.target_date) {
          continue;
        }
        if (!grouped.has(row.target_date)) {
          grouped.set(row.target_date, {
            date: row.target_date,
            predicted_demand: 0,
            hasPredicted: false,
            recommended_quantity: 0,
            hasRecommended: false,
            actual_sold: 0,
            hasActual: false,
            productCount: 0,
          });
        }

        const bucket = grouped.get(row.target_date);
        const predicted = toSafeNumber(row.predicted_demand);
        const recommended = toSafeNumber(row.recommended_quantity);
        const actual = toSafeNumber(row.actual_sold);

        if (predicted !== null) {
          bucket.predicted_demand += predicted;
          bucket.hasPredicted = true;
        }
        if (recommended !== null) {
          bucket.recommended_quantity += recommended;
          bucket.hasRecommended = true;
        }
        if (actual !== null) {
          bucket.actual_sold += actual;
          bucket.hasActual = true;
        }
        bucket.productCount += 1;
      }

      const sortedDates = Array.from(grouped.keys()).sort();
      const totalPoints = sortedDates.length;

      const aggregated = sortedDates.map((date) => {
        const b = grouped.get(date);
        const predictedVal = b.hasPredicted ? b.predicted_demand : null;
        const recommendedVal = b.hasRecommended ? b.recommended_quantity : null;
        const actualVal = b.hasActual ? b.actual_sold : null;
        const absErr =
          predictedVal !== null && actualVal !== null
            ? Math.abs(predictedVal - actualVal)
            : null;
        const ape =
          absErr !== null && actualVal > 0 ? (absErr / actualVal) * 100 : null;

        return {
          date,
          axisLabel: formatChartAxisDate(date, totalPoints),
          productLabel: `${b.productCount} produk`,
          predicted_demand: predictedVal,
          recommended_quantity: recommendedVal,
          actual_sold: actualVal,
          absolute_error: absErr,
          absolute_percentage_error: ape,
        };
      });

      return {
        chartData: aggregated,
        metrics: {
          mae,
          mapePercent,
          maeSampleCount,
          mapeSampleCount,
          zeroActualCount,
        },
        accuracyPercent: accuracy,
        hasRows: aggregated.length > 0,
      };
    }

    const sortedRows = [...rows].sort((a, b) =>
      String(a.target_date).localeCompare(String(b.target_date)),
    );
    const totalPoints = sortedRows.length;

    const singleProductData = sortedRows.map((row) => ({
      date: row.target_date,
      axisLabel: formatChartAxisDate(row.target_date, totalPoints),
      productLabel: row.product_name || '',
      predicted_demand: toSafeNumber(row.predicted_demand),
      recommended_quantity: toSafeNumber(row.recommended_quantity),
      actual_sold: toSafeNumber(row.actual_sold),
      absolute_error: toSafeNumber(row.absolute_error),
      absolute_percentage_error: toSafeNumber(row.absolute_percentage_error),
    }));

    return {
      chartData: singleProductData,
      metrics: {
        mae,
        mapePercent,
        maeSampleCount,
        mapeSampleCount,
        zeroActualCount,
      },
      accuracyPercent: accuracy,
      hasRows: singleProductData.length > 0,
    };
  }, [evaluationState.data, selectedProductId]);

  const hasMetrics =
    metrics.mae !== null || metrics.mapePercent !== null;

  return (
    <section
      aria-label="Evaluasi prediksi versus penjualan aktual"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs flex flex-col justify-between gap-4"
    >
      {/* Header Kartu */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-heading-2 text-brand-secondary">
              Prediksi vs Penjualan Aktual
            </h2>
            <p className="text-label-caption text-text-muted">
              Kesesuaian rekomendasi SPK dengan data penjualan tercatat
            </p>
          </div>

          <span className="shrink-0 rounded-full bg-brand-yellow-soft px-3 py-1 text-[11px] font-bold text-brand-secondary">
            {accuracyPercent !== null
              ? `Akurasi ${formatDecimal(accuracyPercent, 1)}%`
              : 'Belum dievaluasi'}
          </span>
        </div>

        {/* Legend & Metrik Ringkas MAE / MAPE */}
        {!evaluationState.loading && !evaluationState.error && hasRows && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-medium text-text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-4 border-t-2 border-dashed border-brand-secondary"
                  aria-hidden="true"
                />
                <span>Rekomendasi AI</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block w-4 border-t-[3px] border-brand-primary"
                  aria-hidden="true"
                />
                <span>Penjualan Aktual</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-lg bg-neutral-bg border border-neutral-border px-2 py-0.5 font-semibold text-brand-secondary">
                MAE: {metrics.mae !== null ? `${formatDecimal(metrics.mae, 1)} pcs` : '—'}
              </span>
              <span className="rounded-lg bg-neutral-bg border border-neutral-border px-2 py-0.5 font-semibold text-brand-secondary">
                MAPE: {formatPercent(metrics.mapePercent)}
              </span>
              <span className="rounded-lg bg-neutral-bg border border-neutral-border px-2 py-0.5 text-text-muted">
                {formatInteger(metrics.maeSampleCount)} sampel
              </span>
            </div>
          </div>
        )}
      </div>

      {/* State: Error */}
      {evaluationState.error ? (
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
              {evaluationState.error.message}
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
      ) : evaluationState.loading ? (
        <div className="h-[230px] w-full rounded-2xl bg-neutral-bg animate-pulse" />
      ) : !hasRows || !hasMetrics ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-bg/60 py-8 px-4 text-center space-y-2.5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-body-medium font-semibold text-brand-secondary">
            Belum ada data evaluasi prediksi
          </p>
          <p className="text-label-caption text-text-muted max-w-sm mx-auto">
            Evaluasi akurasi (MAE &amp; MAPE) akan muncul otomatis setelah ada
            prediksi yang selesai dan penjualan aktual pada tanggal target
            tersebut telah dicatat.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Link
              to="/prediksi"
              className="rounded-xl bg-brand-secondary px-3.5 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
            >
              Buat Prediksi
            </Link>
            <Link
              to="/data-penjualan"
              className="rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft"
            >
              Input Penjualan
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="h-[210px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 12, left: -14, bottom: 4 }}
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
                  minTickGap={14}
                />
                <YAxis
                  tick={{ fill: '#6B5E57', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<EvaluationTooltip />} />
                <Line
                  type="monotone"
                  dataKey="recommended_quantity"
                  name="Rekomendasi AI"
                  stroke="#3D1200"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  connectNulls={false}
                  dot={{ r: 3.5, fill: '#3D1200', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, fill: '#3D1200', stroke: '#FFC700', strokeWidth: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="actual_sold"
                  name="Penjualan Aktual"
                  stroke="#FFC700"
                  strokeWidth={3}
                  connectNulls={false}
                  dot={{ r: 4, fill: '#FFC700', stroke: '#3D1200', strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: '#FFC700', stroke: '#3D1200', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Catatan Evaluasi (sesuai mockup Desktop) */}
          <div className="rounded-xl border border-neutral-border/70 bg-neutral-bg px-4 py-3 text-[12px] leading-[18px] text-text-muted">
            <strong className="font-semibold text-brand-secondary">
              Catatan Evaluasi:{' '}
            </strong>
            {metrics.mae !== null
              ? `Deviasi rata-rata (MAE) sebesar ±${formatDecimal(metrics.mae, 1)} pcs dari ${formatInteger(metrics.maeSampleCount)} sampel`
              : `Evaluasi dihitung dari ${formatInteger(metrics.maeSampleCount)} sampel`}
            {metrics.mapePercent !== null
              ? ` dengan MAPE ${formatPercent(metrics.mapePercent)} (akurasi ${formatDecimal(accuracyPercent, 1)}%).`
              : '.'}
            {metrics.zeroActualCount > 0 &&
              ` Terdapat ${formatInteger(metrics.zeroActualCount)} hari dengan penjualan aktual 0 pcs yang dikecualikan dari perhitungan MAPE.`}
          </div>
        </>
      )}
    </section>
  );
}
