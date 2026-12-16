import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  getProductColor,
  sortProductsByDisplayOrder,
} from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatCompactDateRange,
  formatDateTimeWita,
  formatDecimal,
  formatFullDateWita,
  formatInteger,
  toSafeNumber,
} from '../../utils/formatters';
import {
  getStatusLakuConfig,
  parsePeluangLakuPercent,
} from '../../utils/predictionFormat';

function isNoteDuplicateOfExplanation(note, explanationText) {
  const cleanNote = String(note ?? '')
    .trim()
    .toLowerCase();
  const cleanExplanation = String(explanationText ?? '')
    .trim()
    .toLowerCase();
  if (!cleanNote || !cleanExplanation) {
    return false;
  }
  return (
    cleanExplanation.includes(cleanNote) || cleanNote.includes(cleanExplanation)
  );
}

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
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-heading-2 text-brand-secondary">
            Belum Ada Rekomendasi Tersimpan
          </h2>
          <p className="text-body-regular text-text-muted">
            Jalankan prediksi pertama berdasarkan data penjualan tercatat.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onRequestPrediction}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 py-3 text-body-medium font-semibold text-neutral-surface hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            <span>Minta Prediksi Besok</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center justify-center rounded-xl border border-neutral-border bg-neutral-bg px-4 py-3 text-body-medium font-semibold text-brand-secondary hover:bg-brand-yellow-soft"
          >
            Cek Data Penjualan
          </Link>
        </div>
      </section>
    );
  }

  const items = sortProductsByDisplayOrder(prediction.items);
  const totalRecommended = items.reduce(
    (sum, item) => sum + (toSafeNumber(item.recommended_quantity) ?? 0),
    0,
  );
  const explanation = prediction.explanation;
  const isFallbackExplanation =
    !explanation?.text || explanation?.source === 'fallback';
  const fallbackDisplayText =
    explanation?.text ||
    'Penjelasan AI sedang tidak tersedia. Angka rekomendasi produksi di atas tetap aktif berdasarkan hasil prediksi terbaru.';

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
  const rawCombinedNote = prediction.note || qualityNote;
  const activeExplanationText = isFallbackExplanation
    ? fallbackDisplayText
    : explanation?.text;
  const showSubtleNote =
    Boolean(rawCombinedNote) &&
    !isFallbackExplanation &&
    !isNoteDuplicateOfExplanation(rawCombinedNote, activeExplanationText);

  const hasStatusLaku = items.some((item) =>
    Boolean(getStatusLakuConfig(item.status_laku)),
  );

  const metadataSegments = [
    `Total ${formatInteger(totalRecommended)} pcs`,
    prediction.history_start_date && prediction.history_end_date
      ? `Historis ${formatCompactDateRange(
          prediction.history_start_date,
          prediction.history_end_date,
        )}`
      : null,
    `Diproses ${formatDateTimeWita(
      prediction.completed_at || prediction.created_at,
    )}`,
    prediction.model_version ? `Model ${prediction.model_version}` : null,
    hasStatusLaku ? 'Status laku klasifikasi-laku-v1' : null,
    isNotOperationallyReady ? 'Data historis' : null,
    inferredZeroEntries > 0
      ? `${formatInteger(inferredZeroEntries)} nol asumsi DS`
      : null,
  ].filter(Boolean);

  return (
    <section
      aria-label="Hasil rekomendasi produksi terakhir"
      className="space-y-5"
    >
      {/* Kartu Utama Hasil Rekomendasi & Penjelasan (Gaya Mockup Figma) */}
      <div className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs space-y-5">
        {/* Baris Atas: Label Utama + Badge Prediksi Aktif */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand-secondary">
              {isFallbackExplanation
                ? 'ANGKA REKOMENDASI UTAMA (TETAP TERSEDIA)'
                : 'ANGKA REKOMENDASI UTAMA'}
            </p>
            <h2 className="text-heading-2 text-brand-secondary">
              Target Produksi: {formatFullDateWita(prediction.target_date)}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {prediction.status === 'succeeded' && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[12px] font-semibold"
                style={{
                  backgroundColor: '#ECFDF5',
                  borderColor: '#A7F3D0',
                  color: '#047857',
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Prediksi Aktif</span>
              </span>
            )}
            {isFreshResult && (
              <span className="rounded-full bg-brand-primary px-3 py-1 text-[11px] font-bold text-brand-secondary">
                Baru Dibuat
              </span>
            )}
          </div>
        </div>

        {/* Kartu Rekomendasi per Produk (Urutan Baku: Strudel → Nugget → Cake) */}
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
            const statusInfo = getStatusLakuConfig(item.status_laku);
            const peluangPercent = parsePeluangLakuPercent(item.peluang_laku);
            const StatusIcon = statusInfo?.value === 'laku' ? Check : Calendar;

            return (
              <article
                key={item.product_id || item.product_name}
                className="relative overflow-hidden rounded-[20px] border border-neutral-border bg-neutral-bg/55 p-4 md:p-5 flex flex-col gap-3.5"
              >
                {/* Aksen Garis Atas Produk */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ backgroundColor: accentColor }}
                />

                <div className="space-y-2 pt-0.5 text-left">
                  <div className="inline-flex items-center gap-2 min-w-0 max-w-full">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    />
                    <h3 className="text-[13.5px] font-semibold text-text-muted truncate">
                      {item.product_name}
                    </h3>
                  </div>

                  <div className="flex items-baseline justify-start gap-1.5">
                    <span className="text-display-metric text-brand-secondary">
                      {recommended !== null ? formatInteger(recommended) : '—'}
                    </span>
                    <span className="text-body-medium font-semibold text-brand-secondary/80">
                      {unit}
                    </span>
                  </div>
                </div>

                {/* Blok Metrik Estimasi Permintaan + Kotak Info Tambahan Status Laku */}
                <div className="mt-auto">
                  <div className="rounded-xl border border-neutral-border/70 bg-neutral-surface px-3 py-2.5 space-y-1.5 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-muted">Estimasi Permintaan</span>
                      <strong className="font-semibold text-brand-secondary">
                        {demand !== null
                          ? `${formatDecimal(demand, 1)} ${unit}`
                          : '—'}
                      </strong>
                    </div>

                    {hasInterval && (
                      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-neutral-border/70">
                        <span className="text-text-muted">Rentang Prediksi</span>
                        <strong className="font-semibold text-brand-secondary">
                          {lower !== null ? formatDecimal(lower, 1) : '—'} –{' '}
                          {upper !== null ? formatDecimal(upper, 1) : '—'} {unit}
                        </strong>
                      </div>
                    )}
                  </div>

                  {statusInfo && (
                    <div
                      className={`border border-dashed rounded-xl p-3 mt-3 ${statusInfo.boxClassName}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs leading-4 min-w-0 ${statusInfo.textClassName}`}
                        >
                          <StatusIcon
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{statusInfo.label}</span>
                        </span>

                        {peluangPercent !== null && (
                          <span
                            aria-label={`Peluang laku ${peluangPercent}%`}
                            title={`Peluang laku ${peluangPercent}%`}
                            className={`tabular-nums font-bold text-xs leading-4 shrink-0 ${statusInfo.textClassName}`}
                          >
                            Peluang {peluangPercent}%
                          </span>
                        )}
                      </div>

                      {peluangPercent !== null && (
                        <div
                          className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden mt-2"
                          role="progressbar"
                          aria-valuenow={peluangPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Peluang laku ${peluangPercent}%`}
                        >
                          <div
                            className={`h-full rounded-full ${statusInfo.barFillClassName}`}
                            style={{ width: `${peluangPercent}%` }}
                          />
                        </div>
                      )}

                      <p
                        className={`text-[11px] leading-relaxed mt-2 ${statusInfo.adviceClassName}`}
                      >
                        {statusInfo.advice}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {/* Kotak Penjelasan: Gaya Mockup Fallback (#FFFBEB / #FDE68A) vs Analisis AI */}
        {isFallbackExplanation ? (
          <article
            aria-label="Penjelasan AI tidak tersedia menggunakan penjelasan otomatis"
            className="rounded-2xl border p-4 md:p-5 flex items-start gap-3.5 md:gap-4"
            style={{
              backgroundColor: '#FFFBEB',
              borderColor: '#FDE68A',
            }}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-primary text-brand-secondary shadow-2xs"
              aria-hidden="true"
            >
              <Info className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-[15px] md:text-[16px] leading-6 font-bold text-brand-secondary">
                  Penjelasan AI Tidak Tersedia
                </h3>
                <span className="inline-flex items-center rounded-full bg-brand-secondary px-3 py-0.5 text-[11px] leading-5 font-semibold text-neutral-surface">
                  Penjelasan Otomatis
                </span>
              </div>

              <p className="text-[13.5px] md:text-[14px] leading-[22px] text-brand-secondary/85 whitespace-pre-line [overflow-wrap:anywhere]">
                {fallbackDisplayText}
              </p>
            </div>
          </article>
        ) : (
          <article
            aria-label="Penjelasan dan analisis AI"
            className="rounded-2xl border border-brand-primary/65 bg-brand-yellow-soft/45 p-4 md:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-heading-3 text-brand-secondary">
                Penjelasan &amp; Analisis AI
              </h3>

              <span className="rounded-full bg-brand-secondary px-3 py-1 text-[11px] font-semibold text-brand-yellow-soft">
                Analisis AI
              </span>
            </div>

            <p className="text-body-regular text-[14px] leading-[23px] text-text-primary whitespace-pre-line [overflow-wrap:anywhere]">
              {explanation.text}
            </p>
          </article>
        )}

        {/* Metadata Bar Minimalis Satu Baris (100% Data Riil API v1.4) */}
        <div className="pt-3 border-t border-neutral-border/70 space-y-1.5">
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] leading-5 text-text-muted"
            title={
              inferredZeroEntries > 0 && observedEntries !== null
                ? `Observasi aktual: ${formatInteger(observedEntries)} baris, nol asumsi DS: ${formatInteger(inferredZeroEntries)} baris`
                : undefined
            }
          >
            {metadataSegments.map((segment, index) => (
              <span key={segment} className="inline-flex items-center gap-2">
                {index > 0 && (
                  <span className="text-neutral-border" aria-hidden="true">
                    •
                  </span>
                )}
                <span
                  className={
                    index === 0
                      ? 'font-semibold text-brand-secondary'
                      : segment.startsWith('Model ') ||
                          segment.startsWith('Status laku ')
                        ? 'font-mono text-[11px]'
                        : undefined
                  }
                >
                  {segment}
                </span>
              </span>
            ))}
          </div>

          {showSubtleNote && (
            <p className="text-[11.5px] leading-4 text-text-muted">
              {rawCombinedNote}
            </p>
          )}
        </div>
      </div>

      {/* Baris Navigasi Sekunder Bawah */}
      <div className="rounded-2xl border border-neutral-border bg-neutral-surface px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-label-caption text-text-muted">
          Tinjau riwayat sebelumnya atau perbarui data penjualan.
        </p>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/riwayat"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors"
          >
            <span>Lihat Riwayat</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            to="/data-penjualan"
            className="inline-flex items-center rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors"
          >
            Catat Penjualan
          </Link>
        </div>
      </div>
    </section>
  );
}
