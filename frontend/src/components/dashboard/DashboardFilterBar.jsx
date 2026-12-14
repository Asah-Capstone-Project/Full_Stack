import { useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { getProductColor } from '../../constants/productColors';
import {
  DASHBOARD_PERIOD_PRESETS,
  formatCompactDateRange,
  formatShortDateWita,
  getDaysBetweenIso,
} from '../../utils/formatters';

export default function DashboardFilterBar({
  products,
  selectedProductId,
  onSelectProduct,
  periodPreset,
  onSelectPreset,
  dateFrom,
  dateTo,
  maxDateIso,
  lastSaleDate,
  onApplyCustomRange,
}) {
  const [draftFrom, setDraftFrom] = useState(dateFrom);
  const [draftTo, setDraftTo] = useState(dateTo);
  const [rangeError, setRangeError] = useState('');
  const [isCustomPanelOpen, setIsCustomPanelOpen] = useState(false);

  const activePresetMeta =
    DASHBOARD_PERIOD_PRESETS.find((preset) => preset.key === periodPreset) ||
    DASHBOARD_PERIOD_PRESETS[0];

  const compactRange = formatCompactDateRange(dateFrom, dateTo);

  const handlePresetChange = (nextKey) => {
    setRangeError('');
    if (nextKey === 'custom') {
      setDraftFrom(dateFrom);
      setDraftTo(dateTo);
      setIsCustomPanelOpen(true);
      return;
    }
    setIsCustomPanelOpen(false);
    onSelectPreset(nextKey);
  };

  const handleCustomSubmit = (event) => {
    event.preventDefault();
    setRangeError('');

    if (!draftFrom || !draftTo) {
      setRangeError('Pilih tanggal awal dan tanggal akhir.');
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

    const totalDays = getDaysBetweenIso(draftFrom, draftTo);
    if (totalDays > 366) {
      setRangeError('Rentang tanggal maksimal 366 hari.');
      return;
    }

    onApplyCustomRange(draftFrom, draftTo);
    setIsCustomPanelOpen(false);
  };

  return (
    <section aria-label="Filter global dashboard" className="space-y-3">
      {/* Desktop Filter Row (md+) */}
      <div className="hidden md:flex md:flex-wrap md:items-center md:justify-between gap-3">
        {/* Product Pills */}
        <div
          role="group"
          aria-label="Filter produk"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => onSelectProduct('')}
            className={`rounded-full px-4 py-2 text-[12.5px] leading-4 transition-colors cursor-pointer ${
              selectedProductId === ''
                ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-xs'
                : 'bg-neutral-surface text-text-muted border border-neutral-border font-medium hover:text-brand-secondary hover:border-brand-secondary/35'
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
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] leading-4 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-xs'
                    : 'bg-neutral-surface text-text-muted border border-neutral-border font-medium hover:text-brand-secondary hover:border-brand-secondary/35'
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

        {/* Date Preset Selector */}
        <div className="flex flex-col items-end gap-1">
          <div className="inline-flex items-center rounded-full border border-neutral-border bg-neutral-surface p-1 shadow-2xs">
            {DASHBOARD_PERIOD_PRESETS.filter(
              (preset) => preset.key !== 'custom',
            ).map(
              (preset) => {
                const isActive =
                  periodPreset === preset.key && !isCustomPanelOpen;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handlePresetChange(preset.key)}
                    className={`rounded-full px-3 py-1.5 text-[12px] leading-4 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-brand-yellow-soft text-brand-secondary font-semibold'
                        : 'text-text-muted hover:text-brand-secondary font-medium'
                    }`}
                  >
                    {preset.label.replace(' Terakhir', '')}
                  </button>
                );
              },
            )}
            <button
              type="button"
              onClick={() => {
                if (isCustomPanelOpen) {
                  setIsCustomPanelOpen(false);
                } else {
                  handlePresetChange('custom');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] leading-4 transition-colors cursor-pointer ${
                periodPreset === 'custom' || isCustomPanelOpen
                  ? 'bg-brand-secondary text-neutral-surface font-semibold'
                  : 'text-text-muted hover:text-brand-secondary font-medium'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{compactRange}</span>
            </button>
          </div>
          {lastSaleDate && (
            <p className="pr-2 text-[11px] leading-4 text-text-muted">
              Data penjualan tersedia hingga{' '}
              <strong className="font-semibold text-brand-secondary">
                {formatShortDateWita(lastSaleDate)}
              </strong>
            </p>
          )}
        </div>
      </div>

      {/* Mobile Filter Row (< md, 2 dropdown pill berdampingan sesuai mockup Mobile Figma) */}
      <div className="grid grid-cols-2 gap-2.5 md:hidden">
        <div className="relative">
          <label htmlFor="mobile-product-filter" className="sr-only">
            Filter Produk
          </label>
          <select
            id="mobile-product-filter"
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
          <label htmlFor="mobile-period-filter" className="sr-only">
            Filter Periode
          </label>
          <select
            id="mobile-period-filter"
            value={isCustomPanelOpen ? 'custom' : periodPreset}
            onChange={(event) => handlePresetChange(event.target.value)}
            className="w-full appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-3.5 pr-8 py-2.5 text-[12.5px] font-medium text-brand-secondary outline-none focus:border-brand-secondary"
          >
            {DASHBOARD_PERIOD_PRESETS.map((preset) => (
              <option key={preset.key} value={preset.key}>
                {preset.label}
              </option>
            ))}
          </select>
          <Calendar
            className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Ringkasan Rentang Aktif di Mobile */}
      <div className="space-y-1 md:hidden px-1">
        <div className="flex items-center justify-between text-[11.5px] text-text-muted">
          <span>
            {activePresetMeta.label}:{' '}
            <strong className="font-semibold text-brand-secondary">
              {compactRange}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => {
              if (isCustomPanelOpen) {
                setIsCustomPanelOpen(false);
              } else {
                handlePresetChange('custom');
              }
            }}
            className="font-semibold text-brand-secondary cursor-pointer"
          >
            {isCustomPanelOpen ? 'Tutup' : 'Ubah tanggal'}
          </button>
        </div>
        {lastSaleDate && (
          <p className="text-[11px] leading-4 text-text-muted">
            Data penjualan tersedia hingga{' '}
            <strong className="font-semibold text-brand-secondary">
              {formatShortDateWita(lastSaleDate)}
            </strong>
          </p>
        )}
      </div>

      {/* Panel Pemilih Tanggal Kustom (Maks 366 Hari, Maks Hari Ini WITA) */}
      {isCustomPanelOpen && (
        <form
          onSubmit={handleCustomSubmit}
          className="rounded-2xl border border-neutral-border bg-neutral-surface p-4 shadow-xs space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="dashboard-date-from"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Tanggal Mulai
              </label>
              <input
                id="dashboard-date-from"
                type="date"
                value={draftFrom}
                max={maxDateIso}
                onChange={(event) => {
                  setDraftFrom(event.target.value);
                  setRangeError('');
                }}
                className="w-full rounded-xl border border-neutral-border bg-neutral-bg px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary focus:bg-neutral-surface"
              />
            </div>

            <div className="flex-1 space-y-1">
              <label
                htmlFor="dashboard-date-to"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Tanggal Akhir (Maks. Hari Ini WITA)
              </label>
              <input
                id="dashboard-date-to"
                type="date"
                value={draftTo}
                max={maxDateIso}
                onChange={(event) => {
                  setDraftTo(event.target.value);
                  setRangeError('');
                }}
                className="w-full rounded-xl border border-neutral-border bg-neutral-bg px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary focus:bg-neutral-surface"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="rounded-xl bg-brand-secondary px-4 py-2.5 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
              >
                Terapkan
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsCustomPanelOpen(false);
                  setRangeError('');
                }}
                className="rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2.5 text-label-caption font-medium text-text-muted hover:text-brand-secondary cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>

          {rangeError && (
            <p className="text-label-caption text-brand-accent font-medium">
              {rangeError}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
