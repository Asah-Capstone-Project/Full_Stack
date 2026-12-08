import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Check,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Store,
} from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductMeta } from '../../constants/products';
import { createSale } from '../../services/salesService';
import { formatDecimal, formatInteger } from '../../utils/formatters';
import {
  computeWastePreview,
  validateSaleFormValues,
} from './salesValidation';

export default function SalesManualForm({
  products,
  todayWitaIso,
  onCreated,
  onJumpToExistingSale,
}) {
  const defaultProductId = products[0]?.id || '';

  const [values, setValues] = useState(() => ({
    sale_date: todayWitaIso,
    product_id: defaultProductId,
    quantity_produced: '',
    quantity_sold: '',
    total_amount: '',
  }));

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedProduct = useMemo(() => {
    const activeId = values.product_id || defaultProductId;
    return (
      products.find((item) => item.id === activeId) ||
      products[0] ||
      null
    );
  }, [products, values.product_id, defaultProductId]);

  const unitLabel = selectedProduct?.unit_label || 'pcs';
  const productColor =
    getProductMeta(selectedProduct?.id || selectedProduct?.name)?.color ||
    '#FFC700';

  const wastePreview = useMemo(
    () =>
      computeWastePreview(values.quantity_produced, values.quantity_sold),
    [values.quantity_produced, values.quantity_sold],
  );

  const handleFieldChange = (field, nextValue) => {
    setValues((prev) => ({
      ...prev,
      [field]: nextValue,
    }));

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }

    if (
      (field === 'quantity_produced' || field === 'quantity_sold') &&
      fieldErrors.quantity_sold
    ) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.quantity_sold;
        return next;
      });
    }

    if (formError) {
      setFormError(null);
    }

    if (successMessage) {
      setSuccessMessage('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const effectiveValues = {
      ...values,
      product_id: values.product_id || defaultProductId,
    };

    const { errors, isValid, payload } = validateSaleFormValues(
      effectiveValues,
      {
        todayWitaIso,
        allowEmptyProduced: true,
      },
    );

    if (!isValid) {
      setFieldErrors(errors);
      setFormError(null);
      setSuccessMessage('');
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSuccessMessage('');
    setIsSubmitting(true);

    try {
      await createSale(payload);
      setSuccessMessage(
        `Data penjualan ${selectedProduct?.name || 'produk'} berhasil disimpan.`,
      );
      setValues({
        sale_date: todayWitaIso,
        product_id: effectiveValues.product_id,
        quantity_produced: '',
        quantity_sold: '',
        total_amount: '',
      });
      onCreated?.();
    } catch (err) {
      const code = err?.code || ERROR_CODES.INTERNAL_ERROR;

      if (code === ERROR_CODES.VALIDATION_FAILED) {
        const mapped = {};
        let hasOther = false;

        if (Array.isArray(err?.details)) {
          for (const detail of err.details) {
            const field = detail?.field;
            const message =
              detail?.message || ERROR_MESSAGES[ERROR_CODES.VALIDATION_FAILED];
            if (
              [
                'sale_date',
                'product_id',
                'quantity_produced',
                'quantity_sold',
                'total_amount',
              ].includes(field)
            ) {
              if (!mapped[field]) {
                mapped[field] = message;
              }
            } else {
              hasOther = true;
            }
          }
        }

        setFieldErrors(mapped);
        if (hasOther || Object.keys(mapped).length === 0) {
          setFormError({
            code,
            message:
              err?.message || ERROR_MESSAGES[ERROR_CODES.VALIDATION_FAILED],
            existingId: null,
          });
        }
      } else if (code === ERROR_CODES.DUPLICATE_SALE) {
        const existingId = err?.details?.[0]?.existing_id || null;
        setFormError({
          code,
          message:
            'Data untuk produk dan tanggal tersebut sudah tercatat. Silakan ubah baris terkait pada tabel riwayat di bawah bila perlu dikoreksi.',
          existingId,
        });
      } else {
        setFormError({
          code,
          message:
            err?.message ||
            ERROR_MESSAGES[code] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
          existingId: null,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Formulir pencatatan penjualan manual"
      className="rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs flex flex-col justify-between gap-5"
    >
      {/* Header Kartu */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full md:rounded-xl bg-brand-primary md:bg-brand-yellow-soft text-brand-secondary">
            <Store className="h-4 w-4 md:hidden" aria-hidden="true" />
            <ClipboardList
              className="hidden h-4 w-4 md:block"
              aria-hidden="true"
            />
          </div>
          <h2 className="text-heading-3 md:text-heading-2 text-brand-secondary truncate">
            <span className="md:hidden">Input Penjualan Harian</span>
            <span className="hidden md:inline">
              Formulir Harian Produksi &amp; Penjualan
            </span>
          </h2>
        </div>

        <span className="hidden md:inline-flex shrink-0 rounded-full bg-brand-primary px-3 py-1 text-[10.5px] leading-4 font-bold uppercase tracking-wider text-brand-secondary">
          MODE CEPAT
        </span>
      </div>

      {/* Notifikasi Sukses */}
      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-brand-primary bg-brand-yellow-soft px-3.5 py-3 text-brand-secondary"
        >
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-brand-secondary"
            aria-hidden="true"
          />
          <p className="text-body-medium text-[13px] leading-5">
            {successMessage}
          </p>
        </div>
      )}

      {/* Notifikasi Error / Duplikat */}
      {formError && (
        <div
          role="alert"
          className={`rounded-xl border px-3.5 py-3 space-y-2 ${
            formError.code === ERROR_CODES.DUPLICATE_SALE
              ? 'border-brand-primary bg-brand-yellow-soft text-brand-secondary'
              : 'border-brand-accent/25 bg-brand-accent/10 text-brand-accent'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {formError.code === ERROR_CODES.DUPLICATE_SALE ? (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            )}
            <div className="space-y-1.5 min-w-0">
              <p className="text-[12.5px] leading-5 font-medium">
                {formError.message}
              </p>
              {formError.code === ERROR_CODES.DUPLICATE_SALE &&
                formError.existingId &&
                onJumpToExistingSale && (
                  <button
                    type="button"
                    onClick={() => onJumpToExistingSale(formError.existingId)}
                    className="inline-flex items-center rounded-lg bg-brand-secondary px-3 py-1.5 text-[11.5px] font-semibold text-neutral-surface hover:opacity-95 cursor-pointer"
                  >
                    Ubah Data yang Sudah Ada
                  </button>
                )}
            </div>
          </div>
        </div>
      )}

      {/* Formulir 5 Kolom */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Baris 1: Tanggal Transaksi & Nama Produk */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="sale-date"
              className="block text-label-caption font-semibold text-brand-secondary"
            >
              Tanggal Transaksi
            </label>
            <input
              id="sale-date"
              name="sale_date"
              type="date"
              max={todayWitaIso}
              value={values.sale_date}
              onChange={(event) =>
                handleFieldChange('sale_date', event.target.value)
              }
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.sale_date)}
              className={`h-11 w-full rounded-xl border px-3.5 text-body-regular text-text-primary outline-none transition-colors disabled:opacity-60 ${
                fieldErrors.sale_date
                  ? 'border-brand-accent bg-neutral-surface focus:ring-2 focus:ring-brand-accent/20'
                  : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
              }`}
            />
            {fieldErrors.sale_date && (
              <p className="text-label-caption text-brand-accent">
                {fieldErrors.sale_date}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sale-product"
              className="block text-label-caption font-semibold text-brand-secondary"
            >
              Nama Produk
            </label>
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full"
                style={{ backgroundColor: productColor }}
                aria-hidden="true"
              />
              <select
                id="sale-product"
                name="product_id"
                value={values.product_id || defaultProductId}
                onChange={(event) =>
                  handleFieldChange('product_id', event.target.value)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.product_id)}
                className={`h-11 w-full rounded-xl border pl-8 pr-3.5 text-body-regular font-medium text-brand-secondary outline-none transition-colors disabled:opacity-60 ${
                  fieldErrors.product_id
                    ? 'border-brand-accent bg-neutral-surface focus:ring-2 focus:ring-brand-accent/20'
                    : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
                }`}
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>
            {fieldErrors.product_id && (
              <p className="text-label-caption text-brand-accent">
                {fieldErrors.product_id}
              </p>
            )}
          </div>
        </div>

        {/* Baris 2: Jumlah Produksi & Jumlah Terjual */}
        <div className="grid grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="sale-produced"
              className="block text-label-caption font-semibold text-brand-secondary"
            >
              Jumlah Produksi{' '}
              <span className="font-normal text-text-muted">(Opsional)</span>
            </label>
            <div className="relative">
              <input
                id="sale-produced"
                name="quantity_produced"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                placeholder="Opsional"
                value={values.quantity_produced}
                onChange={(event) =>
                  handleFieldChange('quantity_produced', event.target.value)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.quantity_produced)}
                className={`h-11 w-full rounded-xl border pl-3.5 pr-11 text-body-medium font-semibold text-brand-secondary placeholder:font-normal placeholder:text-text-muted/60 outline-none transition-colors disabled:opacity-60 ${
                  fieldErrors.quantity_produced
                    ? 'border-brand-accent bg-neutral-surface focus:ring-2 focus:ring-brand-accent/20'
                    : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
                }`}
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-label-caption text-text-muted">
                {unitLabel}
              </span>
            </div>
            {fieldErrors.quantity_produced && (
              <p className="text-label-caption text-brand-accent">
                {fieldErrors.quantity_produced}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sale-sold"
              className="block text-label-caption font-semibold text-brand-secondary"
            >
              Jumlah Terjual
            </label>
            <div className="relative">
              <input
                id="sale-sold"
                name="quantity_sold"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                placeholder="0"
                value={values.quantity_sold}
                onChange={(event) =>
                  handleFieldChange('quantity_sold', event.target.value)
                }
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.quantity_sold)}
                className={`h-11 w-full rounded-xl border pl-3.5 pr-11 text-body-medium font-semibold text-brand-secondary placeholder:font-normal placeholder:text-text-muted/60 outline-none transition-colors disabled:opacity-60 ${
                  fieldErrors.quantity_sold
                    ? 'border-brand-accent bg-neutral-surface focus:ring-2 focus:ring-brand-accent/20'
                    : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
                }`}
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-label-caption text-text-muted">
                {unitLabel}
              </span>
            </div>
            {fieldErrors.quantity_sold && (
              <p className="text-label-caption text-brand-accent">
                {fieldErrors.quantity_sold}
              </p>
            )}
          </div>
        </div>

        {/* Baris 3: Total Harga */}
        <div className="space-y-1.5">
          <label
            htmlFor="sale-total"
            className="block text-label-caption font-semibold text-brand-secondary"
          >
            Total Harga (Rp)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-body-medium font-semibold text-text-muted">
              Rp
            </span>
            <input
              id="sale-total"
              name="total_amount"
              type="text"
              inputMode="decimal"
              placeholder="Contoh: 660000 atau 660000.50"
              value={values.total_amount}
              onChange={(event) =>
                handleFieldChange('total_amount', event.target.value)
              }
              disabled={isSubmitting}
              aria-invalid={Boolean(fieldErrors.total_amount)}
              className={`h-11 w-full rounded-xl border pl-10 pr-3.5 text-body-medium font-semibold text-brand-secondary placeholder:font-normal placeholder:text-text-muted/60 outline-none transition-colors disabled:opacity-60 ${
                fieldErrors.total_amount
                  ? 'border-brand-accent bg-neutral-surface focus:ring-2 focus:ring-brand-accent/20'
                  : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface focus:ring-2 focus:ring-brand-primary/30'
              }`}
            />
          </div>
          {fieldErrors.total_amount ? (
            <p className="text-label-caption text-brand-accent">
              {fieldErrors.total_amount}
            </p>
          ) : (
            <p className="text-[11px] leading-4 text-text-muted">
              Masukkan angka tanpa titik ribuan; gunakan titik untuk desimal
              (maks. 2 angka desimal).
            </p>
          )}
        </div>

        {/* Preview Otomatis Sisa Produk / Waste (Hanya UI, tidak dikirim ke API) */}
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 ${
            wastePreview.status === 'invalid'
              ? 'border-brand-accent/35 bg-brand-accent/10'
              : 'border-brand-primary/65 bg-brand-yellow-soft'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                wastePreview.status === 'invalid'
                  ? 'bg-brand-accent text-neutral-surface'
                  : 'bg-brand-primary text-brand-secondary'
              }`}
              aria-hidden="true"
            >
              <BarChart2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] leading-4 font-bold text-brand-secondary">
                Perkiraan Sisa Produk (Otomatis)
              </p>
              <p className="text-[11px] leading-4 text-text-muted truncate">
                {wastePreview.status === 'valid'
                  ? `Dihitung dari Produksi (${formatInteger(wastePreview.produced)}) − Terjual (${formatInteger(wastePreview.sold)})`
                  : wastePreview.status === 'invalid'
                    ? 'Jumlah terjual melebihi jumlah produksi'
                    : 'Kosongkan produksi bila tidak diketahui — sisa dihitung otomatis saat terisi'}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-[12px] leading-4 font-bold whitespace-nowrap ${
              wastePreview.status === 'invalid'
                ? 'border-brand-accent/30 bg-neutral-surface text-brand-accent'
                : 'border-brand-primary bg-brand-primary/35 text-brand-secondary'
            }`}
          >
            {wastePreview.status === 'valid'
              ? `${formatInteger(wastePreview.waste)} ${unitLabel} (${formatDecimal(wastePreview.ratePercent, 1)}% waste)`
              : wastePreview.status === 'invalid'
                ? 'Tidak valid'
                : '—'}
          </span>
        </div>

        {/* Tombol Simpan */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-secondary px-5 text-body-medium font-semibold text-neutral-surface shadow-[0_10px_20px_-8px_rgba(61,18,0,0.45)] transition-opacity hover:opacity-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              <span>Menyimpan Data...</span>
            </>
          ) : (
            <>
              <span>Simpan Data Penjualan</span>
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </section>
  );
}
