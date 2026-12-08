import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { PRODUCT_COLORS } from '../../constants/productColors';
import {
  formatDecimal,
  formatInteger,
  formatShortWeekdayDateWita,
  formatTimeWita,
  toSafeNumber,
} from '../../utils/formatters';
import HistorySnapshotPanel from './HistorySnapshotPanel';

const PRODUCT_COLUMNS = [
  {
    key: 'strudel',
    label: 'BANANA STRUDEL',
    shortLabel: 'Strudel',
    color: PRODUCT_COLORS.STRUDEL,
  },
  {
    key: 'nugget',
    label: 'BANANA NUGGET',
    shortLabel: 'Nugget',
    color: PRODUCT_COLORS.NUGGET,
  },
  {
    key: 'cake',
    label: 'BANANA CAKE',
    shortLabel: 'Cake',
    color: PRODUCT_COLORS.CAKE,
  },
];

function findProductItem(items, keyword) {
  if (!Array.isArray(items)) {
    return null;
  }
  return (
    items.find((item) =>
      String(item?.product_name ?? '')
        .trim()
        .toLowerCase()
        .includes(keyword),
    ) || null
  );
}

function getSourceBadge(run) {
  if (run.status === 'failed') {
    return {
      label: 'Gagal',
      subtext: run.error_code || null,
      icon: AlertCircle,
      className:
        'bg-brand-accent/10 text-brand-accent border border-brand-accent/25',
      spin: false,
    };
  }

  if (run.status === 'processing') {
    return {
      label: 'Memproses',
      subtext: null,
      icon: Loader2,
      className:
        'bg-neutral-bg text-brand-secondary border border-brand-secondary/25',
      spin: true,
    };
  }

  if (run.explanation?.source === 'ai') {
    return {
      label: 'AI',
      subtext: null,
      icon: Sparkles,
      className:
        'bg-brand-yellow-soft text-brand-secondary border border-brand-primary/60',
      spin: false,
    };
  }

  if (run.explanation?.source === 'fallback') {
    return {
      label: 'Template Cadangan',
      subtext: 'Layanan AI tidak tersedia',
      icon: FileText,
      className:
        'bg-neutral-bg text-brand-secondary border border-neutral-border',
      spin: false,
    };
  }

  return {
    label: 'Berhasil',
    subtext: null,
    icon: CheckCircle2,
    className:
      'bg-brand-yellow-soft/75 text-brand-secondary border border-brand-primary/50',
    spin: false,
  };
}

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages = new Set([1, totalPages, currentPage]);
  if (currentPage - 1 > 1) pages.add(currentPage - 1);
  if (currentPage + 1 < totalPages) pages.add(currentPage + 1);
  return Array.from(pages).sort((a, b) => a - b);
}

function DesktopRowSkeleton() {
  return (
    <tr className="animate-pulse">
      <td className="px-4 py-4">
        <div className="h-4 w-32 rounded bg-neutral-border" />
        <div className="mt-1.5 h-3 w-24 rounded bg-neutral-border/60" />
      </td>
      <td className="px-4 py-4">
        <div className="h-4 w-16 rounded bg-neutral-border" />
      </td>
      <td className="px-4 py-4">
        <div className="h-4 w-16 rounded bg-neutral-border" />
      </td>
      <td className="px-4 py-4">
        <div className="h-4 w-16 rounded bg-neutral-border" />
      </td>
      <td className="px-4 py-4">
        <div className="h-6 w-24 rounded-full bg-neutral-border/70" />
      </td>
      <td className="px-4 py-4">
        <div className="h-8 w-32 rounded-full bg-neutral-border/70 ml-auto" />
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
          <div className="h-3 w-24 rounded bg-neutral-border/60" />
        </div>
        <div className="h-6 w-20 rounded-full bg-neutral-border/70" />
      </div>
      <div className="h-14 w-full rounded-2xl bg-neutral-bg" />
      <div className="h-10 w-full rounded-full bg-neutral-bg" />
    </div>
  );
}

export default function HistoryListSection({
  historyState,
  tomorrowWitaIso,
  hasActiveFilters,
  expandedRunId,
  detailCache,
  detailLoadingId,
  detailErrorById,
  onToggleExpand,
  onRetryDetail,
  onResetFilters,
  onRetry,
  onPageChange,
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const items = useMemo(() => historyState.items || [], [historyState.items]);
  const meta = historyState.meta || { page: 1, limit: 20, total: 0 };
  const total = toSafeNumber(meta.total) ?? 0;
  const page = toSafeNumber(meta.page) ?? 1;
  const limit = toSafeNumber(meta.limit) ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = total === 0 ? 0 : Math.min(page * limit, total);

  const enrichedItems = useMemo(
    () => items.map((run) => detailCache[run.id] || run),
    [items, detailCache],
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return enrichedItems;
    }

    return enrichedItems.filter((run) => {
      const formattedDate = formatShortWeekdayDateWita(
        run.target_date,
      ).toLowerCase();
      const isoDate = String(run.target_date || '').toLowerCase();
      const explanationText = String(run.explanation?.text || '').toLowerCase();
      const noteText = String(run.note || '').toLowerCase();
      const sourceText =
        run.explanation?.source === 'fallback'
          ? 'template cadangan fallback'
          : run.explanation?.source === 'ai'
            ? 'ai'
            : '';
      const statusText =
        run.status === 'succeeded'
          ? 'berhasil'
          : run.status === 'failed'
            ? `gagal ${run.error_code || ''}`.toLowerCase()
            : 'memproses';

      return (
        formattedDate.includes(q) ||
        isoDate.includes(q) ||
        explanationText.includes(q) ||
        noteText.includes(q) ||
        sourceText.includes(q) ||
        statusText.includes(q)
      );
    });
  }, [enrichedItems, searchQuery]);

  const pageNumbers = buildPageNumbers(page, totalPages);

  return (
    <section
      aria-label="Daftar rekomendasi tersimpan"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs space-y-5"
    >
      {/* Header Kartu + Search Input */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h2 className="text-heading-2 text-brand-secondary">
            Daftar Rekomendasi Tersimpan
          </h2>
          <p className="text-label-caption text-text-muted">
            Data snapshot permanen dari database riwayat prediksi SPK
            Bananettes.
          </p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <label htmlFor="history-search-input" className="sr-only">
            Cari tanggal atau catatan riwayat prediksi
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            id="history-search-input"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari tanggal atau catatan..."
            className="w-full rounded-full border border-neutral-border bg-neutral-bg pl-9 pr-4 py-2 text-[12.5px] text-text-primary placeholder:text-text-muted/75 outline-none transition-colors focus:border-brand-secondary focus:bg-neutral-surface"
          />
        </div>
      </div>

      {/* State: Error */}
      {historyState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-brand-accent/8 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-body-medium font-bold">
                Gagal memuat daftar riwayat prediksi
              </p>
              <p className="text-label-caption text-brand-accent/90">
                {historyState.error.message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : historyState.loading ? (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-border text-[10.5px] uppercase tracking-wider text-text-muted">
                  <th className="px-4 py-3 font-bold">
                    Tanggal Target Produksi
                  </th>
                  {PRODUCT_COLUMNS.map((col) => (
                    <th key={col.key} className="px-4 py-3 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: col.color }}
                          aria-hidden="true"
                        />
                        <span>{col.label}</span>
                      </span>
                    </th>
                  ))}
                  <th className="px-4 py-3 font-bold">Sumber Penjelasan</th>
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
        </>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-bg/60 py-10 px-5 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-yellow-soft text-brand-secondary">
            <History className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-heading-3 text-brand-secondary">
              {searchQuery.trim()
                ? 'Tidak Ada Catatan Cocok dengan Pencarian'
                : hasActiveFilters
                  ? 'Tidak Ada Riwayat Sesuai Filter'
                  : 'Belum Ada Riwayat Prediksi'}
            </h3>
            <p className="text-label-caption text-text-muted leading-5">
              {searchQuery.trim()
                ? `Coba kata kunci lain atau hapus pencarian "${searchQuery.trim()}".`
                : hasActiveFilters
                  ? 'Ubah filter periode atau status untuk melihat riwayat prediksi lainnya.'
                  : 'Jalankan prediksi produksi pertama Anda untuk mulai menyimpan arsip rekomendasi di sini.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hapus Pencarian</span>
              </button>
            ) : hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filter</span>
              </button>
            ) : (
              <Link
                to="/prediksi"
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2.5 text-label-caption font-semibold text-neutral-surface hover:opacity-95"
              >
                <Sparkles
                  className="h-3.5 w-3.5 text-brand-primary"
                  aria-hidden="true"
                />
                <span>Minta Prediksi Besok</span>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Tabel 6 Kolom Desktop (md+, 1:1 Mockup Figma) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-border text-[10.5px] uppercase tracking-wider text-text-muted">
                  <th className="px-4 py-3 font-bold whitespace-nowrap">
                    Tanggal Target Produksi
                  </th>
                  {PRODUCT_COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      className="px-4 py-3 font-bold whitespace-nowrap"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: col.color }}
                          aria-hidden="true"
                        />
                        <span>{col.label}</span>
                      </span>
                    </th>
                  ))}
                  <th className="px-4 py-3 font-bold whitespace-nowrap">
                    Sumber Penjelasan
                  </th>
                  <th className="px-4 py-3 font-bold text-right whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-neutral-border/70 text-[13px]">
                {filteredItems.map((run) => {
                  const isExpanded = expandedRunId === run.id;
                  const sourceBadge = getSourceBadge(run);
                  const SourceIcon = sourceBadge.icon;
                  const isTomorrow = run.target_date === tomorrowWitaIso;
                  const isOldHistory =
                    run.data_quality?.operational_ready === false ||
                    (toSafeNumber(run.data_age_days) ?? 0) > 1 ||
                    Boolean(run.note);
                  const processedTimeWita = formatTimeWita(
                    run.completed_at || run.created_at,
                  );

                  return (
                    <Fragment key={run.id}>
                      <tr
                        className={`transition-colors ${
                          isExpanded
                            ? 'bg-neutral-bg/60'
                            : 'hover:bg-neutral-bg/50'
                        }`}
                      >
                        {/* Kolom 1: Tanggal Target + Jam Proses WITA */}
                        <td className="px-4 py-4 whitespace-nowrap align-top">
                          <p className="font-bold text-brand-secondary">
                            {formatShortWeekdayDateWita(run.target_date)}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-text-muted">
                            {processedTimeWita && (
                              <span className="font-medium">
                                {processedTimeWita}
                              </span>
                            )}
                            {isOldHistory ? (
                              <>
                                {processedTimeWita && (
                                  <span aria-hidden="true">•</span>
                                )}
                                <span className="inline-flex items-center gap-1 font-medium text-text-muted">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full bg-brand-primary"
                                    aria-hidden="true"
                                  />
                                  <span>Riwayat lama</span>
                                </span>
                              </>
                            ) : isTomorrow && run.status === 'succeeded' ? (
                              <>
                                {processedTimeWita && (
                                  <span aria-hidden="true">•</span>
                                )}
                                <span className="inline-flex items-center gap-1 font-semibold text-brand-secondary/80">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full bg-brand-primary"
                                    aria-hidden="true"
                                  />
                                  <span>Target Esok Hari</span>
                                </span>
                              </>
                            ) : run.status === 'failed' ? (
                              <>
                                {processedTimeWita && (
                                  <span aria-hidden="true">•</span>
                                )}
                                <span className="font-medium text-brand-accent">
                                  Gagal diproses
                                </span>
                              </>
                            ) : run.status === 'processing' ? (
                              <>
                                {processedTimeWita && (
                                  <span aria-hidden="true">•</span>
                                )}
                                <span>Sedang diproses</span>
                              </>
                            ) : !processedTimeWita ? (
                              <span>Arsip tersimpan</span>
                            ) : null}
                          </div>
                        </td>

                        {/* Kolom 2-4: Banana Strudel, Banana Nugget, Banana Cake */}
                        {PRODUCT_COLUMNS.map((col) => {
                          const item =
                            run.status === 'succeeded'
                              ? findProductItem(run.items, col.key)
                              : null;
                          const recommended = toSafeNumber(
                            item?.recommended_quantity,
                          );
                          const demand = toSafeNumber(item?.predicted_demand);
                          const unit = item?.unit_label || 'pcs';

                          return (
                            <td
                              key={col.key}
                              className="px-4 py-4 whitespace-nowrap align-top"
                            >
                              {item && recommended !== null ? (
                                <div>
                                  <p className="font-bold text-brand-secondary">
                                    {formatInteger(recommended)} {unit}
                                  </p>
                                  {demand !== null && (
                                    <p className="mt-0.5 text-[11px] text-text-muted">
                                      Prediksi: {formatDecimal(demand, 1)}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-text-muted">—</span>
                              )}
                            </td>
                          );
                        })}

                        {/* Kolom 5: Sumber Penjelasan */}
                        <td className="px-4 py-4 whitespace-nowrap align-top">
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${sourceBadge.className}`}
                            >
                              <SourceIcon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  sourceBadge.spin ? 'animate-spin' : ''
                                }`}
                                aria-hidden="true"
                              />
                              <span>{sourceBadge.label}</span>
                            </span>
                            {sourceBadge.subtext && (
                              <p className="text-[10.5px] text-text-muted">
                                {sourceBadge.subtext}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Kolom 6: Aksi Expand / Collapse */}
                        <td className="px-4 py-4 text-right whitespace-nowrap align-top">
                          <button
                            type="button"
                            onClick={() => onToggleExpand(run.id)}
                            aria-expanded={isExpanded}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                              isExpanded
                                ? 'bg-brand-secondary text-neutral-surface shadow-2xs'
                                : 'border border-neutral-border bg-neutral-surface text-brand-secondary hover:bg-brand-yellow-soft'
                            }`}
                          >
                            <span>
                              {isExpanded
                                ? 'Tutup Penjelasan'
                                : 'Lihat Penjelasan'}
                            </span>
                            {isExpanded ? (
                              <ChevronUp
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDown
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Baris Expandable Inline: Snapshot Arsip Basis Data */}
                      {isExpanded && (
                        <tr className="bg-neutral-surface">
                          <td colSpan={6} className="px-3 pb-5 pt-2">
                            <HistorySnapshotPanel
                              run={run}
                              detail={detailCache[run.id] || null}
                              isLoading={detailLoadingId === run.id}
                              error={detailErrorById[run.id] || null}
                              onRetryDetail={() => onRetryDetail(run.id)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Kartu Mobile (< md, bebas horizontal scroll di 390px) */}
          <div className="space-y-3 md:hidden">
            {filteredItems.map((run) => {
              const isExpanded = expandedRunId === run.id;
              const sourceBadge = getSourceBadge(run);
              const SourceIcon = sourceBadge.icon;
              const isOldHistory =
                run.data_quality?.operational_ready === false ||
                (toSafeNumber(run.data_age_days) ?? 0) > 1 ||
                Boolean(run.note);
              const processedTimeWita = formatTimeWita(
                run.completed_at || run.created_at,
              );

              return (
                <article
                  key={run.id}
                  className="rounded-[20px] border border-neutral-border bg-neutral-bg/45 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[14px] leading-5 font-bold text-brand-secondary">
                        {formatShortWeekdayDateWita(run.target_date)}
                      </p>
                      {(processedTimeWita || isOldHistory) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-text-muted">
                          {processedTimeWita && <span>{processedTimeWita}</span>}
                          {processedTimeWita && isOldHistory && (
                            <span aria-hidden="true">•</span>
                          )}
                          {isOldHistory && (
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-brand-primary"
                                aria-hidden="true"
                              />
                              <span>Riwayat lama</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${sourceBadge.className}`}
                    >
                      <SourceIcon
                        className={`h-3 w-3 shrink-0 ${
                          sourceBadge.spin ? 'animate-spin' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>{sourceBadge.label}</span>
                    </span>
                  </div>

                  {/* Strip 3 Produk (Warna dari productColors.js) */}
                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-neutral-border/70 bg-neutral-surface p-2.5 text-center">
                    {PRODUCT_COLUMNS.map((col) => {
                      const item =
                        run.status === 'succeeded'
                          ? findProductItem(run.items, col.key)
                          : null;
                      const recommended = toSafeNumber(
                        item?.recommended_quantity,
                      );
                      const unit = item?.unit_label || 'pcs';

                      return (
                        <div key={col.key} className="min-w-0 space-y-0.5">
                          <p className="inline-flex items-center justify-center gap-1 text-[10.5px] font-medium text-text-muted">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: col.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{col.shortLabel}</span>
                          </p>
                          <p className="text-[13px] font-bold text-brand-secondary truncate">
                            {item && recommended !== null
                              ? `${formatInteger(recommended)} ${unit}`
                              : '—'}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tombol Toggle Inline */}
                  <button
                    type="button"
                    onClick={() => onToggleExpand(run.id)}
                    aria-expanded={isExpanded}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                      isExpanded
                        ? 'bg-brand-secondary text-neutral-surface'
                        : 'border border-neutral-border bg-neutral-surface text-brand-secondary hover:bg-brand-yellow-soft'
                    }`}
                  >
                    <span>
                      {isExpanded ? 'Tutup Penjelasan' : 'Lihat Penjelasan'}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  {/* Panel Snapshot Inline di Mobile */}
                  {isExpanded && (
                    <HistorySnapshotPanel
                      run={run}
                      detail={detailCache[run.id] || null}
                      isLoading={detailLoadingId === run.id}
                      error={detailErrorById[run.id] || null}
                      onRetryDetail={() => onRetryDetail(run.id)}
                    />
                  )}
                </article>
              );
            })}
          </div>

          {/* Pagination Bar (Gaya Mockup Figma dengan Tombol Halaman Bulat Kuning) */}
          <div className="pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-neutral-border/70">
            <p className="text-label-caption text-text-muted">
              Menampilkan{' '}
              <strong className="font-semibold text-brand-secondary">
                {formatInteger(startRow)} – {formatInteger(endRow)}
              </strong>{' '}
              dari{' '}
              <strong className="font-semibold text-brand-secondary">
                {formatInteger(total)}
              </strong>{' '}
              catatan rekomendasi
            </p>

            <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 rounded-full border border-neutral-border bg-neutral-surface px-3 py-1.5 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-bg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>

              {pageNumbers.map((pageNum, idx) => {
                const prevPage = pageNumbers[idx - 1];
                const showEllipsis = prevPage && pageNum - prevPage > 1;
                const isActive = pageNum === page;

                return (
                  <Fragment key={pageNum}>
                    {showEllipsis && (
                      <span className="px-1 text-label-caption text-text-muted">
                        …
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onPageChange(pageNum)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-brand-primary text-brand-secondary shadow-2xs'
                          : 'text-text-muted hover:bg-neutral-bg hover:text-brand-secondary'
                      }`}
                    >
                      {pageNum}
                    </button>
                  </Fragment>
                );
              })}

              <button
                type="button"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 rounded-full border border-neutral-border bg-neutral-surface px-3 py-1.5 text-[12px] font-semibold text-brand-secondary hover:bg-neutral-bg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
