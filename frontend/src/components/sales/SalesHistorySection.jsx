import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { getProductColor } from '../../constants/productColors';
import { getProductMeta } from '../../constants/products';
import {
  formatCompactDateRange,
  formatDecimal,
  formatInteger,
  formatRupiah,
  formatShortDateWita,
  getDaysBetweenIso,
  toSafeNumber,
} from '../../utils/formatters';

const HISTORY_PERIOD_OPTIONS = [
  { key: 'all', label: 'Semua Tanggal' },
  { key: '7d', label: '7 Hari Terakhir' },
  { key: '14d', label: '14 Hari Terakhir' },
  { key: '30d', label: '30 Hari Terakhir' },
  { key: 'custom', label: 'Rentang Kustom' },
];

function getWasteBadgeStyle(wasteQty, producedQty) {
  if (wasteQty === null || wasteQty === undefined) {
    return {
      text: '—',
      mobileText: 'Sisa: —',
      className: 'bg-neutral-bg text-text-muted',
      dotClass: 'bg-text-muted/50',
      isCriticalRow: false,
    };
  }

  const rate =
    producedQty !== null && producedQty > 0
      ? (wasteQty / producedQty) * 100
      : 0;
  const isCritical = rate >= 15 || wasteQty >= 10;
  const isLow = wasteQty === 0 || rate <= 6;

  const badgeClass = isCritical
    ? 'bg-brand-accent/12 text-brand-accent'
    : isLow
      ? 'bg-brand-yellow-soft/75 text-brand-secondary'
      : 'bg-brand-primary/30 text-brand-secondary';

  const dotClass = isCritical
    ? 'bg-brand-accent'
    : isLow
      ? 'bg-brand-secondary/60'
      : 'bg-brand-secondary';

  return {
    text: `${formatInteger(wasteQty)} pcs (${formatDecimal(rate, 1)}%)`,
    mobileText: `Sisa: ${formatInteger(wasteQty)} pcs`,
    className: badgeClass,
    dotClass,
    isCriticalRow: rate >= 20,
  };
}

/* ------------------------------------------------------------------ */
/* Tombol aksi baris                                                   */
/* ------------------------------------------------------------------ */

const ACTION_BASE =
  'inline-flex items-center justify-center gap-1.5 font-semibold transition-all duration-150 cursor-pointer ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 active:scale-[0.97] ' +
  'motion-reduce:transition-none motion-reduce:active:scale-100';

const ACTION_TONES = {
  edit:
    'bg-neutral-bg text-brand-secondary hover:bg-brand-yellow-soft ' +
    'focus-visible:ring-brand-secondary',
  delete:
    'bg-brand-accent/8 text-brand-accent hover:bg-brand-accent hover:text-neutral-surface ' +
    'focus-visible:ring-brand-accent',
};

function RowActionButton({ tone, icon: Icon, label, ariaLabel, onClick, size }) {
  const sizeClass =
    size === 'lg'
      ? 'min-h-11 rounded-xl px-4 text-[13px]'
      : 'h-8 rounded-full px-3 text-[12px]';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`${ACTION_BASE} ${ACTION_TONES[tone]} ${sizeClass}`}
    >
      <Icon
        className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}

function DesktopRowSkeleton() {
  return (
    <tr className="animate-pulse">
      <td className="px-4 py-3.5">
        <div className="h-4 w-24 rounded bg-neutral-border/70" />
      </td>
      <td className="px-4 py-3.5">
        <div className="h-4 w-32 rounded bg-neutral-border" />
      </td>
      <td className="px-4 py-3.5">
        <div className="h-4 w-14 rounded bg-neutral-border/70 ml-auto" />
      </td>
      <td className="px-4 py-3.5">
        <div className="h-4 w-14 rounded bg-neutral-border/70 ml-auto" />
      </td>
      <td className="px-4 py-3.5">
        <div className="h-6 w-24 rounded-full bg-neutral-border/70 mx-auto" />
      </td>
      <td className="px-4 py-3.5">
        <div className="h-4 w-24 rounded bg-neutral-border ml-auto" />
      </td>
      <td className="px-4 py-3.5">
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
          <div className="h-3 w-20 rounded bg-neutral-border/70" />
        </div>
        <div className="h-6 w-20 rounded-full bg-neutral-border/70" />
      </div>
      <div className="h-14 w-full rounded-2xl bg-neutral-bg" />
      <div className="grid grid-cols-2 gap-2.5">
        <div className="h-11 rounded-xl bg-neutral-bg" />
        <div className="h-11 rounded-xl bg-neutral-bg" />
      </div>
    </div>
  );
}

export default function SalesHistorySection({
  products,
  salesState,
  selectedProductId,
  onSelectProduct,
  periodKey,
  onSelectPeriod,
  dateFrom,
  dateTo,
  maxDateIso,
  onApplyCustomRange,
  onPageChange,
  onRetry,
  onEditSale,
  onDeleteSale,
}) {
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(dateFrom || maxDateIso);
  const [draftTo, setDraftTo] = useState(dateTo || maxDateIso);
  const [rangeError, setRangeError] = useState('');

  const items = salesState.items || [];
  const meta = salesState.meta || { page: 1, limit: 20, total: 0 };
  const total = toSafeNumber(meta.total) ?? 0;
  const page = toSafeNumber(meta.page) ?? 1;
  const limit = toSafeNumber(meta.limit) ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = total === 0 ? 0 : Math.min(page * limit, total);

  const activePeriodLabel =
    periodKey === 'all'
      ? 'Semua Tanggal'
      : dateFrom && dateTo
        ? `${
            HISTORY_PERIOD_OPTIONS.find((opt) => opt.key === periodKey)?.label ||
            'Rentang'
          } (${formatCompactDateRange(dateFrom, dateTo)})`
        : 'Semua Tanggal';

  const handlePeriodSelect = (nextKey) => {
    setRangeError('');
    if (nextKey === 'custom') {
      setDraftFrom(dateFrom || maxDateIso);
      setDraftTo(dateTo || maxDateIso);
      setIsCustomOpen(true);
      return;
    }
    setIsCustomOpen(false);
    onSelectPeriod(nextKey);
  };

  const handleCustomSubmit = (event) => {
    event.preventDefault();
    setRangeError('');

    if (!draftFrom || !draftTo) {
      setRangeError('Pilih tanggal mulai dan tanggal akhir.');
      return;
    }
    if (draftFrom > maxDateIso || draftTo > maxDateIso) {
      setRangeError('Tanggal tidak boleh melewati hari ini (WITA).');
      return;
    }
    if (draftFrom > draftTo) {
      setRangeError('Tanggal awal tidak boleh melebihi tanggal akhir.');
      return;
    }
    if (getDaysBetweenIso(draftFrom, draftTo) > 366) {
      setRangeError('Rentang tanggal maksimal 366 hari.');
      return;
    }

    onApplyCustomRange(draftFrom, draftTo);
    setIsCustomOpen(false);
  };

  return (
    <section
      aria-label="Riwayat data penjualan tercatat"
      className="space-y-4 md:rounded-[28px] md:border md:border-neutral-border md:bg-neutral-surface md:p-6 md:shadow-2xs"
    >
      {/* Header & Filter Desktop (md+) */}
      <div className="hidden md:flex md:flex-wrap md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-heading-2 text-brand-secondary">
            Riwayat Data Penjualan Tercatat
          </h2>
          <p className="text-label-caption text-text-muted">
            Daftar transaksi harian untuk analisis dashboard dan validasi model
            SPK.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter riwayat berdasarkan produk"
            className="inline-flex items-center rounded-full border border-neutral-border bg-neutral-bg p-1 gap-0.5"
          >
            <button
              type="button"
              onClick={() => onSelectProduct('')}
              className={`rounded-full px-3.5 py-1.5 text-[12px] leading-4 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary ${
                selectedProductId === ''
                  ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-2xs'
                  : 'text-text-muted font-medium hover:text-brand-secondary'
              }`}
            >
              Semua Produk
            </button>
            {products.map((product) => {
              const isActive = selectedProductId === product.id;
              const dotColor = getProductColor(product.name);
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct(product.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] leading-4 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary ${
                    isActive
                      ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-2xs'
                      : 'text-text-muted font-medium hover:text-brand-secondary'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0 ring-1 ring-neutral-surface/40"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span>{product.name}</span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <label htmlFor="desktop-sales-period" className="sr-only">
              Filter Periode Tanggal
            </label>
            <Calendar
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <select
              id="desktop-sales-period"
              value={isCustomOpen ? 'custom' : periodKey}
              onChange={(event) => handlePeriodSelect(event.target.value)}
              className="appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-8 pr-8 py-2 text-[12px] font-medium text-brand-secondary outline-none focus:border-brand-secondary cursor-pointer"
            >
              {HISTORY_PERIOD_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Header & Filter Mobile (< md) */}
      <div className="space-y-3 md:hidden">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-heading-3 text-brand-secondary">
            Riwayat Data Penjualan
          </h2>
          <span className="rounded-full bg-neutral-bg px-2.5 py-1 text-label-caption font-medium text-text-muted">
            {formatInteger(total)} catatan
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative">
            <label htmlFor="mobile-sales-product" className="sr-only">
              Filter Produk
            </label>
            <select
              id="mobile-sales-product"
              value={selectedProductId}
              onChange={(event) => onSelectProduct(event.target.value)}
              className="w-full appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-3.5 pr-8 py-2.5 text-[12.5px] font-medium text-brand-secondary outline-none focus:border-brand-secondary"
            >
              <option value="">Semua Produk</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>

          <div className="relative">
            <label htmlFor="mobile-sales-period" className="sr-only">
              Filter Periode
            </label>
            <select
              id="mobile-sales-period"
              value={isCustomOpen ? 'custom' : periodKey}
              onChange={(event) => handlePeriodSelect(event.target.value)}
              className="w-full appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-3.5 pr-8 py-2.5 text-[12.5px] font-medium text-brand-secondary outline-none focus:border-brand-secondary"
            >
              {HISTORY_PERIOD_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>
        </div>

        {periodKey !== 'all' && (
          <div className="flex items-center justify-between text-[11.5px] text-text-muted px-1">
            <span>{activePeriodLabel}</span>
            <button
              type="button"
              onClick={() => handlePeriodSelect('custom')}
              className="inline-flex items-center gap-1 font-semibold text-brand-secondary cursor-pointer"
            >
              <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              <span>Ubah rentang</span>
            </button>
          </div>
        )}
      </div>

      {/* Panel Rentang Tanggal Kustom */}
      {isCustomOpen && (
        <form
          onSubmit={handleCustomSubmit}
          className="rounded-2xl border border-neutral-border bg-neutral-bg p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="history-date-from"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Dari Tanggal
              </label>
              <input
                id="history-date-from"
                type="date"
                value={draftFrom}
                max={maxDateIso}
                onChange={(event) => {
                  setDraftFrom(event.target.value);
                  setRangeError('');
                }}
                className="w-full rounded-xl border border-neutral-border bg-neutral-surface px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary"
              />
            </div>

            <div className="flex-1 space-y-1">
              <label
                htmlFor="history-date-to"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Sampai Tanggal (Maks. Hari Ini WITA)
              </label>
              <input
                id="history-date-to"
                type="date"
                value={draftTo}
                max={maxDateIso}
                onChange={(event) => {
                  setDraftTo(event.target.value);
                  setRangeError('');
                }}
                className="w-full rounded-xl border border-neutral-border bg-neutral-surface px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
              >
                Terapkan
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomOpen(false);
                  setRangeError('');
                }}
                className="rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2 text-label-caption font-medium text-text-muted hover:text-brand-secondary cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>

          {rangeError && (
            <p className="text-label-caption font-medium text-brand-accent">
              {rangeError}
            </p>
          )}
        </form>
      )}

      {/* Info Rentang Aktif di Desktop */}
      {periodKey !== 'all' && dateFrom && dateTo && (
        <div className="hidden md:flex items-center justify-between text-[11.5px] text-text-muted border-b border-neutral-border/60 pb-2">
          <span>
            Filter aktif:{' '}
            <strong className="font-semibold text-brand-secondary">
              {activePeriodLabel}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => handlePeriodSelect('all')}
            className="font-semibold text-brand-secondary hover:underline cursor-pointer"
          >
            Reset filter tanggal
          </button>
        </div>
      )}

      {/* State: Error */}
      {salesState.error ? (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/25 bg-brand-accent/8 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-body-medium font-semibold">
                Gagal memuat riwayat data penjualan
              </p>
              <p className="text-label-caption text-brand-accent/90">
                {salesState.error.message}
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
      ) : salesState.loading ? (
        <>
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-neutral-border">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-bg/70 text-[11.5px] text-text-muted">
                  <th className="px-4 py-3 font-semibold">Tanggal Transaksi</th>
                  <th className="px-4 py-3 font-semibold">Nama Produk</th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Jumlah Produksi
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Jumlah Terjual
                  </th>
                  <th className="px-4 py-3 font-semibold text-center">
                    Sisa (Waste)
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Total Harga (Rp)
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-border/60">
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
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-border bg-neutral-surface md:bg-neutral-bg/60 py-10 px-5 text-center space-y-2.5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-body-medium font-semibold text-brand-secondary">
            Belum ada catatan penjualan ditemukan
          </p>
          <p className="text-label-caption text-text-muted max-w-md mx-auto">
            Mulai catat penjualan harian lewat formulir di atas atau unggah file
            rekap CSV/XLSX sesuai template.
          </p>
        </div>
      ) : (
        <>
          {/* Tabel Desktop (md+) */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-neutral-border">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-neutral-bg/70 text-[11.5px] text-text-muted">
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Tanggal Transaksi
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">
                    Nama Produk
                  </th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Jumlah Produksi
                  </th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Jumlah Terjual
                  </th>
                  <th className="px-4 py-3 font-semibold text-center whitespace-nowrap">
                    Sisa (Waste)
                  </th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Total Harga (Rp)
                  </th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-border/60 text-[13px]">
                {items.map((sale) => {
                  const metaProduct = getProductMeta(
                    sale.product_name || sale.product_id,
                  );
                  const dotColor = getProductColor(sale.product_name);
                  const unit = sale.unit_label || metaProduct?.unit_label || 'pcs';
                  const produced = toSafeNumber(sale.quantity_produced);
                  const sold = toSafeNumber(sale.quantity_sold);
                  const waste = toSafeNumber(sale.waste_quantity);
                  const wasteStyle = getWasteBadgeStyle(waste, produced);
                  const rowLabel = `${sale.product_name}, ${formatShortDateWita(sale.sale_date)}`;

                  return (
                    <tr
                      key={sale.id}
                      className={`transition-colors hover:bg-neutral-bg/70 ${
                        wasteStyle.isCriticalRow ? 'bg-brand-accent/[0.03]' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 text-text-muted whitespace-nowrap">
                        {formatShortDateWita(sale.sale_date)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-brand-secondary whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: dotColor }}
                            aria-hidden="true"
                          />
                          <span>{sale.product_name}</span>
                          {sale.is_inferred_zero === true && (
                            <span
                              title="Baris nol asumsi dari impor dataset DS (tanpa penjualan tercatat). Ubah bila perlu dikoreksi."
                              className="rounded-full border border-neutral-border bg-neutral-bg px-2 py-0.5 text-[10px] font-semibold text-text-muted"
                            >
                              Nol asumsi
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right text-text-muted whitespace-nowrap tabular-nums">
                        {produced !== null
                          ? `${formatInteger(produced)} ${unit}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-brand-secondary whitespace-nowrap tabular-nums">
                        {sold !== null ? `${formatInteger(sold)} ${unit}` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${wasteStyle.className}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${wasteStyle.dotClass}`}
                            aria-hidden="true"
                          />
                          {wasteStyle.text}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-brand-secondary whitespace-nowrap tabular-nums">
                        {formatRupiah(sale.total_amount)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <RowActionButton
                            tone="edit"
                            icon={Pencil}
                            label="Ubah"
                            ariaLabel={`Ubah penjualan ${rowLabel}`}
                            onClick={() => onEditSale(sale)}
                          />
                          <RowActionButton
                            tone="delete"
                            icon={Trash2}
                            label="Hapus"
                            ariaLabel={`Hapus penjualan ${rowLabel}`}
                            onClick={() => onDeleteSale(sale)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Kartu Riwayat Mobile (< md) */}
          <div className="space-y-3 md:hidden">
            {items.map((sale) => {
              const dotColor = getProductColor(sale.product_name);
              const produced = toSafeNumber(sale.quantity_produced);
              const sold = toSafeNumber(sale.quantity_sold);
              const waste = toSafeNumber(sale.waste_quantity);
              const wasteStyle = getWasteBadgeStyle(waste, produced);
              const rowLabel = `${sale.product_name}, ${formatShortDateWita(sale.sale_date)}`;
              const soldPct =
                produced !== null && produced > 0 && sold !== null
                  ? Math.min(100, Math.max(0, (sold / produced) * 100))
                  : null;

              return (
                <article
                  key={sale.id}
                  className="rounded-[22px] border border-neutral-border bg-neutral-surface p-4 shadow-2xs space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <h3 className="text-[15px] leading-5 font-bold text-brand-secondary truncate">
                          {sale.product_name}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <p className="text-label-caption text-text-muted">
                            {formatShortDateWita(sale.sale_date)}
                          </p>
                          {sale.is_inferred_zero === true && (
                            <span
                              title="Baris nol asumsi dari impor dataset DS (tanpa penjualan tercatat)."
                              className="rounded-full border border-neutral-border bg-neutral-bg px-2 py-0.5 text-[10px] font-semibold text-text-muted"
                            >
                              Nol asumsi
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${wasteStyle.className}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${wasteStyle.dotClass}`}
                        aria-hidden="true"
                      />
                      {wasteStyle.mobileText}
                    </span>
                  </div>

                  {/* Ringkasan 3 Metrik + bar terjual */}
                  <div className="rounded-2xl bg-neutral-bg px-3 py-3 space-y-2.5">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="min-w-0">
                        <p className="text-[10.5px] text-text-muted">Produksi</p>
                        <p className="text-[13.5px] font-bold text-brand-secondary truncate tabular-nums">
                          {produced !== null ? formatInteger(produced) : '—'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10.5px] text-text-muted">Terjual</p>
                        <p className="text-[13.5px] font-bold text-brand-secondary truncate tabular-nums">
                          {sold !== null ? formatInteger(sold) : '—'}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10.5px] text-text-muted">Total</p>
                        <p className="text-[12.5px] font-bold text-brand-secondary truncate tabular-nums">
                          {formatRupiah(sale.total_amount)}
                        </p>
                      </div>
                    </div>
                    {soldPct !== null && (
                      <div
                        className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-border/70"
                        role="img"
                        aria-label={`${formatDecimal(soldPct, 0)}% dari produksi terjual`}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${soldPct}%`,
                            backgroundColor: dotColor,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Aksi Ubah & Hapus */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <RowActionButton
                      tone="edit"
                      size="lg"
                      icon={Pencil}
                      label="Ubah"
                      ariaLabel={`Ubah penjualan ${rowLabel}`}
                      onClick={() => onEditSale(sale)}
                    />
                    <RowActionButton
                      tone="delete"
                      size="lg"
                      icon={Trash2}
                      label="Hapus"
                      ariaLabel={`Hapus penjualan ${rowLabel}`}
                      onClick={() => onDeleteSale(sale)}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Bar */}
          <div className="pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-label-caption text-text-muted">
              Menampilkan{' '}
              <strong className="font-semibold text-brand-secondary tabular-nums">
                {formatInteger(startRow)} – {formatInteger(endRow)}
              </strong>{' '}
              dari{' '}
              <strong className="font-semibold text-brand-secondary tabular-nums">
                {formatInteger(total)}
              </strong>{' '}
              catatan penjualan
            </p>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={() => onPageChange(page - 1)}
                disabled={page <= 1}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-neutral-border bg-neutral-surface pl-2.5 pr-3.5 text-[12px] font-semibold text-brand-secondary transition-all hover:bg-neutral-bg active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sebelumnya</span>
              </button>
              <span className="rounded-full bg-neutral-bg px-3 py-1.5 text-label-caption font-medium text-text-muted tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => onPageChange(page + 1)}
                disabled={page >= totalPages}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-neutral-border bg-neutral-surface pl-3.5 pr-2.5 text-[12px] font-semibold text-brand-secondary transition-all hover:bg-neutral-bg active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-secondary disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100"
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