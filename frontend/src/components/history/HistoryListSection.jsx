import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  History,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductColor } from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatDateTimeWita,
  formatInteger,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

function getStatusBadgeMeta(status) {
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

function summarizeRun(run) {
  const items = Array.isArray(run?.items) ? run.items : [];
  const hasItems = items.length > 0;
  const totalRecommended = items.reduce(
    (sum, item) => sum + (toSafeNumber(item?.recommended_quantity) ?? 0),
    0,
  );
  const previewChips = items.map((item) => {
    const meta = getProductMeta(item.product_name || item.product_id);
    return {
      id: item.product_id || item.product_name,
      shortName: meta?.shortName || item.product_name,
      qty: toSafeNumber(item.recommended_quantity),
      color: getProductColor(item.product_name),
    };
  });

  const hasAgeWarning =
    (toSafeNumber(run?.data_age_days) ?? 0) > 1 || Boolean(run?.note);

  return {
    itemCount: items.length,
    hasItems,
    totalRecommended,
    previewChips,
    hasAgeWarning,
  };
}

function DesktopRowSkeleton() {
  return (
    <tr className="animate-pulse">
      <td className="px-4 py-4">
        <div className="h-4 w-28 rounded bg-neutral-border" />
      </td>
      <td className="px-4 py-4">
        <div className="h-4 w-36 rounded bg-neutral-border/70" />
      </td>
      <td className="px-4 py-4">
        <div className="h-6 w-24 rounded-full bg-neutral-border/70" />
      </td>
      <td className="px-4 py-4">
        <div className="h-4 w-44 rounded bg-neutral-border/70" />
      </td>
      <td className="px-4 py-4">
        <div className="h-8 w-24 rounded-xl bg-neutral-border/70 ml-auto" />
      </td>
    </tr>
  );
}

function MobileCardSkeleton() {
  return (
    <div className="rounded-[22px] border border-neutral-border bg-neutral-surface p-4 space-y-3 animate-pulse">
      <div className="flex items-start justify-between">
        <div className="space-y-1.5">
          <div className="h-4 w-32 rounded bg-neutral-border" />
          <div className="h-3 w-36 rounded bg-neutral-border/70" />
        </div>
        <div className="h-6 w-20 rounded-full bg-neutral-border/70" />
      </div>
      <div className="h-14 w-full rounded-2xl bg-neutral-bg" />
      <div className="h-10 w-full rounded-xl bg-neutral-bg" />
    </div>
  );
}

export default function HistoryListSection({
  historyState,
  hasActiveFilters,
  onResetFilters,
  onRetry,
  onPageChange,
  onSelectRun,
}) {
  const items = historyState.items || [];
  const meta = historyState.meta || { page: 1, limit: 20, total: 0 };
  const total = toSafeNumber(meta.total) ?? 0;
  const page = toSafeNumber(meta.page) ?? 1;
  const limit = toSafeNumber(meta.limit) ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = total === 0 ? 0 : Math.min(page * limit, total);

  if (historyState.error) {
    return (
      <section
        role="alert"
        className="rounded-[24px] border border-brand-accent/25 bg-neutral-surface p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-2xs"
      >
        <div className="flex items-start gap-3 text-brand-accent">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-heading-3 text-brand-accent">
              Gagal memuat riwayat prediksi
            </h2>
            <p className="text-body-regular text-text-muted">
              {historyState.error.message}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2.5 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Coba Lagi</span>
        </button>
      </section>
    );
  }

  if (historyState.loading) {
    return (
      <section aria-label="Memuat riwayat prediksi">
        <div className="hidden md:block rounded-[24px] border border-neutral-border bg-neutral-surface p-6 shadow-2xs overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-border text-[10.5px] uppercase tracking-wider text-text-muted">
                <th className="px-4 py-3 font-bold">Tanggal Target</th>
                <th className="px-4 py-3 font-bold">Waktu Proses (WITA)</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Ringkasan Rekomendasi</th>
                <th className="px-4 py-3 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-border/70">
              <DesktopRowSkeleton />
              <DesktopRowSkeleton />
              <DesktopRowSkeleton />
              <DesktopRowSkeleton />
              <DesktopRowSkeleton />
            </tbody>
          </table>
        </div>

        <div className="space-y-3 md:hidden">
          <MobileCardSkeleton />
          <MobileCardSkeleton />
          <MobileCardSkeleton />
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="rounded-[24px] border border-dashed border-neutral-border bg-neutral-surface p-8 md:p-10 text-center space-y-4 shadow-2xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-yellow-soft text-brand-secondary">
          <History className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-heading-2 text-brand-secondary">
            {hasActiveFilters
              ? 'Tidak Ada Riwayat Sesuai Filter'
              : 'Belum Ada Riwayat Prediksi'}
          </h2>
          <p className="text-body-regular text-text-muted">
            {hasActiveFilters
              ? 'Coba ubah filter status atau perluas rentang tanggal target untuk melihat riwayat prediksi lainnya.'
              : 'Riwayat seluruh eksekusi prediksi produksi AI akan tercatat otomatis di sini setelah Anda menjalankan prediksi pertama.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-5 py-2.5 text-body-medium font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset Filter</span>
            </button>
          ) : (
            <Link
              to="/prediksi"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 py-3 text-body-medium font-semibold text-neutral-surface hover:opacity-95"
            >
              <Sparkles
                className="h-4 w-4 text-brand-primary"
                aria-hidden="true"
              />
              <span>Minta Prediksi Besok</span>
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Daftar riwayat prediksi produksi"
      className="space-y-4 md:rounded-[24px] md:border md:border-neutral-border md:bg-neutral-surface md:p-6 md:shadow-2xs"
    >
      {/* Tabel Desktop (md+) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-neutral-border text-[10.5px] uppercase tracking-wider text-text-muted">
              <th className="px-4 py-3 font-bold whitespace-nowrap">
                Tanggal Target
              </th>
              <th className="px-4 py-3 font-bold whitespace-nowrap">
                Waktu Proses (WITA)
              </th>
              <th className="px-4 py-3 font-bold whitespace-nowrap">Status</th>
              <th className="px-4 py-3 font-bold whitespace-nowrap">
                Ringkasan Rekomendasi
              </th>
              <th className="px-4 py-3 font-bold text-right whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-neutral-border/70 text-[13px]">
            {items.map((run) => {
              const badge = getStatusBadgeMeta(run.status);
              const StatusIcon = badge.icon;
              const summary = summarizeRun(run);
              const timestamp = run.completed_at || run.created_at;

              return (
                <tr
                  key={run.id}
                  className="transition-colors hover:bg-neutral-bg/70"
                >
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div className="space-y-1">
                      <p className="font-bold text-brand-secondary">
                        {formatShortDateWita(run.target_date)}
                      </p>
                      {summary.hasAgeWarning && (
                        <span
                          title={
                            run.note ||
                            `Menggunakan data historis berumur ${run.data_age_days} hari.`
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-brand-yellow-soft px-2 py-0.5 text-[10.5px] font-semibold text-brand-secondary"
                        >
                          <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Riwayat lama</span>
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-4 text-text-muted whitespace-nowrap">
                    <div className="space-y-0.5">
                      <p className="font-medium text-text-primary">
                        {formatDateTimeWita(timestamp)}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {run.completed_at ? 'Selesai diproses' : 'Waktu diminta'}
                      </p>
                    </div>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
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
                  </td>

                  <td className="px-4 py-4">
                    {run.status === 'succeeded' && summary.hasItems ? (
                      <div className="space-y-1">
                        <p className="font-semibold text-brand-secondary">
                          {formatInteger(summary.totalRecommended)} pcs{' '}
                          <span className="font-normal text-text-muted">
                            ({summary.itemCount} produk)
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-text-muted">
                          {summary.previewChips.map((chip) => (
                            <span
                              key={chip.id}
                              className="inline-flex items-center gap-1"
                            >
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: chip.color }}
                                aria-hidden="true"
                              />
                              <span>
                                {chip.shortName}:{' '}
                                <strong className="font-semibold text-text-primary">
                                  {chip.qty !== null
                                    ? formatInteger(chip.qty)
                                    : '—'}
                                </strong>
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : run.status === 'failed' ? (
                      <div className="space-y-0.5">
                        <p className="text-text-muted font-medium">—</p>
                        {run.error_code && (
                          <p className="text-[11px] text-brand-accent/90 line-clamp-1">
                            {ERROR_MESSAGES[run.error_code] || run.error_code}
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-text-muted">
                        {run.status === 'processing'
                          ? 'Sedang menghitung rekomendasi...'
                          : '—'}
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectRun(run.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg px-3.5 py-2 text-[12px] font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lihat Detail</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Kartu Mobile (< md, bebas horizontal scroll pada lebar 390px) */}
      <div className="space-y-3 md:hidden">
        {items.map((run) => {
          const badge = getStatusBadgeMeta(run.status);
          const StatusIcon = badge.icon;
          const summary = summarizeRun(run);
          const timestamp = run.completed_at || run.created_at;

          return (
            <article
              key={run.id}
              className="rounded-[22px] border border-neutral-border bg-neutral-surface p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[15px] leading-5 font-bold text-brand-secondary">
                    Target: {formatShortDateWita(run.target_date)}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[11.5px] text-text-muted">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{formatDateTimeWita(timestamp)}</span>
                  </p>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.className}`}
                >
                  <StatusIcon
                    className={`h-3 w-3 shrink-0 ${
                      badge.spin ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{badge.label}</span>
                </span>
              </div>

              {summary.hasAgeWarning && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-brand-yellow-soft px-2.5 py-1 text-[11px] font-semibold text-brand-secondary">
                  <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Menggunakan riwayat data lama</span>
                </div>
              )}

              {/* Ringkasan Isi Run */}
              <div className="rounded-2xl bg-neutral-bg px-3.5 py-3 text-[12px]">
                {run.status === 'succeeded' && summary.hasItems ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-muted">Total Rekomendasi</span>
                      <strong className="font-bold text-brand-secondary">
                        {formatInteger(summary.totalRecommended)} pcs (
                        {summary.itemCount} produk)
                      </strong>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1.5 border-t border-neutral-border/70">
                      {summary.previewChips.map((chip) => (
                        <span
                          key={chip.id}
                          className="inline-flex items-center gap-1 rounded-lg bg-neutral-surface border border-neutral-border/70 px-2 py-0.5 text-[11px]"
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: chip.color }}
                            aria-hidden="true"
                          />
                          <span className="text-text-muted">
                            {chip.shortName}
                          </span>
                          <strong className="font-semibold text-brand-secondary">
                            {chip.qty !== null ? formatInteger(chip.qty) : '—'}
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : run.status === 'failed' ? (
                  <p className="text-brand-accent leading-5">
                    {run.error_code
                      ? ERROR_MESSAGES[run.error_code] || run.error_code
                      : 'Prediksi gagal diproses.'}
                  </p>
                ) : (
                  <p className="text-text-muted">
                    {run.status === 'processing'
                      ? 'Sedang memproses prediksi di server...'
                      : '—'}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectRun(run.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-bg py-2.5 text-[12.5px] font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat Detail</span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Pagination Bar */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-neutral-border/70">
        <p className="text-label-caption text-text-muted">
          Menampilkan{' '}
          <strong className="font-semibold text-brand-secondary">
            {formatInteger(startRow)} – {formatInteger(endRow)}
          </strong>{' '}
          dari{' '}
          <strong className="font-semibold text-brand-secondary">
            {formatInteger(total)}
          </strong>{' '}
          riwayat prediksi
        </p>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className="inline-flex items-center gap-1 rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-bg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>
          <span className="text-label-caption text-text-muted px-1">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            className="inline-flex items-center gap-1 rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-bg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
