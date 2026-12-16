import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, Check, Loader2, RefreshCw } from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import {
  getProductColor,
  sortProductsByDisplayOrder,
} from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatCompactDateRange,
  formatDateTimeWita,
  formatDecimal,
  formatInteger,
  toSafeNumber,
} from '../../utils/formatters';
import {
  getStatusLakuConfig,
  parsePeluangLakuPercent,
} from '../../utils/predictionFormat';

export default function HistorySnapshotPanel({
  run,
  detail,
  isLoading,
  error,
  onRetryDetail,
}) {
  const activeRun = detail || run;
  const items = sortProductsByDisplayOrder(activeRun?.items);
  const explanation = activeRun?.explanation || null;
  const isFallback =
    activeRun?.status === 'succeeded' &&
    (!explanation?.text || explanation?.source === 'fallback');

  const dataQuality =
    activeRun?.data_quality && typeof activeRun.data_quality === 'object'
      ? activeRun.data_quality
      : null;
  const inferredZeroEntries =
    toSafeNumber(dataQuality?.inferred_zero_entries) ?? 0;
  const observedEntries = toSafeNumber(dataQuality?.observed_entries);
  const isNotOperationallyReady = Boolean(
    dataQuality &&
      (dataQuality.operational_ready === false ||
        dataQuality.data_fresh === false),
  );
  const explanationText =
    explanation?.text ||
    'Penjelasan otomatis untuk target produksi tersimpan.';
  const rawCombinedNote =
    activeRun?.note ||
    (dataQuality?.note && dataQuality.note !== activeRun?.note
      ? dataQuality.note
      : null);
  const showQualityNote =
    Boolean(rawCombinedNote) &&
    !String(explanationText)
      .toLowerCase()
      .includes(String(rawCombinedNote).trim().toLowerCase());
  const qualityMetaParts = [
    isNotOperationallyReady ? 'Data historis (belum segar)' : null,
    inferredZeroEntries > 0
      ? `${formatInteger(inferredZeroEntries)} nol asumsi DS`
      : null,
  ].filter(Boolean);

  return (
    <div
      className="min-w-0 overflow-hidden rounded-[20px] border border-neutral-border/80 p-4 md:p-5 space-y-4"
      style={{ backgroundColor: '#F5F2EC' }}
    >
      {/* Header Panel Snapshot */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h3 className="font-display text-[14px] md:text-[15px] leading-5 font-bold text-brand-secondary">
          Snapshot Arsip Basis Data
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          {activeRun?.model_version && (
            <span className="rounded-full border border-neutral-border bg-neutral-surface px-3 py-1 text-[11px] font-medium text-text-muted font-mono">
              Versi Model: {activeRun.model_version}
            </span>
          )}
          <span className="rounded-full bg-brand-primary/85 px-3 py-1 text-[11px] font-bold text-brand-secondary">
            Bukan Hitung Ulang
          </span>
        </div>
      </div>

      {/* Loading Skeleton Ringan saat Lazy Fetch Detail */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-pulse">
          <div className="lg:col-span-5 rounded-2xl bg-neutral-surface p-4 space-y-3">
            <div className="h-4 w-40 rounded bg-neutral-border" />
            <div className="h-14 rounded-xl bg-neutral-bg" />
            <div className="h-14 rounded-xl bg-neutral-bg" />
            <div className="h-14 rounded-xl bg-neutral-bg" />
          </div>
          <div className="lg:col-span-7 rounded-2xl bg-neutral-surface p-4 space-y-3">
            <div className="h-4 w-48 rounded bg-neutral-border" />
            <div className="h-24 rounded-xl bg-neutral-bg" />
            <div className="h-4 w-2/3 rounded bg-neutral-border/60" />
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-neutral-surface p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-brand-accent"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold">
                {error.code === ERROR_CODES.NOT_FOUND
                  ? 'Snapshot Riwayat Tidak Ditemukan'
                  : 'Gagal Memuat Detail Snapshot'}
              </p>
              <p className="text-[12px] text-text-muted">{error.message}</p>
            </div>
          </div>

          {error.code !== ERROR_CODES.NOT_FOUND && (
            <button
              type="button"
              onClick={onRetryDetail}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-3.5 py-2 text-[12px] font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Kartu Kiri: Rincian Target Tersimpan */}
          <div className="lg:col-span-5 rounded-2xl border border-neutral-border/75 bg-neutral-surface p-4 md:p-5 flex flex-col justify-between gap-3.5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-[13.5px] font-bold text-brand-secondary">
                  Rincian Target Tersimpan
                </h4>
                <span className="text-[11px] font-medium text-text-muted">
                  {formatDateTimeWita(
                    activeRun?.completed_at || activeRun?.created_at,
                  )}
                </span>
              </div>

              {activeRun?.status === 'succeeded' && items.length > 0 ? (
                <div className="space-y-2">
                  {items.map((item) => {
                    const meta = getProductMeta(
                      item.product_name || item.product_id,
                    );
                    const dotColor = getProductColor(item.product_name);
                    const unit = item.unit_label || meta?.unit_label || 'pcs';
                    const recommended = toSafeNumber(item.recommended_quantity);
                    const demand = toSafeNumber(item.predicted_demand);
                    const lower = toSafeNumber(item.predicted_lower);
                    const upper = toSafeNumber(item.predicted_upper);
                    const hasInterval = lower !== null && upper !== null;
                    const statusInfo = getStatusLakuConfig(item.status_laku);
                    const peluangPercent = parsePeluangLakuPercent(
                      item.peluang_laku,
                    );
                    const StatusIcon =
                      statusInfo?.value === 'laku' ? Check : Calendar;

                    return (
                      <div
                        key={item.product_id || item.product_name}
                        className="rounded-xl bg-neutral-bg px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden="true"
                            />
                            <p className="text-[13px] font-bold text-brand-secondary truncate">
                              {item.product_name}
                            </p>
                            {statusInfo && (
                              <span
                                className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] leading-3.5 font-semibold whitespace-nowrap ${statusInfo.badgeClassName}`}
                              >
                                <StatusIcon
                                  className="w-3 h-3 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{statusInfo.label}</span>
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] leading-4 text-text-muted pl-4.5">
                            Prediksi permintaan:{' '}
                            {demand !== null
                              ? `${formatDecimal(demand, 1)} ${unit}`
                              : '—'}
                            {peluangPercent !== null &&
                              ` • Peluang laku ${peluangPercent}%`}
                            {hasInterval &&
                              ` • Rentang: ${formatDecimal(lower, 1)}–${formatDecimal(upper, 1)}`}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-display text-[18px] leading-6 font-bold text-brand-secondary">
                            {recommended !== null
                              ? formatInteger(recommended)
                              : '—'}
                          </span>{' '}
                          <span className="text-[11.5px] font-medium text-text-muted">
                            {unit}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl bg-neutral-bg px-3.5 py-4 text-center text-[12px] text-text-muted">
                  {activeRun?.status === 'failed'
                    ? 'Tidak ada angka target tersimpan karena proses prediksi gagal.'
                    : 'Target produksi sedang dihitung oleh layanan AI.'}
                </div>
              )}
            </div>

            {/* Footer Info Historis & Aturan */}
            <p className="pt-2.5 border-t border-neutral-border/70 text-[11px] leading-4 text-text-muted [overflow-wrap:anywhere]">
              Data historis:{' '}
              <strong className="font-semibold text-brand-secondary">
                {activeRun?.history_start_date && activeRun?.history_end_date
                  ? formatCompactDateRange(
                      activeRun.history_start_date,
                      activeRun.history_end_date,
                    )
                  : '—'}
              </strong>
              {activeRun?.recommendation_rule_version &&
                ` • Aturan: ${activeRun.recommendation_rule_version}`}
            </p>
          </div>

          {/* Kartu Kanan: Penjelasan Tersimpan (AI / Penjelasan Otomatis) atau Info Gagal/Proses */}
          <div className="min-w-0 lg:col-span-7 rounded-2xl border border-neutral-border/75 bg-neutral-surface p-4 md:p-5 flex flex-col justify-between gap-3.5">
            {activeRun?.status === 'succeeded' ? (
              <>
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-display text-[13.5px] font-bold text-brand-secondary">
                      {isFallback
                        ? 'Penjelasan Otomatis Tersimpan'
                        : 'Penjelasan Tersimpan (AI)'}
                    </h4>

                    <span className="shrink-0 rounded-full border border-neutral-border bg-neutral-bg px-2.5 py-0.5 text-[10.5px] font-semibold text-text-muted">
                      Snapshot Permanen
                    </span>
                  </div>

                  <p className="text-[13.5px] leading-[22px] text-text-primary whitespace-pre-line [overflow-wrap:anywhere]">
                    {explanationText}
                  </p>
                </div>

                {/* Metadata Kualitas Data Riil (Halus di Baris Bawah Kartu) */}
                {(qualityMetaParts.length > 0 || showQualityNote) && (
                  <div
                    className="pt-3 border-t border-neutral-border/70 space-y-1 text-[11px] leading-4 text-text-muted [overflow-wrap:anywhere]"
                    title={
                      inferredZeroEntries > 0 && observedEntries !== null
                        ? `Observasi aktual: ${formatInteger(observedEntries)}, nol asumsi DS: ${formatInteger(inferredZeroEntries)}`
                        : undefined
                    }
                  >
                    {qualityMetaParts.length > 0 && (
                      <p className="font-medium">
                        {qualityMetaParts.join(' • ')}
                      </p>
                    )}
                    {showQualityNote && <p>{rawCombinedNote}</p>}
                  </div>
                )}
              </>
            ) : activeRun?.status === 'failed' ? (
              <div className="flex flex-col justify-between gap-4 h-full">
                <div className="rounded-xl border border-brand-accent/25 bg-brand-accent/8 p-4 space-y-2 text-brand-accent">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-[13px] font-bold">
                        Alasan Kegagalan Prediksi
                      </p>
                      <p className="text-[12.5px] leading-5 opacity-95 [overflow-wrap:anywhere]">
                        {activeRun.error_code
                          ? ERROR_MESSAGES[activeRun.error_code] ||
                            'Proses prediksi tidak dapat diselesaikan.'
                          : 'Proses prediksi tidak dapat diselesaikan.'}
                      </p>
                      {activeRun.error_code && (
                        <span className="inline-block max-w-full rounded-lg bg-neutral-surface border border-brand-accent/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold break-all">
                          Kode: {activeRun.error_code}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <Link
                    to="/prediksi"
                    className="inline-flex items-center rounded-xl bg-brand-secondary px-4 py-2 text-[12px] font-semibold text-neutral-surface hover:opacity-95"
                  >
                    Buat Prediksi Baru
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-between gap-4 h-full">
                <div className="rounded-xl border border-brand-primary/60 bg-brand-yellow-soft/75 p-4 flex items-start gap-2.5 text-brand-secondary">
                  <Loader2
                    className="mt-0.5 h-4 w-4 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-[13px] font-bold">
                      Prediksi Masih Dalam Proses
                    </p>
                    <p className="text-[12px] leading-5">
                      Prediksi ini sedang dihitung oleh layanan AI. Tekan tombol
                      di bawah untuk memeriksa status terbaru.
                    </p>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={onRetryDetail}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-[12px] font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Periksa Status Terbaru</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
