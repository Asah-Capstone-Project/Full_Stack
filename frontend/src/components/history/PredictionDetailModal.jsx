import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductColor } from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import { getPredictionById } from '../../services/predictionService';
import {
  formatCompactDateRange,
  formatDateTimeWita,
  formatDecimal,
  formatFullDateWita,
  formatInteger,
  toSafeNumber,
} from '../../utils/formatters';

function getDetailStatusBadge(status) {
  if (status === 'succeeded') {
    return {
      label: 'Berhasil',
      icon: CheckCircle2,
      className:
        'bg-brand-yellow-soft text-brand-secondary border border-brand-primary/65',
      spin: false,
    };
  }
  if (status === 'failed') {
    return {
      label: 'Gagal',
      icon: AlertCircle,
      className:
        'bg-brand-accent/10 text-brand-accent border border-brand-accent/25',
      spin: false,
    };
  }
  return {
    label: 'Memproses',
    icon: Loader2,
    className:
      'bg-neutral-bg text-brand-secondary border border-brand-secondary/25',
    spin: true,
  };
}

export default function PredictionDetailModal({ runId, onClose }) {
  const [detailState, setDetailState] = useState({
    loading: true,
    data: null,
    error: null,
  });
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!runId) {
      return undefined;
    }

    let isCancelled = false;

    async function fetchDetail() {
      try {
        const data = await getPredictionById(runId);
        if (!isCancelled) {
          setDetailState({
            loading: false,
            data,
            error: null,
          });
        }
      } catch (err) {
        if (!isCancelled) {
          const code = err?.code || ERROR_CODES.INTERNAL_ERROR;
          setDetailState({
            loading: false,
            data: null,
            error: {
              code,
              message:
                code === ERROR_CODES.NOT_FOUND
                  ? 'Data riwayat prediksi tidak ditemukan atau sudah tidak tersedia.'
                  : err?.message ||
                    ERROR_MESSAGES[code] ||
                    ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
              requestId: err?.requestId || null,
            },
          });
        }
      }
    }

    fetchDetail();

    return () => {
      isCancelled = true;
    };
  }, [runId, refreshTick]);

  const handleRetry = () => {
    setDetailState({ loading: true, data: null, error: null });
    setRefreshTick((prev) => prev + 1);
  };

  const run = detailState.data;
  const items = Array.isArray(run?.items) ? run.items : [];
  const totalRecommended = items.reduce(
    (sum, item) => sum + (toSafeNumber(item?.recommended_quantity) ?? 0),
    0,
  );
  const explanation = run?.explanation || null;
  const isFallbackExplanation = explanation?.source === 'fallback';
  const badge = run ? getDetailStatusBadge(run.status) : null;
  const StatusIcon = badge?.icon;

  const dataQuality =
    run?.data_quality && typeof run.data_quality === 'object'
      ? run.data_quality
      : null;
  const inferredZeroEntries =
    toSafeNumber(dataQuality?.inferred_zero_entries) ?? 0;
  const observedEntries = toSafeNumber(dataQuality?.observed_entries);
  const isNotOperationallyReady = Boolean(
    dataQuality &&
      (dataQuality.operational_ready === false ||
        dataQuality.data_fresh === false),
  );
  const combinedNote =
    run?.note ||
    (dataQuality?.note && dataQuality.note !== run?.note
      ? dataQuality.note
      : null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prediction-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 backdrop-blur-xs p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-xl space-y-5">
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-text-muted">
              DETAIL RIWAYAT PREDIKSI
            </p>
            <h2
              id="prediction-detail-title"
              className="text-heading-2 text-brand-secondary"
            >
              {run?.target_date
                ? `Target: ${formatFullDateWita(run.target_date)}`
                : 'Detail Eksekusi Prediksi'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail prediksi"
            className="rounded-full p-1.5 text-text-muted hover:bg-neutral-bg hover:text-brand-secondary cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Loading Skeleton */}
        {detailState.loading && (
          <div className="space-y-4 animate-pulse">
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-24 rounded-full bg-neutral-border" />
              <div className="h-6 w-44 rounded-lg bg-neutral-bg" />
              <div className="h-6 w-36 rounded-lg bg-neutral-bg" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="h-32 rounded-2xl bg-neutral-bg" />
              <div className="h-32 rounded-2xl bg-neutral-bg" />
              <div className="h-32 rounded-2xl bg-neutral-bg" />
            </div>
            <div className="h-24 rounded-2xl bg-neutral-bg" />
          </div>
        )}

        {/* Error / 404 State */}
        {!detailState.loading && detailState.error && (
          <div
            role="alert"
            className="rounded-2xl border border-brand-accent/25 bg-brand-accent/8 p-5 space-y-3 text-brand-accent"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <p className="text-body-medium font-bold">
                  {detailState.error.code === ERROR_CODES.NOT_FOUND
                    ? 'Riwayat Tidak Ditemukan'
                    : 'Gagal Memuat Detail Prediksi'}
                </p>
                <p className="text-[13px] leading-5 opacity-95">
                  {detailState.error.message}
                </p>
                {detailState.error.requestId && (
                  <p className="text-[11px] font-mono opacity-80 break-all">
                    ID: {detailState.error.requestId}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {detailState.error.code !== ERROR_CODES.NOT_FOUND && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Coba Lagi</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2 text-label-caption font-semibold text-brand-secondary hover:bg-neutral-bg cursor-pointer"
              >
                Kembali ke Daftar
              </button>
            </div>
          </div>
        )}

        {/* Konten Detail Run */}
        {!detailState.loading && run && (
          <div className="space-y-5">
            {/* Metadata Run */}
            <div className="rounded-2xl border border-neutral-border bg-neutral-bg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {badge && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${badge.className}`}
                    >
                      <StatusIcon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          badge.spin ? 'animate-spin' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>{badge.label}</span>
                    </span>
                  )}

                  {isNotOperationallyReady && (
                    <span className="rounded-full border border-brand-primary bg-brand-yellow-soft px-2.5 py-0.5 text-[10.5px] font-semibold text-brand-secondary">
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
                      className="rounded-full border border-neutral-border bg-neutral-surface px-2.5 py-0.5 text-[10.5px] font-medium text-text-muted"
                    >
                      {formatInteger(inferredZeroEntries)} nol asumsi DS
                    </span>
                  )}
                </div>

                {run.status === 'succeeded' && items.length > 0 && (
                  <span className="text-[12.5px] font-bold text-brand-secondary">
                    Total Rekomendasi: {formatInteger(totalRecommended)} pcs
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px] text-text-muted pt-1">
                <div className="inline-flex items-center gap-1.5">
                  <Calendar
                    className="h-3.5 w-3.5 shrink-0 text-brand-secondary"
                    aria-hidden="true"
                  />
                  <span>
                    Data historis:{' '}
                    <strong className="font-semibold text-brand-secondary">
                      {run.history_start_date && run.history_end_date
                        ? formatCompactDateRange(
                            run.history_start_date,
                            run.history_end_date,
                          )
                        : '—'}
                    </strong>
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5">
                  <Clock
                    className="h-3.5 w-3.5 shrink-0 text-brand-secondary"
                    aria-hidden="true"
                  />
                  <span>
                    {run.completed_at ? 'Selesai:' : 'Diminta:'}{' '}
                    <strong className="font-semibold text-brand-secondary">
                      {formatDateTimeWita(run.completed_at || run.created_at)}
                    </strong>
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <Cpu
                    className="h-3.5 w-3.5 shrink-0 text-brand-secondary"
                    aria-hidden="true"
                  />
                  <span>Model: {run.model_version || '—'}</span>
                </div>

                <div className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                  <span>
                    Aturan: {run.recommendation_rule_version || '—'}
                  </span>
                </div>
              </div>

              {/* Catatan Umur / Kualitas Data (bila data_age_days > 1 atau data_quality.note) */}
              {combinedNote && (
                <div className="flex items-start gap-2 rounded-xl border border-brand-primary/60 bg-brand-yellow-soft/80 px-3 py-2 text-[12px] leading-5 text-brand-secondary">
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{combinedNote}</span>
                </div>
              )}
            </div>

            {/* Status SUCCEEDED: Daftar Item Produk + Penjelasan */}
            {run.status === 'succeeded' && (
              <>
                {items.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-body-medium font-bold text-brand-secondary">
                      Rekomendasi per Produk
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {items.map((item) => {
                        const meta = getProductMeta(
                          item.product_name || item.product_id,
                        );
                        const accentColor = getProductColor(item.product_name);
                        const unit = item.unit_label || meta?.unit_label || 'pcs';
                        const recommended = toSafeNumber(
                          item.recommended_quantity,
                        );
                        const demand = toSafeNumber(item.predicted_demand);
                        const lower = toSafeNumber(item.predicted_lower);
                        const upper = toSafeNumber(item.predicted_upper);
                        const showInterval = lower !== null && upper !== null;

                        return (
                          <article
                            key={item.product_id || item.product_name}
                            className="rounded-2xl border border-neutral-border bg-neutral-surface p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: accentColor }}
                                aria-hidden="true"
                              />
                              <h4 className="text-[13px] font-bold text-brand-secondary truncate">
                                {item.product_name}
                              </h4>
                            </div>

                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                                Rekomendasi Produksi
                              </p>
                              <p className="font-display text-[24px] leading-[30px] font-bold text-brand-secondary">
                                {recommended !== null
                                  ? formatInteger(recommended)
                                  : '—'}{' '}
                                <span className="text-label-caption font-semibold text-text-muted">
                                  {unit}
                                </span>
                              </p>
                            </div>

                            <div className="rounded-xl bg-neutral-bg px-3 py-2 space-y-1 text-[11.5px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-text-muted">
                                  Perkiraan
                                </span>
                                <strong className="font-semibold text-brand-secondary">
                                  {demand !== null
                                    ? `${formatDecimal(demand, 1)} ${unit}`
                                    : '—'}
                                </strong>
                              </div>

                              {showInterval && (
                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-border/70">
                                  <span className="text-text-muted">
                                    Rentang
                                  </span>
                                  <strong className="font-semibold text-brand-secondary">
                                    {formatDecimal(lower, 1)} –{' '}
                                    {formatDecimal(upper, 1)} {unit}
                                  </strong>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}

                {explanation?.text && (
                  <div
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      isFallbackExplanation
                        ? 'border-neutral-border bg-neutral-bg'
                        : 'border-brand-primary/65 bg-brand-yellow-soft/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-brand-secondary">
                        {isFallbackExplanation ? (
                          <FileText
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Sparkles
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {isFallbackExplanation
                            ? 'Ringkasan Otomatis'
                            : 'Analisis AI'}
                        </span>
                      </span>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          isFallbackExplanation
                            ? 'border border-neutral-border bg-neutral-surface text-text-muted'
                            : 'bg-brand-secondary text-brand-yellow-soft'
                        }`}
                      >
                        {isFallbackExplanation
                          ? 'Ringkasan Otomatis'
                          : 'Analisis AI'}
                      </span>
                    </div>

                    <p className="text-[13.5px] leading-[22px] text-text-primary whitespace-pre-line">
                      {explanation.text}
                    </p>

                    {isFallbackExplanation && explanation.error_code && (
                      <p className="text-[11px] text-text-muted">
                        {ERROR_MESSAGES[explanation.error_code] ||
                          'Ringkasan dibuat otomatis karena layanan penjelasan AI tidak tersedia.'}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Status FAILED: Alasan Kegagalan Ramah + Pintas ke /prediksi */}
            {run.status === 'failed' && (
              <div
                role="alert"
                className="rounded-2xl border border-brand-accent/25 bg-brand-accent/8 p-4 md:p-5 space-y-3 text-brand-accent"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="mt-0.5 h-5 w-5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-body-medium font-bold">
                      Alasan Kegagalan Prediksi
                    </h3>
                    <p className="text-[13px] leading-5 opacity-95">
                      {run.error_code
                        ? ERROR_MESSAGES[run.error_code] ||
                          'Terjadi kendala saat menjalankan prediksi.'
                        : 'Proses prediksi tidak dapat diselesaikan.'}
                    </p>
                    {run.error_code && (
                      <span className="inline-block rounded-lg bg-neutral-surface border border-brand-accent/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                        Kode: {run.error_code}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-1">
                  <Link
                    to="/prediksi"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
                  >
                    <Sparkles
                      className="h-3.5 w-3.5 text-brand-primary"
                      aria-hidden="true"
                    />
                    <span>Buat Prediksi Baru</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Status PROCESSING */}
            {run.status === 'processing' && (
              <div className="rounded-2xl border border-brand-primary/60 bg-brand-yellow-soft/75 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-brand-secondary">
                <div className="flex items-start gap-2.5">
                  <Loader2
                    className="mt-0.5 h-4 w-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  <p className="text-[13px] leading-5">
                    Prediksi ini masih dalam proses perhitungan di layanan AI.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-3.5 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Periksa Status</span>
                </button>
              </div>
            )}

            {/* Footer Modal */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-border/70">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2 text-body-medium font-semibold text-brand-secondary hover:bg-neutral-bg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
