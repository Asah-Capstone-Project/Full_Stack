import { useCallback, useEffect, useMemo, useState } from 'react';
import PredictionErrorBanner from '../components/prediction/PredictionErrorBanner';
import PredictionHeroCard from '../components/prediction/PredictionHeroCard';
import PredictionResultSection from '../components/prediction/PredictionResultSection';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import {
  createPrediction,
  getLatestSucceededPrediction,
  getPredictionById,
  getPredictionReadiness,
} from '../services/predictionService';
import { addDaysIso, getTodayWitaIso } from '../utils/formatters';
import { dispatchPredictionUpdated } from '../utils/predictionEvents';

const POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 26;

function normalizePredictionError(err) {
  if (err && typeof err === 'object' && err.code) {
    return {
      code: err.code,
      message:
        err.message ||
        ERROR_MESSAGES[err.code] ||
        ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
      details: Array.isArray(err.details) ? err.details : [],
      meta: err.meta || {},
      missingEntriesCount:
        typeof err.meta?.missing_entries_count === 'number'
          ? err.meta.missing_entries_count
          : null,
      retryAfter: err.retryAfter ?? null,
      requestId: err.requestId || null,
      predictionRunId: err.predictionRunId || null,
    };
  }

  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
    details: [],
    meta: {},
    missingEntriesCount: null,
    retryAfter: null,
    requestId: null,
    predictionRunId: null,
  };
}

export default function PredictionPage() {
  const defaultTargetDateIso = useMemo(
    () => addDaysIso(getTodayWitaIso(), 1),
    [],
  );

  const [latestState, setLatestState] = useState({
    loading: true,
    data: null,
    error: null,
  });
  const [readinessState, setReadinessState] = useState({
    loading: true,
    data: null,
    error: null,
  });
  const [reloadTick, setReloadTick] = useState(0);

  const [isRequesting, setIsRequesting] = useState(false);
  const [pollingRunId, setPollingRunId] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [requestError, setRequestError] = useState(null);
  const [isFreshResult, setIsFreshResult] = useState(false);

  const isBusy = isRequesting || Boolean(pollingRunId);

  // Muat hasil prediksi sukses terakhir & kesiapan data saat mount (tanpa memanggil AI)
  useEffect(() => {
    let isCancelled = false;

    async function loadInitialData() {
      const [latestRes, readinessRes] = await Promise.allSettled([
        getLatestSucceededPrediction(),
        getPredictionReadiness(),
      ]);

      if (isCancelled) {
        return;
      }

      if (latestRes.status === 'fulfilled') {
        setLatestState({
          loading: false,
          data: latestRes.value,
          error: null,
        });
      } else {
        setLatestState((prev) => ({
          loading: false,
          data: prev.data,
          error: normalizePredictionError(latestRes.reason),
        }));
      }

      if (readinessRes.status === 'fulfilled') {
        setReadinessState({
          loading: false,
          data: readinessRes.value,
          error: null,
        });
      } else {
        setReadinessState((prev) => ({
          loading: false,
          data: prev.data,
          error: normalizePredictionError(readinessRes.reason),
        }));
      }
    }

    loadInitialData();

    return () => {
      isCancelled = true;
    };
  }, [reloadTick]);

  // Timer detik berjalan saat proses permintaan AI / polling aktif
  useEffect(() => {
    if (!isBusy) {
      return undefined;
    }

    const timerId = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [isBusy]);

  // Polling otomatis setiap 5 detik ketika mendapat 409 PREDICTION_IN_PROGRESS
  useEffect(() => {
    if (!pollingRunId) {
      return undefined;
    }

    let isCancelled = false;
    let timeoutId = null;
    let attempts = 0;

    async function pollRunStatus() {
      if (isCancelled) {
        return;
      }

      attempts += 1;

      try {
        const run = await getPredictionById(pollingRunId);
        if (isCancelled) {
          return;
        }

        if (run?.status === 'succeeded') {
          setLatestState({
            loading: false,
            data: run,
            error: null,
          });
          setIsFreshResult(true);
          setRequestError(null);
          setPollingRunId(null);
          dispatchPredictionUpdated(run);
          return;
        }

        if (run?.status === 'failed') {
          const failedCode = run.error_code || ERROR_CODES.INTERNAL_ERROR;
          setRequestError({
            code: failedCode,
            message:
              ERROR_MESSAGES[failedCode] ||
              ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
            details: [],
            retryAfter: null,
            requestId: null,
            predictionRunId: run.id || pollingRunId,
          });
          setPollingRunId(null);
          return;
        }

        if (attempts >= MAX_POLL_ATTEMPTS) {
          setRequestError({
            code: ERROR_CODES.PROCESSING_TIMEOUT,
            message: ERROR_MESSAGES[ERROR_CODES.PROCESSING_TIMEOUT],
            details: [],
            retryAfter: null,
            requestId: null,
            predictionRunId: pollingRunId,
          });
          setPollingRunId(null);
          return;
        }

        timeoutId = window.setTimeout(pollRunStatus, POLL_INTERVAL_MS);
      } catch (err) {
        if (isCancelled) {
          return;
        }

        if (attempts >= MAX_POLL_ATTEMPTS) {
          setRequestError(normalizePredictionError(err));
          setPollingRunId(null);
          return;
        }

        timeoutId = window.setTimeout(pollRunStatus, POLL_INTERVAL_MS);
      }
    }

    timeoutId = window.setTimeout(pollRunStatus, POLL_INTERVAL_MS);

    return () => {
      isCancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [pollingRunId]);

  const handleRetryLoadLatest = useCallback(() => {
    setLatestState((prev) => ({ ...prev, loading: true, error: null }));
    setReadinessState((prev) => ({ ...prev, loading: true, error: null }));
    setReloadTick((prev) => prev + 1);
  }, []);

  const handleRequestPrediction = useCallback(async () => {
    if (isBusy) {
      return;
    }

    setIsRequesting(true);
    setElapsedSeconds(0);
    setRequestError(null);

    try {
      const { data } = await createPrediction();

      if (data?.status === 'succeeded') {
        setLatestState({
          loading: false,
          data,
          error: null,
        });
        setIsFreshResult(true);
        dispatchPredictionUpdated(data);
        // Segarkan status kesiapan secara senyap
        getPredictionReadiness()
          .then((freshReadiness) => {
            setReadinessState({
              loading: false,
              data: freshReadiness,
              error: null,
            });
          })
          .catch(() => {
            // Abaikan error penyegaran readiness sekunder
          });
      } else if (data?.status === 'processing' && data?.id) {
        setPollingRunId(data.id);
      } else if (data?.status === 'failed') {
        const failedCode = data.error_code || ERROR_CODES.INTERNAL_ERROR;
        setRequestError({
          code: failedCode,
          message:
            ERROR_MESSAGES[failedCode] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
          details: [],
          retryAfter: null,
          requestId: null,
          predictionRunId: data.id || null,
        });
      }
    } catch (err) {
      const normalized = normalizePredictionError(err);

      if (
        normalized.code === ERROR_CODES.PREDICTION_IN_PROGRESS &&
        normalized.predictionRunId
      ) {
        setPollingRunId(normalized.predictionRunId);
      } else {
        // Kegagalan request baru TIDAK menghapus rekomendasi terakhir yang sudah tampil
        setRequestError(normalized);
      }
    } finally {
      setIsRequesting(false);
    }
  }, [isBusy]);

  const targetDateIso =
    readinessState.data?.target_date || defaultTargetDateIso;

  const hasLatestForTarget = Boolean(
    latestState.data?.target_date &&
      latestState.data.target_date === targetDateIso,
  );

  return (
    <div className="space-y-6">
      {/* Hero Aksi Prediksi & Status Kesiapan Data */}
      <PredictionHeroCard
        targetDateIso={targetDateIso}
        readinessState={readinessState}
        hasLatestForTarget={hasLatestForTarget}
        isRequesting={isRequesting}
        isPolling={Boolean(pollingRunId)}
        elapsedSeconds={elapsedSeconds}
        onRequestPrediction={handleRequestPrediction}
      />

      {/* Banner Error Request Baru (tanpa menghapus hasil rekomendasi terakhir) */}
      {requestError && (
        <PredictionErrorBanner
          error={requestError}
          onRetry={handleRequestPrediction}
          onDismiss={() => setRequestError(null)}
        />
      )}

      {/* Hasil Rekomendasi Produksi & Kotak Penjelasan AI */}
      <PredictionResultSection
        latestState={latestState}
        isFreshResult={isFreshResult}
        isBusy={isBusy}
        onRetryLoadLatest={handleRetryLoadLatest}
        onRequestPrediction={handleRequestPrediction}
      />
    </div>
  );
}
