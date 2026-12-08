import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import HistoryListSection from '../components/history/HistoryListSection';
import HistorySummaryCards from '../components/history/HistorySummaryCards';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import {
  getPredictionById,
  getPredictions,
} from '../services/predictionService';
import {
  addDaysIso,
  formatCompactDateRange,
  formatInteger,
  getDaysBetweenIso,
  getTodayWitaIso,
  toSafeNumber,
} from '../utils/formatters';

const HISTORY_PAGE_LIMIT = 20;

const PERIOD_OPTIONS = [
  { key: 'all', label: 'Semua Tanggal' },
  { key: '7d', label: '7 Hari Terakhir' },
  { key: '30d', label: '30 Hari Terakhir' },
  { key: 'custom', label: 'Rentang Kustom' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'succeeded', label: 'Berhasil' },
  { value: 'failed', label: 'Gagal' },
  { value: 'processing', label: 'Memproses' },
];

function normalizeHistoryError(err) {
  const code = err?.code || ERROR_CODES.INTERNAL_ERROR;
  if (err && typeof err === 'object' && err.message) {
    return {
      code,
      message: err.message,
    };
  }
  return {
    code,
    message: ERROR_MESSAGES[code] || ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
  };
}

function getTargetDatePresetRange(periodKey, todayIso) {
  const tomorrowIso = addDaysIso(todayIso, 1);

  if (periodKey === '7d') {
    return {
      dateFrom: addDaysIso(tomorrowIso, -6),
      dateTo: tomorrowIso,
    };
  }
  if (periodKey === '30d') {
    return {
      dateFrom: addDaysIso(tomorrowIso, -29),
      dateTo: tomorrowIso,
    };
  }
  return { dateFrom: '', dateTo: '' };
}

export default function HistoryPage() {
  const todayWitaIso = useMemo(() => getTodayWitaIso(), []);
  const tomorrowWitaIso = useMemo(
    () => addDaysIso(todayWitaIso, 1),
    [todayWitaIso],
  );

  const [status, setStatus] = useState('');
  const [periodKey, setPeriodKey] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  // Panel tanggal kustom
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(tomorrowWitaIso);
  const [draftTo, setDraftTo] = useState(tomorrowWitaIso);
  const [rangeError, setRangeError] = useState('');

  // Daftar riwayat
  const [historyState, setHistoryState] = useState({
    loading: true,
    items: [],
    meta: { page: 1, limit: HISTORY_PAGE_LIMIT, total: 0 },
    error: null,
  });

  // State baris expandable & cache detail GET /predictions/{id}
  const [expandedRunId, setExpandedRunId] = useState(null);
  const [detailCache, setDetailCache] = useState({});
  const [detailLoadingId, setDetailLoadingId] = useState(null);
  const [detailErrorById, setDetailErrorById] = useState({});

  useEffect(() => {
    let isCancelled = false;

    async function loadHistory() {
      try {
        const result = await getPredictions({
          status,
          date_from: dateFrom,
          date_to: dateTo,
          page,
          limit: HISTORY_PAGE_LIMIT,
        });

        if (!isCancelled) {
          setHistoryState({
            loading: false,
            items: result.items,
            meta: result.meta,
            error: null,
          });
        }
      } catch (err) {
        if (!isCancelled) {
          setHistoryState((prev) => ({
            ...prev,
            loading: false,
            error: normalizeHistoryError(err),
          }));
        }
      }
    }

    loadHistory();

    return () => {
      isCancelled = true;
    };
  }, [status, dateFrom, dateTo, page, refreshTick]);

  const fetchRunDetail = useCallback(async (runId) => {
    setDetailLoadingId(runId);
    setDetailErrorById((prev) => {
      if (!prev[runId]) {
        return prev;
      }
      const next = { ...prev };
      delete next[runId];
      return next;
    });

    try {
      const detail = await getPredictionById(runId);
      setDetailCache((prev) => ({
        ...prev,
        [runId]: detail,
      }));
    } catch (err) {
      setDetailErrorById((prev) => ({
        ...prev,
        [runId]: normalizeHistoryError(err),
      }));
    } finally {
      setDetailLoadingId((prev) => (prev === runId ? null : prev));
    }
  }, []);

  const handleToggleExpand = useCallback(
    (runId) => {
      if (expandedRunId === runId) {
        setExpandedRunId(null);
        return;
      }

      setExpandedRunId(runId);

      // Lazy fetch detail hanya bila belum tersimpan di cache
      if (!detailCache[runId]) {
        fetchRunDetail(runId);
      }
    },
    [expandedRunId, detailCache, fetchRunDetail],
  );

  const handleRetryDetail = useCallback(
    (runId) => {
      fetchRunDetail(runId);
    },
    [fetchRunDetail],
  );

  const hasActiveFilters = Boolean(status || dateFrom || dateTo);
  const totalRecords =
    toSafeNumber(historyState.meta?.total) ?? historyState.items.length;

  const handleSelectStatus = useCallback((nextStatus) => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setExpandedRunId(null);
    setStatus(nextStatus);
    setPage(1);
  }, []);

  const handleSelectPeriod = useCallback(
    (nextKey) => {
      setRangeError('');
      if (nextKey === 'custom') {
        setDraftFrom(dateFrom || tomorrowWitaIso);
        setDraftTo(dateTo || tomorrowWitaIso);
        setIsCustomOpen(true);
        return;
      }

      setIsCustomOpen(false);
      const range = getTargetDatePresetRange(nextKey, todayWitaIso);
      setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
      setExpandedRunId(null);
      setPeriodKey(nextKey);
      setDateFrom(range.dateFrom);
      setDateTo(range.dateTo);
      setPage(1);
    },
    [dateFrom, dateTo, todayWitaIso, tomorrowWitaIso],
  );

  const handleApplyCustom = (event) => {
    event.preventDefault();
    setRangeError('');

    if (!draftFrom || !draftTo) {
      setRangeError('Pilih tanggal awal dan tanggal akhir terlebih dahulu.');
      return;
    }

    if (draftFrom > draftTo) {
      setRangeError('Tanggal awal tidak boleh melebihi tanggal akhir.');
      return;
    }

    if (getDaysBetweenIso(draftFrom, draftTo) > 366) {
      setRangeError('Rentang tanggal maksimal 366 hari sesuai kontrak API.');
      return;
    }

    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setExpandedRunId(null);
    setPeriodKey('custom');
    setDateFrom(draftFrom);
    setDateTo(draftTo);
    setPage(1);
    setIsCustomOpen(false);
  };

  const handleResetFilters = useCallback(() => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setExpandedRunId(null);
    setIsCustomOpen(false);
    setRangeError('');
    setStatus('');
    setPeriodKey('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }, []);

  const handlePageChange = useCallback((nextPage) => {
    if (nextPage < 1) {
      return;
    }
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setExpandedRunId(null);
    setPage(nextPage);
  }, []);

  const handleRetry = useCallback(() => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setRefreshTick((prev) => prev + 1);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header & Filter Ringkas (1:1 Mockup Figma) */}
      <header className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          {/* Judul & Subjudul */}
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted">
              <span
                className="h-2 w-2 rounded-full bg-brand-primary"
                aria-hidden="true"
              />
              <span>ARSIP REKOMENDASI</span>
            </div>
            <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] font-bold tracking-tight text-brand-secondary">
              Riwayat Prediksi Produksi
            </h1>
            <p className="text-body-regular text-text-muted">
              Tinjau angka rekomendasi dan penjelasan AI sebelumnya kapan saja
              tanpa menghitung ulang.
            </p>
          </div>

          {/* Kontrol Filter Periode + Status + Pill Total (Rata Kiri di bawah Filter Tanggal) */}
          <div className="flex flex-col items-stretch sm:items-start gap-2.5 shrink-0">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              {/* Filter Periode Tanggal */}
              <div className="relative">
                <label htmlFor="history-period-select" className="sr-only">
                  Filter Periode Tanggal Target
                </label>
                <Calendar
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <select
                  id="history-period-select"
                  value={isCustomOpen ? 'custom' : periodKey}
                  onChange={(event) => handleSelectPeriod(event.target.value)}
                  className="w-full sm:w-auto appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-8 pr-8 py-2 text-[12px] font-semibold text-brand-secondary shadow-2xs outline-none focus:border-brand-secondary cursor-pointer"
                >
                  {PERIOD_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
              </div>

              {/* Filter Status */}
              <div className="relative">
                <label htmlFor="history-status-select" className="sr-only">
                  Filter Status Prediksi
                </label>
                <SlidersHorizontal
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
                <select
                  id="history-status-select"
                  value={status}
                  onChange={(event) => handleSelectStatus(event.target.value)}
                  className="w-full sm:w-auto appearance-none rounded-full border border-neutral-border bg-neutral-surface pl-8 pr-8 py-2 text-[12px] font-semibold text-brand-secondary shadow-2xs outline-none focus:border-brand-secondary cursor-pointer"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value || 'all'} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Baris Pill Total Catatan + Reset */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-neutral-border bg-neutral-border/40 px-3.5 py-1 text-[11.5px] font-semibold text-brand-secondary">
                Total {formatInteger(totalRecords)} Catatan Rekomendasi
              </span>

              {periodKey !== 'all' && dateFrom && dateTo && !isCustomOpen && (
                <button
                  type="button"
                  onClick={() => handleSelectPeriod('custom')}
                  className="text-[11.5px] font-medium text-text-muted hover:text-brand-secondary underline underline-offset-2 cursor-pointer"
                >
                  {formatCompactDateRange(dateFrom, dateTo)}
                </button>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 rounded-full border border-brand-accent/25 bg-brand-accent/8 px-2.5 py-1 text-[11px] font-semibold text-brand-accent hover:bg-brand-accent/15 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Panel Tanggal Kustom (Muncul Saat Rentang Kustom Dipilih) */}
        {isCustomOpen && (
          <form
            onSubmit={handleApplyCustom}
            className="rounded-2xl border border-neutral-border bg-neutral-surface p-4 shadow-2xs space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="history-custom-from"
                  className="block text-label-caption font-semibold text-brand-secondary"
                >
                  Tanggal Target Awal
                </label>
                <input
                  id="history-custom-from"
                  type="date"
                  value={draftFrom}
                  onChange={(event) => {
                    setDraftFrom(event.target.value);
                    setRangeError('');
                  }}
                  className="w-full rounded-xl border border-neutral-border bg-neutral-bg px-3 py-2 text-body-regular text-text-primary outline-none focus:border-brand-secondary focus:bg-neutral-surface"
                />
              </div>

              <div className="flex-1 space-y-1">
                <label
                  htmlFor="history-custom-to"
                  className="block text-label-caption font-semibold text-brand-secondary"
                >
                  Tanggal Target Akhir
                </label>
                <input
                  id="history-custom-to"
                  type="date"
                  value={draftTo}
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
      </header>

      {/* 3 Kartu Ringkasan KPI (100% Data Riil API) */}
      <HistorySummaryCards
        items={historyState.items}
        total={historyState.meta?.total}
        loading={historyState.loading}
        detailCache={detailCache}
      />

      {/* Kartu Utama Daftar Rekomendasi Tersimpan + Expandable Inline Snapshot */}
      <HistoryListSection
        historyState={historyState}
        tomorrowWitaIso={tomorrowWitaIso}
        hasActiveFilters={hasActiveFilters}
        expandedRunId={expandedRunId}
        detailCache={detailCache}
        detailLoadingId={detailLoadingId}
        detailErrorById={detailErrorById}
        onToggleExpand={handleToggleExpand}
        onRetryDetail={handleRetryDetail}
        onResetFilters={handleResetFilters}
        onRetry={handleRetry}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
