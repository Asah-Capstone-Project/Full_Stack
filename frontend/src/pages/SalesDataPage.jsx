import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import DeleteSaleModal from '../components/sales/DeleteSaleModal';
import EditSaleModal from '../components/sales/EditSaleModal';
import SalesBulkImportCard from '../components/sales/SalesBulkImportCard';
import SalesHistorySection from '../components/sales/SalesHistorySection';
import SalesManualForm from '../components/sales/SalesManualForm';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import { PRODUCTS } from '../constants/products';
import { getProducts } from '../services/productService';
import {
  downloadSalesTemplate,
  getSales,
} from '../services/salesService';
import { addDaysIso, getTodayWitaIso } from '../utils/formatters';

const SALES_PAGE_LIMIT = 20;

function normalizeSalesError(err) {
  if (err && typeof err === 'object' && err.message) {
    return err;
  }
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
  };
}

function getDateRangeForKey(periodKey, todayIso) {
  if (periodKey === '7d') {
    return { dateFrom: addDaysIso(todayIso, -6), dateTo: todayIso };
  }
  if (periodKey === '14d') {
    return { dateFrom: addDaysIso(todayIso, -13), dateTo: todayIso };
  }
  if (periodKey === '30d') {
    return { dateFrom: addDaysIso(todayIso, -29), dateTo: todayIso };
  }
  return { dateFrom: '', dateTo: '' };
}

export default function SalesDataPage() {
  const todayWitaIso = useMemo(() => getTodayWitaIso(), []);

  const [products, setProducts] = useState(PRODUCTS);
  const [mobileTab, setMobileTab] = useState('manual');

  // Filter & Pagination state untuk riwayat penjualan
  const [selectedProductId, setSelectedProductId] = useState('');
  const [periodKey, setPeriodKey] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [salesState, setSalesState] = useState({
    loading: true,
    items: [],
    meta: { page: 1, limit: SALES_PAGE_LIMIT, total: 0 },
    error: null,
  });

  const [editingSale, setEditingSale] = useState(null);
  const [deletingSale, setDeletingSale] = useState(null);
  const [actionFeedback, setActionFeedback] = useState('');

  // Muat produk aktif saat mount (fallback PRODUCTS bila gagal)
  useEffect(() => {
    let isCancelled = false;

    async function loadProducts() {
      try {
        const list = await getProducts();
        if (!isCancelled && Array.isArray(list) && list.length > 0) {
          setProducts(list);
        }
      } catch {
        // Pertahankan fallback PRODUCTS agar dropdown tetap tersedia
      }
    }

    loadProducts();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Muat tabel riwayat penjualan saat filter / halaman / refresh berubah
  useEffect(() => {
    let isCancelled = false;

    async function loadSales() {
      try {
        const result = await getSales({
          product_id: selectedProductId,
          date_from: dateFrom,
          date_to: dateTo,
          page,
          limit: SALES_PAGE_LIMIT,
        });

        if (!isCancelled) {
          setSalesState({
            loading: false,
            items: result.items,
            meta: result.meta,
            error: null,
          });
        }
      } catch (err) {
        if (!isCancelled) {
          setSalesState((prev) => ({
            ...prev,
            loading: false,
            error: normalizeSalesError(err),
          }));
        }
      }
    }

    loadSales();

    return () => {
      isCancelled = true;
    };
  }, [selectedProductId, dateFrom, dateTo, page, refreshTick]);

  const triggerReload = useCallback((nextPage) => {
    setSalesState((prev) => ({ ...prev, loading: true, error: null }));
    if (typeof nextPage === 'number') {
      setPage(nextPage);
    }
    setRefreshTick((prev) => prev + 1);
  }, []);

  const handleSelectProduct = useCallback((nextProductId) => {
    setSalesState((prev) => ({ ...prev, loading: true, error: null }));
    setSelectedProductId(nextProductId);
    setPage(1);
  }, []);

  const handleSelectPeriod = useCallback(
    (nextKey) => {
      const range = getDateRangeForKey(nextKey, todayWitaIso);
      setSalesState((prev) => ({ ...prev, loading: true, error: null }));
      setPeriodKey(nextKey);
      setDateFrom(range.dateFrom);
      setDateTo(range.dateTo);
      setPage(1);
    },
    [todayWitaIso],
  );

  const handleApplyCustomRange = useCallback((nextFrom, nextTo) => {
    setSalesState((prev) => ({ ...prev, loading: true, error: null }));
    setPeriodKey('custom');
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    setPage(1);
  }, []);

  const handlePageChange = useCallback((nextPage) => {
    if (nextPage < 1) {
      return;
    }
    setSalesState((prev) => ({ ...prev, loading: true, error: null }));
    setPage(nextPage);
  }, []);

  const handleSaleCreated = useCallback(() => {
    setActionFeedback('');
    triggerReload(1);
  }, [triggerReload]);

  const handleImported = useCallback(() => {
    setActionFeedback('');
    triggerReload(1);
  }, [triggerReload]);

  const handleJumpToExistingSale = useCallback(
    (existingId) => {
      const matched = salesState.items.find((item) => item.id === existingId);
      if (matched) {
        setEditingSale(matched);
      } else {
        document
          .getElementById('sales-history-anchor')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [salesState.items],
  );

  const handleUpdated = useCallback(() => {
    setEditingSale(null);
    setActionFeedback('Perubahan catatan penjualan berhasil disimpan.');
    triggerReload();
  }, [triggerReload]);

  const handleDeleted = useCallback(() => {
    const shouldStepBack = salesState.items.length <= 1 && page > 1;
    setDeletingSale(null);
    setActionFeedback('Catatan penjualan berhasil dihapus.');
    triggerReload(shouldStepBack ? page - 1 : page);
  }, [salesState.items.length, page, triggerReload]);

  const handleQuickDownloadXlsx = async () => {
    try {
      await downloadSalesTemplate('xlsx');
    } catch {
      setMobileTab('import');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Halaman: Desktop Editorial & Mobile Compact (1:1 Figma) */}
      <header className="space-y-3">
        <div className="hidden md:block space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted">
            <span
              className="h-2 w-2 rounded-full bg-brand-primary"
              aria-hidden="true"
            />
            <span>INPUT DATA HARIAN</span>
          </div>
          <h1 className="font-display text-[30px] leading-[36px] lg:text-[34px] lg:leading-[40px] font-bold tracking-tight text-brand-secondary">
            Pencatatan Data Penjualan
          </h1>
          <p className="text-body-regular text-text-muted">
            Catat hasil produksi dan penjualan harian secara manual atau unggah
            rekap file.
          </p>
        </div>

        {/* Header Mobile (< md) */}
        <div className="md:hidden space-y-4">
          <div className="flex items-start justify-between gap-2">
            <h1 className="font-display text-[24px] leading-[30px] font-bold tracking-tight text-brand-secondary">
              Pencatatan Data Penjualan
            </h1>
            <span className="shrink-0 rounded-full bg-brand-yellow-soft px-3 py-1 text-[11px] font-bold text-brand-secondary">
              5 Kolom
            </span>
          </div>

          {/* Switcher Tab Mobile (Input Manual | Unggah CSV/XLSX) */}
          <div
            role="tablist"
            aria-label="Mode pencatatan penjualan"
            className="grid grid-cols-2 gap-1 rounded-full bg-neutral-border/50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'manual'}
              onClick={() => setMobileTab('manual')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-[12.5px] leading-4 transition-all cursor-pointer ${
                mobileTab === 'manual'
                  ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-xs'
                  : 'text-brand-secondary/80 font-medium'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Input Manual</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'import'}
              onClick={() => setMobileTab('import')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 text-[12.5px] leading-4 transition-all cursor-pointer ${
                mobileTab === 'import'
                  ? 'bg-brand-secondary text-neutral-surface font-semibold shadow-xs'
                  : 'text-brand-secondary/80 font-medium'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Unggah CSV/XLSX</span>
            </button>
          </div>
        </div>
      </header>

      {/* Banner Feedback Aksi Edit / Hapus */}
      {actionFeedback && (
        <div
          role="status"
          className="rounded-2xl border border-brand-primary bg-brand-yellow-soft px-4 py-3 flex items-center justify-between gap-3 text-brand-secondary"
        >
          <div className="flex items-center gap-2 text-body-medium text-[13px]">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback('')}
            className="text-label-caption font-semibold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Grid 2 Kolom Desktop (Manual Form 7 cols | Bulk Import 5 cols) & Tab Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={`lg:col-span-7 ${
            mobileTab === 'manual' ? 'block' : 'hidden lg:block'
          }`}
        >
          <SalesManualForm
            products={products}
            todayWitaIso={todayWitaIso}
            onCreated={handleSaleCreated}
            onJumpToExistingSale={handleJumpToExistingSale}
          />

          {/* Kartu Pintas Mobile ke Unggah CSV/XLSX (1:1 Mockup Mobile) */}
          <div className="mt-4 lg:hidden rounded-2xl border border-neutral-border bg-neutral-surface/70 p-4 text-[12.5px] leading-5 text-text-muted space-y-1">
            <p>Ingin unggah banyak data sekaligus?</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <button
                type="button"
                onClick={handleQuickDownloadXlsx}
                className="font-semibold text-brand-secondary underline underline-offset-2 cursor-pointer"
              >
                Unduh Template 5 Kolom
              </button>
              <span>atau</span>
              <button
                type="button"
                onClick={() => setMobileTab('import')}
                className="inline-flex items-center gap-1 font-bold text-brand-secondary cursor-pointer"
              >
                <span>buka tab Unggah CSV/XLSX</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div
          className={`lg:col-span-5 ${
            mobileTab === 'import' ? 'block' : 'hidden lg:block'
          }`}
        >
          <SalesBulkImportCard onImported={handleImported} />

          {/* Pintas Kembali ke Input Manual di Mobile */}
          <div className="mt-4 lg:hidden rounded-2xl border border-neutral-border bg-neutral-surface/70 p-3.5 flex items-center justify-between gap-2 text-[12px] text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <FileSpreadsheet className="h-4 w-4 text-brand-secondary" aria-hidden="true" />
              <span>Ingin catat satu transaksi harian?</span>
            </span>
            <button
              type="button"
              onClick={() => setMobileTab('manual')}
              className="font-bold text-brand-secondary shrink-0 cursor-pointer"
            >
              Input Manual →
            </button>
          </div>
        </div>
      </div>

      {/* Tabel & Kartu Riwayat Penjualan Tercatat */}
      <div id="sales-history-anchor">
        <SalesHistorySection
          products={products}
          salesState={salesState}
          selectedProductId={selectedProductId}
          onSelectProduct={handleSelectProduct}
          periodKey={periodKey}
          onSelectPeriod={handleSelectPeriod}
          dateFrom={dateFrom}
          dateTo={dateTo}
          maxDateIso={todayWitaIso}
          onApplyCustomRange={handleApplyCustomRange}
          onPageChange={handlePageChange}
          onRetry={() => triggerReload()}
          onEditSale={(sale) => {
            setActionFeedback('');
            setEditingSale(sale);
          }}
          onDeleteSale={(sale) => {
            setActionFeedback('');
            setDeletingSale(sale);
          }}
        />
      </div>

      {/* Modal Edit Penjualan */}
      {editingSale && (
        <EditSaleModal
          key={editingSale.id}
          sale={editingSale}
          products={products}
          todayWitaIso={todayWitaIso}
          onClose={() => setEditingSale(null)}
          onUpdated={handleUpdated}
          onNotFound={() => triggerReload()}
        />
      )}

      {/* Modal Konfirmasi Hapus Penjualan */}
      {deletingSale && (
        <DeleteSaleModal
          key={deletingSale.id}
          sale={deletingSale}
          onClose={() => setDeletingSale(null)}
          onDeleted={handleDeleted}
          onNotFound={() => {
            setDeletingSale(null);
            triggerReload();
          }}
        />
      )}
    </div>
  );
}
