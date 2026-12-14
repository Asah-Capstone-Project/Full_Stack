import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, WifiOff } from 'lucide-react';
import DashboardFilterBar from '../components/dashboard/DashboardFilterBar';
import DashboardHero from '../components/dashboard/DashboardHero';
import InsightsSection from '../components/dashboard/InsightsSection';
import PredictionEvaluationChart from '../components/dashboard/PredictionEvaluationChart';
import SalesTrendChart from '../components/dashboard/SalesTrendChart';
import TopProductsSection from '../components/dashboard/TopProductsSection';
import WasteChart from '../components/dashboard/WasteChart';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import { PRODUCTS } from '../constants/products';
import { useAuth } from '../context/AuthContext';
import {
  getDashboardInsights,
  getDashboardSummary,
  getLastUpdate,
  getPredictionEvaluation,
  getSalesTrend,
  getTopProducts,
  getWasteChart,
} from '../services/dashboardService';
import { getProducts } from '../services/productService';
import {
  addDaysIso,
  DASHBOARD_PERIOD_PRESETS,
  formatCompactDateRange,
  formatShortDateWita,
  getTodayWitaIso,
  toSafeNumber,
} from '../utils/formatters';

function createInitialSectionState() {
  return {
    loading: true,
    data: null,
    error: null,
  };
}

function normalizeError(reason) {
  if (reason && typeof reason === 'object' && reason.message) {
    return reason;
  }
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
    requestId: null,
  };
}

function createInitialDashboardState() {
  return {
    summary: createInitialSectionState(),
    salesTrend: createInitialSectionState(),
    waste: createInitialSectionState(),
    topProducts: createInitialSectionState(),
    evaluation: createInitialSectionState(),
    insights: createInitialSectionState(),
  };
}

function getPresetRange(presetKey, todayIso) {
  const preset = DASHBOARD_PERIOD_PRESETS.find(
    (item) => item.key === presetKey,
  );
  const days = preset?.days || 7;
  return {
    dateFrom: addDaysIso(todayIso, -(days - 1)),
    dateTo: todayIso,
  };
}

const SECTION_FETCHERS = {
  summary: getDashboardSummary,
  salesTrend: getSalesTrend,
  waste: getWasteChart,
  topProducts: getTopProducts,
  evaluation: getPredictionEvaluation,
  insights: getDashboardInsights,
};

export default function DashboardPage() {
  const { user } = useAuth();
  const displayName = user?.full_name || 'Pemilik Bananettes';

  const todayIso = useMemo(() => getTodayWitaIso(), []);
  const initialRange = useMemo(() => getPresetRange('7d', todayIso), [todayIso]);

  const [products, setProducts] = useState(PRODUCTS);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [periodPreset, setPeriodPreset] = useState('7d');
  const [dateFrom, setDateFrom] = useState(initialRange.dateFrom);
  const [dateTo, setDateTo] = useState(initialRange.dateTo);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const [sections, setSections] = useState(createInitialDashboardState);
  const [lastUpdate, setLastUpdate] = useState(null);

  // Sinkronkan daftar produk aktif dan metadata pembaruan terakhir saat mount
  useEffect(() => {
    let isCancelled = false;

    async function loadStaticMeta() {
      const [productsRes, lastUpdateRes] = await Promise.allSettled([
        getProducts(),
        getLastUpdate(),
      ]);

      if (isCancelled) {
        return;
      }

      if (
        productsRes.status === 'fulfilled' &&
        Array.isArray(productsRes.value) &&
        productsRes.value.length > 0
      ) {
        setProducts(productsRes.value);
      }

      if (lastUpdateRes.status === 'fulfilled' && lastUpdateRes.value) {
        setLastUpdate(lastUpdateRes.value);
      }
    }

    loadStaticMeta();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Muat 6 endpoint dashboard secara paralel tiap filter/refresh berubah
  useEffect(() => {
    let isCancelled = false;

    const params = {
      product_id: selectedProductId,
      date_from: dateFrom,
      date_to: dateTo,
    };

    async function loadDashboardSections() {
      const [
        summaryRes,
        trendRes,
        wasteRes,
        topProductsRes,
        evaluationRes,
        insightsRes,
      ] = await Promise.allSettled([
        getDashboardSummary(params),
        getSalesTrend(params),
        getWasteChart(params),
        getTopProducts(params),
        getPredictionEvaluation(params),
        getDashboardInsights(params),
      ]);

      if (isCancelled) {
        return;
      }

      const toState = (result) =>
        result.status === 'fulfilled'
          ? { loading: false, data: result.value, error: null }
          : { loading: false, data: null, error: normalizeError(result.reason) };

      setSections({
        summary: toState(summaryRes),
        salesTrend: toState(trendRes),
        waste: toState(wasteRes),
        topProducts: toState(topProductsRes),
        evaluation: toState(evaluationRes),
        insights: toState(insightsRes),
      });
    }

    loadDashboardSections();

    return () => {
      isCancelled = true;
    };
  }, [selectedProductId, dateFrom, dateTo, refreshCounter]);

  const markAllLoading = useCallback(() => {
    setSections((prev) => ({
      summary: { ...prev.summary, loading: true, error: null },
      salesTrend: { ...prev.salesTrend, loading: true, error: null },
      waste: { ...prev.waste, loading: true, error: null },
      topProducts: { ...prev.topProducts, loading: true, error: null },
      evaluation: { ...prev.evaluation, loading: true, error: null },
      insights: { ...prev.insights, loading: true, error: null },
    }));
  }, []);

  const handleSelectProduct = useCallback(
    (productId) => {
      if (productId === selectedProductId) {
        return;
      }
      markAllLoading();
      setSelectedProductId(productId);
    },
    [selectedProductId, markAllLoading],
  );

  const handleSelectPreset = useCallback(
    (presetKey) => {
      const nextRange = getPresetRange(presetKey, todayIso);
      markAllLoading();
      setPeriodPreset(presetKey);
      setDateFrom(nextRange.dateFrom);
      setDateTo(nextRange.dateTo);
    },
    [todayIso, markAllLoading],
  );

  const handleApplyCustomRange = useCallback(
    (nextFrom, nextTo) => {
      markAllLoading();
      setPeriodPreset('custom');
      setDateFrom(nextFrom);
      setDateTo(nextTo);
    },
    [markAllLoading],
  );

  const handleRetryAll = useCallback(() => {
    markAllLoading();
    setRefreshCounter((prev) => prev + 1);
  }, [markAllLoading]);

  const handleRetrySection = useCallback(
    async (sectionKey) => {
      const fetcher = SECTION_FETCHERS[sectionKey];
      if (!fetcher) {
        return;
      }

      setSections((prev) => ({
        ...prev,
        [sectionKey]: { ...prev[sectionKey], loading: true, error: null },
      }));

      try {
        const data = await fetcher({
          product_id: selectedProductId,
          date_from: dateFrom,
          date_to: dateTo,
        });
        setSections((prev) => ({
          ...prev,
          [sectionKey]: { loading: false, data, error: null },
        }));
      } catch (err) {
        setSections((prev) => ({
          ...prev,
          [sectionKey]: {
            loading: false,
            data: null,
            error: normalizeError(err),
          },
        }));
      }
    },
    [selectedProductId, dateFrom, dateTo],
  );

  const periodLabel = useMemo(() => {
    if (periodPreset === 'custom') {
      return formatCompactDateRange(dateFrom, dateTo);
    }
    const found = DASHBOARD_PERIOD_PRESETS.find(
      (item) => item.key === periodPreset,
    );
    return found?.label || '7 Hari Terakhir';
  }, [periodPreset, dateFrom, dateTo]);

  const hasNetworkError = useMemo(() => {
    return Object.values(sections).some(
      (section) => section.error?.code === ERROR_CODES.NETWORK_ERROR,
    );
  }, [sections]);

  const lastSaleDate = lastUpdate?.last_sale_date || null;

  const handleJumpToLatestData = useCallback(() => {
    if (!lastSaleDate) {
      return;
    }
    const targetTo = lastSaleDate > todayIso ? todayIso : lastSaleDate;
    const targetFrom = addDaysIso(targetTo, -29);
    markAllLoading();
    setPeriodPreset('custom');
    setDateFrom(targetFrom);
    setDateTo(targetTo);
  }, [lastSaleDate, todayIso, markAllLoading]);

  const isPeriodCompletelyEmpty = useMemo(() => {
    if (sections.summary.loading || sections.summary.error) {
      return false;
    }
    const recorded = toSafeNumber(sections.summary.data?.recorded_entries);
    return recorded === 0;
  }, [sections.summary]);

  return (
    <div className="space-y-6">
      {/* Banner Error Jaringan Umum (bila backend belum terhubung) */}
      {hasNetworkError && (
        <div
          role="alert"
          className="rounded-2xl border border-brand-accent/30 bg-brand-accent/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-brand-accent">
            <WifiOff className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-body-medium font-semibold">
                Koneksi ke server terputus
              </p>
              <p className="text-label-caption text-brand-accent/90">
                {ERROR_MESSAGES[ERROR_CODES.NETWORK_ERROR]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetryAll}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Hero Editorial Kuning + KPI Ringkasan */}
      <DashboardHero
        displayName={displayName}
        periodLabel={periodLabel}
        summaryState={sections.summary}
        topProductsState={sections.topProducts}
        lastUpdate={lastUpdate}
        onRetrySummary={() => handleRetrySection('summary')}
      />

      {/* Baris Filter Global Produk & Periode */}
      <DashboardFilterBar
        products={products}
        selectedProductId={selectedProductId}
        onSelectProduct={handleSelectProduct}
        periodPreset={periodPreset}
        onSelectPreset={handleSelectPreset}
        dateFrom={dateFrom}
        dateTo={dateTo}
        maxDateIso={todayIso}
        lastSaleDate={lastSaleDate}
        onApplyCustomRange={handleApplyCustomRange}
      />

      {/* Empty State Pintas ke Data Terakhir atau Data Penjualan bila belum ada catatan pada periode terpilih */}
      {isPeriodCompletelyEmpty && (
        <div className="rounded-2xl border border-brand-primary bg-brand-yellow-soft px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5 text-brand-secondary min-w-0">
            <p className="text-body-medium font-semibold">
              {lastSaleDate
                ? 'Belum ada transaksi pada rentang tanggal ini'
                : 'Belum ada data penjualan pada filter ini'}
            </p>
            <p className="text-label-caption text-brand-secondary/80">
              {lastSaleDate
                ? `Data penjualan terakhir tercatat pada ${formatShortDateWita(lastSaleDate)}.`
                : 'Catat penjualan atau unggah CSV/XLSX agar grafik terisi.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {lastSaleDate && (
              <button
                type="button"
                onClick={handleJumpToLatestData}
                className="inline-flex items-center justify-center rounded-xl bg-brand-secondary px-4 py-2 text-label-caption font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
              >
                Lihat 30 hari terakhir berdata
              </button>
            )}
            <Link
              to="/data-penjualan"
              className={`inline-flex items-center justify-center rounded-xl px-4 py-2 text-label-caption font-semibold ${
                lastSaleDate
                  ? 'border border-brand-secondary/25 bg-neutral-surface text-brand-secondary hover:bg-neutral-bg'
                  : 'bg-brand-secondary text-neutral-surface hover:opacity-95'
              }`}
            >
              Ke Data Penjualan
            </Link>
          </div>
        </div>
      )}

      {/* Ringkasan Temuan & Saran Bisnis */}
      <InsightsSection
        insightsState={sections.insights}
        products={products}
        onRetry={() => handleRetrySection('insights')}
      />

      {/* Grafik 1: Tren Penjualan per Produk */}
      <SalesTrendChart
        trendState={sections.salesTrend}
        periodLabel={periodLabel}
        onRetry={() => handleRetrySection('salesTrend')}
      />

      {/* Grid 2 Kolom Bawah: Waste Harian & Evaluasi Prediksi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <WasteChart
          wasteState={sections.waste}
          onRetry={() => handleRetrySection('waste')}
        />
        <PredictionEvaluationChart
          evaluationState={sections.evaluation}
          selectedProductId={selectedProductId}
          onRetry={() => handleRetrySection('evaluation')}
        />
      </div>

      {/* Peringkat Lengkap Produk Terlaris */}
      <TopProductsSection
        topProductsState={sections.topProducts}
        onRetry={() => handleRetrySection('topProducts')}
      />
    </div>
  );
}
