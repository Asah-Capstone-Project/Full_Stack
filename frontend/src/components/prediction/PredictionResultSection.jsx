import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileText,
  History,
  Info,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductColor } from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatCompactDateRange,
  formatDateTimeWita,
  formatDecimal,
  formatFullDateWita,
  formatInteger,
  toSafeNumber,
} from '../../utils/formatters';

function PredictionCardSkeleton() {
  return (
    <div className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-5 w-32 rounded bg-neutral-border" />
        <div className="h-5 w-12 rounded-full bg-neutral-border/70" />
      </div>
      <div className="space-y-1.5">
        <div className="h-3 w-28 rounded bg-neutral-border/70" />
        <div className="h-10 w-28 rounded bg-neutral-border" />
      </div>
      <div className="h-20 w-full rounded-xl bg-neutral-bg" />
    </div>
  );
}

export default function PredictionResultSection({
  latestState,
  isFreshResult,
  isBusy,
  onRetryLoadLatest,
  onRequestPrediction,
}) {
  const prediction = latestState.data;

  // Loading awal dari database
  if (latestState.loading && !prediction) {
    return (
      <section aria-label="Memuat rekomendasi terakhir" className="space-y-5">
        <div className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 animate-pulse space-y-3">
          <div className="h-5 w-52 rounded bg-neutral-border" />
          <div className="flex flex-wrap gap-2">
            <div className="h-6 w-40 rounded-full bg-neutral-bg" />
            <div className="h-6 w-36 rounded-full bg-neutral-bg" />
            <div className="h-6 w-28 rounded-full bg-neutral-bg" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <PredictionCardSkeleton />
          <PredictionCardSkeleton />
          <PredictionCardSkeleton />
        </div>
        <div className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 h-28 animate-pulse" />
      </section>
    );
  }

  // Error saat memuat prediksi terakhir dari DB (ketika belum ada data tampil)
  if (latestState.error && !prediction) {
    return (
      <section
        role="alert"
        className="rounded-[24px] border border-brand-accent/25 bg-neutral-surface p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-2xs"
      >
        <div className="flex items-start gap-3 text-brand-accent">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-heading-3 text-brand-accent">
              Gagal memuat rekomendasi terakhir
            </h2>
            <p className="text-body-regular text-text-muted">
              {latestState.error.message}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRetryLoadLatest}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2.5 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Coba Lagi</span>
        </button>
      </section>
    );
  }

  // Empty State: belum pernah ada prediksi sukses
  if (!prediction) {
    return (
      <section className="rounded-[24px] border border-dashed border-neutral-border bg-neutral-surface p-8 md:p-10 text-center space-y-4 shadow-2xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-yellow-soft text-brand-secondary">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-heading-2 text-brand-secondary">
            Belum Ada Rekomendasi Produksi Tersimpan
          </h2>
          <p className="text-body-regular text-text-muted">
            Tekan tombol di bawah untuk menjalankan prediksi produksi pertama
            bagi Banana Strudel, Banana Nugget, dan Banana Cake berdasarkan data
            penjualan tercatat.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onRequestPrediction}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 py-3 text-body-medium font-semibold text-neutral-surface hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <Sparkles
              className="h-4 w-4 text-brand-primary"
              aria-hidden="true"
            />
            <span>Minta Prediksi Besok</span>
          </button>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-4 py-3 text-body-medium font-semibold text-brand-secondary hover:bg-brand-yellow-soft"
          >
            <Database className="h-4 w-4" aria-hidden="true" />
            <span>Cek Data Penjualan</span>
          </Link>
        </div>
      </section>
    );
  }

  const items = Array.isArray(prediction.items) ? prediction.items : [];
  const totalRecommended = items.reduce(
    (sum, item) => sum + (toSafeNumber(item.recommended_quantity) ?? 0),
    0,
  );
  const explanation = prediction.explanation;
  const isFallbackExplanation = explanation?.source === 'fallback';
  const fallbackReasonText =
    explanation?.error_code && ERROR_MESSAGES[explanation.error_code]
      ? ERROR_MESSAGES[explanation.error_code]
      : 'Ringkasan disusun otomatis dari angka prediksi karena penjelasan AI sedang tidak tersedia.';

  const dataQuality =
    prediction.data_quality && typeof prediction.data_quality === 'object'
      ? prediction.data_quality
      : null;
  const inferredZeroEntries =
    toSafeNumber(dataQuality?.inferred_zero_entries) ?? 0;
  const observedEntries = toSafeNumber(dataQuality?.observed_entries);
  const isNotOperationallyReady = Boolean(
    dataQuality &&
      (dataQuality.operational_ready === false ||
        dataQuality.data_fresh === false),
  );
  const qualityNote =
    dataQuality?.note && dataQuality.note !== prediction.note
      ? dataQuality.note
      : null;
  const combinedNote = prediction.note || qualityNote;

  return (
    <section
      aria-label="Hasil rekomendasi produksi terakhir"
      className="space-y-5"
    >
      {/* Kartu Header Hasil & Metadata Versi */}
      <div className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                  isFreshResult
                    ? 'bg-brand-primary text-brand-secondary'
                    : 'bg-brand-yellow-soft text-brand-secondary'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isFreshResult
                    ? 'Prediksi Baru Berhasil Dibuat'
                    : 'Rekomendasi Tersimpan Terakhir'}
                </span>
              </span>
              {prediction.data_age_days !== null &&
                prediction.data_age_days !== undefined && (
                  <span className="rounded-full border border-neutral-border bg-neutral-bg px-2.5 py-1 text-[11px] font-medium text-text-muted">
                    Umur data: {formatInteger(prediction.data_age_days)} hari
                  </span>
                )}
              {isNotOperationallyReady && (
                <span className="rounded-full border border-brand-primary bg-brand-yellow-soft px-2.5 py-1 text-[11px] font-semibold text-brand-secondary">
                  Data historis (belum segar)
                </span>
              )}
              {inferredZeroEntries > 0 && (
                <span
                  title={
                    observedEntries !== null
                      ? `Observasi aktual: ${formatInteger(observedEntries)} baris, nol asumsi DS: ${formatInteger(inferredZeroEntries)} baris`
                      : undefined
                  }
                  className="rounded-full border border-neutral-border bg-neutral-bg px-2.5 py-1 text-[11px] font-medium text-text-muted"
                >
                  {formatInteger(inferredZeroEntries)} nol asumsi DS
                </span>
              )}
            </div>

            <h2 className="text-heading-2 text-brand-secondary pt-0.5">
              Target Produksi: {formatFullDateWita(prediction.target_date)}
            </h2>
          </div>

          <div className="rounded-2xl border border-brand-primary/50 bg-brand-yellow-soft/60 px-4 py-2.5 text-left md:text-right shrink-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-text-muted">
              TOTAL REKOMENDASI
            </p>
            <p className="font-display text-[22px] leading-[28px] font-bold text-brand-secondary">
              {formatInteger(totalRecommended)}{' '}
              <span className="text-label-caption font-semibold text-text-muted">
                pcs
              </span>
            </p>
          </div>
        </div>

        {/* Metadata Chips (Rentang Historis, Waktu Selesai, Versi Model & Aturan) */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-neutral-border/70 text-[11.5px] text-text-muted">
          {prediction.history_start_date && prediction.history_end_date && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-bg border border-neutral-border/70 px-2.5 py-1">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-brand-secondary" aria-hidden="true" />
              <span>
                Data historis:{' '}
                <strong className="font-semibold text-brand-secondary">
                  {formatCompactDateRange(
                    prediction.history_start_date,
                    prediction.history_end_date,
                  )}
                </strong>
              </span>
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-bg border border-neutral-border/70 px-2.5 py-1">
            <Clock className="h-3.5 w-3.5 shrink-0 text-brand-secondary" aria-hidden="true" />
            <span>
              Diproses:{' '}
              <strong className="font-semibold text-brand-secondary">
                {formatDateTimeWita(
                  prediction.completed_at || prediction.created_at,
                )}
              </strong>
            </span>
          </span>

          {prediction.model_version && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-bg border border-neutral-border/70 px-2.5 py-1 font-mono text-[11px]">
              <Cpu className="h-3.5 w-3.5 shrink-0 text-brand-secondary" aria-hidden="true" />
              <span>Model: {prediction.model_version}</span>
            </span>
          )}

          {prediction.recommendation_rule_version && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-bg border border-neutral-border/70 px-2.5 py-1 font-mono text-[11px]">
              <span>Aturan: {prediction.recommendation_rule_version}</span>
            </span>
          )}
        </div>

        {/* Catatan Riwayat Lama / Kualitas Data (v1.4 note atau data_quality.note) */}
        {combinedNote && (
          <div className="flex items-start gap-2 rounded-xl border border-brand-primary/60 bg-brand-yellow-soft/75 px-3.5 py-2.5 text-[12px] leading-5 text-brand-secondary">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{combinedNote}</span>
          </div>
        )}
      </div>

      {/* Kartu Rekomendasi per Produk */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {items.map((item) => {
          const meta = getProductMeta(item.product_name || item.product_id);
          const accentColor = getProductColor(item.product_name);
          const unit = item.unit_label || meta?.unit_label || 'pcs';
          const recommended = toSafeNumber(item.recommended_quantity);
          const demand = toSafeNumber(item.predicted_demand);
          const lower = toSafeNumber(item.predicted_lower);
          const upper = toSafeNumber(item.predicted_upper);
          const hasInterval = lower !== null || upper !== null;
          const bufferDiff =
            recommended !== null && demand !== null
              ? recommended - demand
              : null;

          return (
            <article
              key={item.product_id || item.product_name}
              className="relative overflow-hidden rounded-[24px] border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex flex-col justify-between gap-4"
            >
              {/* Aksen Garis Atas Produk */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1.5"
                style={{ backgroundColor: accentColor }}
              />

              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    />
                    <h3 className="text-heading-3 text-brand-secondary truncate">
                      {item.product_name}
                    </h3>
                  </div>
                  <span className="rounded-full bg-neutral-bg border border-neutral-border px-2.5 py-0.5 text-[11px] font-semibold text-text-muted shrink-0">
                    {unit}
                  </span>
                </div>

                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-text-muted">
                    REKOMENDASI PRODUKSI
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-display-metric text-brand-secondary">
                      {recommended !== null ? formatInteger(recommended) : '—'}
                    </span>
                    <span className="text-body-medium font-semibold text-text-muted">
                      {unit}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detail Metrik Permintaan & Rentang Bawah/Atas (bila tersedia) */}
              <div className="rounded-2xl border border-neutral-border/70 bg-neutral-bg p-3.5 space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-muted">Estimasi Permintaan</span>
                  <strong className="font-semibold text-brand-secondary">
                    {demand !== null
                      ? `${formatDecimal(demand, 1)} ${unit}`
                      : '—'}
                  </strong>
                </div>

                {bufferDiff !== null && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-text-muted">Penyesuaian Buffer</span>
                    <span className="font-semibold text-text-primary">
                      {bufferDiff >= 0 ? '+' : ''}
                      {formatDecimal(bufferDiff, 1)} {unit}
                    </span>
                  </div>
                )}

                {hasInterval && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-border/70">
                    <span className="text-text-muted">Rentang Prediksi</span>
                    <strong className="font-semibold text-brand-secondary">
                      {lower !== null ? formatDecimal(lower, 1) : '—'} –{' '}
                      {upper !== null ? formatDecimal(upper, 1) : '—'} {unit}
                    </strong>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Kotak Penjelasan AI vs Fallback Otomatis (fallback BUKAN error) */}
      {explanation?.text && (
        <article
          aria-label="Ringkasan penjelasan rekomendasi"
          className={`rounded-[24px] border p-5 md:p-6 space-y-3 ${
            isFallbackExplanation
              ? 'border-neutral-border bg-neutral-surface'
              : 'border-brand-primary/65 bg-brand-yellow-soft/45'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  isFallbackExplanation
                    ? 'bg-neutral-bg text-brand-secondary border border-neutral-border'
                    : 'bg-brand-primary text-brand-secondary'
                }`}
                aria-hidden="true"
              >
                {isFallbackExplanation ? (
                  <FileText className="h-4 w-4" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
              </span>
              <h3 className="text-heading-3 text-brand-secondary">
                {isFallbackExplanation
                  ? 'Ringkasan Rekomendasi Otomatis'
                  : 'Penjelasan & Analisis AI'}
              </h3>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                isFallbackExplanation
                  ? 'border border-neutral-border bg-neutral-bg text-text-muted'
                  : 'bg-brand-secondary text-brand-yellow-soft'
              }`}
            >
              {isFallbackExplanation ? 'Ringkasan Cadangan' : 'Dibuat oleh AI'}
            </span>
          </div>

          <p className="text-body-regular text-[14px] leading-[23px] text-text-primary whitespace-pre-line">
            {explanation.text}
          </p>

          {isFallbackExplanation && (
            <p className="text-[11.5px] leading-4 text-text-muted flex items-start gap-1.5 pt-1">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{fallbackReasonText}</span>
            </p>
          )}
        </article>
      )}

      {/* Baris Navigasi Sekunder Bawah */}
      <div className="rounded-2xl border border-neutral-border bg-neutral-surface px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-label-caption text-text-muted">
          Ingin meninjau prediksi hari sebelumnya atau memperbarui catatan
          penjualan?
        </p>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/riwayat"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lihat Riwayat</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catat Penjualan</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
