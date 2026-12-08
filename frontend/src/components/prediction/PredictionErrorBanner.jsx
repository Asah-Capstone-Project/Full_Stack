import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  Database,
  RefreshCw,
  X,
} from 'lucide-react';
import { ERROR_CODES } from '../../constants/errorCodes';
import {
  getProductColor,
  sortProductsByDisplayOrder,
} from '../../constants/productColors';
import { formatInteger, formatShortDateWita } from '../../utils/formatters';

export default function PredictionErrorBanner({
  error,
  onRetry,
  onDismiss,
}) {
  if (!error) {
    return null;
  }

  const code = error.code;
  const isInsufficientHistory = code === ERROR_CODES.INSUFFICIENT_HISTORY;
  const isIncompleteHistory = code === ERROR_CODES.INCOMPLETE_HISTORY;
  const isNoActiveProducts = code === ERROR_CODES.NO_ACTIVE_PRODUCTS;
  const isTimeout =
    code === ERROR_CODES.AI_TIMEOUT || code === ERROR_CODES.PROCESSING_TIMEOUT;
  const isRateLimited = code === ERROR_CODES.RATE_LIMITED;
  const canRetry =
    !isInsufficientHistory &&
    !isIncompleteHistory &&
    !isNoActiveProducts &&
    !isRateLimited;

  const insufficientList =
    isInsufficientHistory && Array.isArray(error.details)
      ? sortProductsByDisplayOrder(error.details)
      : [];
  const incompleteList =
    isIncompleteHistory && Array.isArray(error.details) ? error.details : [];
  const totalMissingPairs =
    typeof error.missingEntriesCount === 'number'
      ? error.missingEntriesCount
      : typeof error.meta?.missing_entries_count === 'number'
        ? error.meta.missing_entries_count
        : incompleteList.length;

  return (
    <section
      role="alert"
      aria-label="Informasi kendala permintaan prediksi"
      className={`rounded-[22px] border p-4 md:p-5 space-y-3 ${
        isInsufficientHistory || isIncompleteHistory || isRateLimited
          ? 'border-brand-primary bg-brand-yellow-soft text-brand-secondary'
          : 'border-brand-accent/30 bg-brand-accent/8 text-brand-accent'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {isInsufficientHistory || isIncompleteHistory ? (
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-secondary"
              aria-hidden="true"
            />
          ) : isTimeout || isRateLimited ? (
            <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
          )}

          <div className="space-y-1 min-w-0">
            <h2 className="text-body-medium font-bold leading-5">
              {isInsufficientHistory
                ? 'Data Penjualan Belum Mencukupi'
                : isIncompleteHistory
                  ? 'Riwayat Produk Belum Lengkap'
                  : isTimeout
                    ? 'Layanan Prediksi Membutuhkan Waktu Lebih Lama'
                    : isRateLimited
                      ? 'Terlalu Banyak Permintaan'
                      : 'Permintaan Prediksi Baru Belum Berhasil'}
            </h2>

            <p className="text-[13px] leading-5 opacity-95">
              {error.message}
              {isTimeout &&
                ' Layanan AI mungkin sedang menyala (cold start). Silakan coba lagi beberapa saat.'}
              {isRateLimited &&
                typeof error.retryAfter === 'number' &&
                error.retryAfter > 0 &&
                ` Coba kembali dalam sekitar ${formatInteger(error.retryAfter)} detik.`}
            </p>

            {error.requestId && (
              <p className="text-[11px] font-mono opacity-80 break-all">
                ID Permintaan: {error.requestId}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pesan error"
          className="rounded-lg p-1 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Daftar Produk Kurang Riwayat (INSUFFICIENT_HISTORY) */}
      {insufficientList.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          {insufficientList.map((item, idx) => (
            <div
              key={item.product_id || `${item.product_name}-${idx}`}
              className="rounded-xl border border-brand-secondary/15 bg-neutral-surface px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-secondary min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: getProductColor(item.product_name),
                  }}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {item.product_name || 'Produk'}
                </span>
              </span>
              <span className="font-bold text-brand-accent shrink-0">
                {formatInteger(item.recorded_days)} /{' '}
                {formatInteger(item.required_days)} hari
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Daftar Pasangan Produk & Tanggal Kosong (INCOMPLETE_HISTORY) */}
      {isIncompleteHistory && incompleteList.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11.5px] font-semibold text-brand-secondary">
            Total {formatInteger(totalMissingPairs)} pasangan produk &amp;
            tanggal belum tercatat
            {totalMissingPairs > incompleteList.length
              ? ` (menampilkan ${formatInteger(incompleteList.length)} pertama)`
              : ''}
            :
          </p>
          <div className="max-h-40 overflow-y-auto rounded-xl border border-brand-secondary/15 bg-neutral-surface/90 p-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {incompleteList.map((item, idx) => (
                <div
                  key={`${item.product_id || item.product_name}-${item.sale_date}-${idx}`}
                  className="rounded-lg border border-neutral-border bg-neutral-bg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11.5px]"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-brand-secondary min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: getProductColor(item.product_name),
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {item.product_name || 'Produk'}
                    </span>
                  </span>
                  <span className="font-medium text-brand-accent shrink-0">
                    {formatShortDateWita(item.sale_date)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tombol Aksi Kontekstual */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {(isInsufficientHistory ||
          isIncompleteHistory ||
          isNoActiveProducts) && (
          <Link
            to="/data-penjualan"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ke Halaman Data Penjualan</span>
          </Link>
        )}

        {canRetry && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        )}
      </div>
    </section>
  );
}
