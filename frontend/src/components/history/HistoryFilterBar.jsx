import { useState } from 'react';
import {
  Calendar,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  formatCompactDateRange,
  getDaysBetweenIso,
} from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'succeeded', label: 'Berhasil' },
  { value: 'failed', label: 'Gagal' },
  { value: 'processing', label: 'Memproses' },
];

const PERIOD_OPTIONS = [
  { key: 'all', label: 'Semua Tanggal' },
  { key: '7d', label: '7 Hari Terakhir' },
  { key: '30d', label: '30 Hari Terakhir' },
  { key: 'custom', label: 'Rentang Kustom' },
];

export default function HistoryFilterBar({
  status,
  onSelectStatus,
  periodKey,
  onSelectPeriod,
  dateFrom,
  dateTo,
  defaultDraftDateIso,
  onApplyCustomRange,
  hasActiveFilters,
  onResetFilters,
}) {
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(dateFrom || defaultDraftDateIso);
  const [draftTo, setDraftTo] = useState(dateTo || defaultDraftDateIso);
  const [rangeError, setRangeError] = useState('');

  const activeRangeText =
    periodKey !== 'all' && dateFrom && dateTo
      ? formatCompactDateRange(dateFrom, dateTo)
      : '';

  const handlePeriodChange = (nextKey) => {
    setRangeError('');
    if (nextKey === 'custom') {
      setDraftFrom(dateFrom || defaultDraftDateIso);
      setDraftTo(dateTo || defaultDraftDateIso);
      setIsCustomOpen(true);
      return;
    }
    setIsCustomOpen(false);
    onSelectPeriod(nextKey);
  };

  const handleApplyCustom = (event) => {
    event.preventDefault();
    setRangeError('');

    if (!draftFrom || !draftTo) {
      setRangeError('Pilih tanggal mulai dan tanggal akhir terlebih dahulu.');
      return;
    }

    if (draftFrom > draftTo) {
      setRangeError('Tanggal mulai tidak boleh melebihi tanggal akhir.');
      return;
    }

    if (getDaysBetweenIso(draftFrom, draftTo) > 366) {
      setRangeError('Rentang tanggal maksimal 366 hari sesuai kontrak API.');
      return;
    }

    onApplyCustomRange(draftFrom, draftTo);
    setIsCustomOpen(false);
  };

  const handleReset = () => {
    setIsCustomOpen(false);
    setRangeError('');
    onResetFilters();
  };

  return (
    <section
      aria-label="Filter riwayat prediksi"
      className="rounded-[22px] border border-neutral-border bg-neutral-surface p-4 md:p-5 shadow-2xs space-y-3"
    >
      {/* Baris Filter Desktop (md+) */}
      <div className="hidden md:flex md:flex-wrap md:items-center md:justify-between gap-3">
        {/* Status Pills */}
        <div
          role="group"
          aria-label="Filter status prediksi"
          className="inline-flex flex-wrap items-center rounded-full border border-neutral-border bg-neutral-bg p-1 gap-0.5"
        >
          {STATUS_OPTIONS.map((option) => {
            const isActive = status === option.value;
            return (
              <button
                key={option.value || 'all'}
                type="button"
                onClick={() => onSelectStatus(option.value)}
                className={`rounded-full px-3.5 py-1.5 text-[12px] leading-4 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-2xs'
                    : 'text-text-muted font-medium hover:text-brand-secondary'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Date Period Dropdown + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <label htmlFor="desktop-history-period" className="sr-only">
              Filter Rentang Tanggal Target
            </label>
            <Calendar
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <select
              id="desktop-history-period"
              value={isCustomOpen ? 'custom' : periodKey}
              onChange={(event) => handlePeriodChange(event.target.value)}
              className="appearance-none rounded-full border border-neutral-border bg-neutral-bg pl-8 pr-8 py-2 text-[12px] font-semibold text-brand-secondary outline-none focus:border-brand-secondary focus:bg-neutral-surface cursor-pointer"
            >
              {PERIOD_OPTIONS.map((option) => (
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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-border bg-neutral-surface px-3.5 py-2 text-[12px] font-semibold text-brand-accent hover:bg-brand-accent/8 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </div>

      {/* Baris Filter Mobile (< md, 2 dropdown pill bersih pada 390px) */}
      <div className="space-y-2.5 md:hidden">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative">
            <label htmlFor="mobile-history-status" className="sr-only">
              Filter Status
            </label>
            <select
              id="mobile-history-status"
              value={status}
              onChange={(event) => onSelectStatus(event.target.value)}
              className="w-full appearance-none rounded-full border border-neutral-border bg-neutral-bg pl-3.5 pr-8 py-2.5 text-[12.5px] font-semibold text-brand-secondary outline-none focus:border-brand-secondary focus:bg-neutral-surface"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value || 'all'} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
          </div>

          <div className="relative">
            <label htmlFor="mobile-history-period" className="sr-only">
              Filter Tanggal Target
            </label>
            <select
              id="mobile-history-period"
              value={isCustomOpen ? 'custom' : periodKey}
              onChange={(event) => handlePeriodChange(event.target.value)}
              className="w-full appearance-none rounded-full border border-neutral-border bg-neutral-bg pl-3.5 pr-8 py-2.5 text-[12.5px] font-semibold text-brand-secondary outline-none focus:border-brand-secondary focus:bg-neutral-surface"
            >
              {PERIOD_OPTIONS.map((option) => (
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

        {(hasActiveFilters || activeRangeText) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] px-1">
            <span className="text-text-muted">
              {activeRangeText ? (
                <>
                  Target:{' '}
                  <strong className="font-semibold text-brand-secondary">
                    {activeRangeText}
                  </strong>
                </>
              ) : (
                'Filter aktif'
              )}
            </span>

            <div className="flex items-center gap-3">
              {periodKey !== 'all' && (
                <button
                  type="button"
                  onClick={() => handlePeriodChange('custom')}
                  className="inline-flex items-center gap-1 font-semibold text-brand-secondary cursor-pointer"
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  <span>Ubah tanggal</span>
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 font-semibold text-brand-accent cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Info Rentang Tanggal Aktif (Desktop) */}
      {activeRangeText && !isCustomOpen && (
        <div className="hidden md:flex items-center justify-between gap-2 text-[11.5px] text-text-muted border-t border-neutral-border/70 pt-2.5">
          <span>
            Filter tanggal target aktif:{' '}
            <strong className="font-semibold text-brand-secondary">
              {activeRangeText}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => handlePeriodChange('custom')}
            className="font-semibold text-brand-secondary hover:underline cursor-pointer"
          >
            Ubah rentang tanggal
          </button>
        </div>
      )}

      {/* Panel Tanggal Kustom (target_date: date_from <= date_to, maks 366 hari) */}
      {isCustomOpen && (
        <form
          onSubmit={handleApplyCustom}
          className="rounded-2xl border border-neutral-border bg-neutral-bg p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="history-filter-from"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Tanggal Target Awal
              </label>
              <input
                id="history-filter-from"
                type="date"
                value={draftFrom}
                onChange={(event) => {
                  setDraftFrom(event.target.value);
                  setRangeError('');
                }}
                className="w-full rounded-xl border border-neutral-border bg-neutral-surface px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary"
              />
            </div>

            <div className="flex-1 space-y-1">
              <label
                htmlFor="history-filter-to"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Tanggal Target Akhir
              </label>
              <input
                id="history-filter-to"
                type="date"
                value={draftTo}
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
    </section>
  );
}
