import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import HistoryFilterBar from '../components/history/HistoryFilterBar';
import HistoryListSection from '../components/history/HistoryListSection';
import PredictionDetailModal from '../components/history/PredictionDetailModal';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import { getPredictions } from '../services/predictionService';
import { addDaysIso, getTodayWitaIso } from '../utils/formatters';

const HISTORY_PAGE_LIMIT = 20;

function normalizeHistoryError(err) {
  if (err && typeof err === 'object' && err.message) {
    return err;
  }
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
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

  const [historyState, setHistoryState] = useState({
    loading: true,
    items: [],
    meta: { page: 1, limit: HISTORY_PAGE_LIMIT, total: 0 },
    error: null,
  });

  const [selectedRunId, setSelectedRunId] = useState(null);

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

  const hasActiveFilters = Boolean(status || dateFrom || dateTo);

  const handleSelectStatus = useCallback((nextStatus) => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setStatus(nextStatus);
    setPage(1);
  }, []);

  const handleSelectPeriod = useCallback(
    (nextKey) => {
      const range = getTargetDatePresetRange(nextKey, todayWitaIso);
      setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
      setPeriodKey(nextKey);
      setDateFrom(range.dateFrom);
      setDateTo(range.dateTo);
      setPage(1);
    },
    [todayWitaIso],
  );

  const handleApplyCustomRange = useCallback((nextFrom, nextTo) => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setPeriodKey('custom');
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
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
    setPage(nextPage);
  }, []);

  const handleRetry = useCallback(() => {
    setHistoryState((prev) => ({ ...prev, loading: true, error: null }));
    setRefreshTick((prev) => prev + 1);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header Editorial Halaman Riwayat */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted">
            <span
              className="h-2 w-2 rounded-full bg-brand-primary"
              aria-hidden="true"
            />
            <span>ARSIP EKSEKUSI SPK</span>
          </div>
          <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] font-bold tracking-tight text-brand-secondary">
            Riwayat Prediksi
          </h1>
          <p className="text-body-regular text-text-muted">
            Tinjau arsip rekomendasi produksi harian, status proses, dan detail
            analisis AI dari database tanpa memanggil ulang layanan AI.
          </p>
        </div>

        <Link
          to="/prediksi"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-secondary px-4 py-2.5 text-body-medium font-semibold text-neutral-surface shadow-[0_8px_18px_-8px_rgba(61,18,0,0.45)] hover:opacity-95 transition-opacity shrink-0 w-full sm:w-auto"
        >
          <Sparkles
            className="h-4 w-4 text-brand-primary shrink-0"
            aria-hidden="true"
          />
          <span>Minta Prediksi Besok</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </header>

      {/* Baris Filter Status & Rentang Tanggal Target */}
      <HistoryFilterBar
        status={status}
        onSelectStatus={handleSelectStatus}
        periodKey={periodKey}
        onSelectPeriod={handleSelectPeriod}
        dateFrom={dateFrom}
        dateTo={dateTo}
        defaultDraftDateIso={tomorrowWitaIso}
        onApplyCustomRange={handleApplyCustomRange}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
      />

      {/* Daftar Riwayat (Tabel Desktop + Kartu Mobile + Pagination) */}
      <HistoryListSection
        historyState={historyState}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        onRetry={handleRetry}
        onPageChange={handlePageChange}
        onSelectRun={(id) => setSelectedRunId(id)}
      />

      {/* Modal Detail Run Prediksi (GET /predictions/{id}) */}
      {selectedRunId && (
        <PredictionDetailModal
          key={selectedRunId}
          runId={selectedRunId}
          onClose={() => setSelectedRunId(null)}
        />
      )}
    </div>
  );
}
