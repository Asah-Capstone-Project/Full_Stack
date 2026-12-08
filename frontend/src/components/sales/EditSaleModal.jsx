import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductColor } from '../../constants/productColors';
import { updateSale } from '../../services/salesService';
import { formatDecimal, formatInteger } from '../../utils/formatters';
import {
  computeWastePreview,
  formatTotalForInput,
  validateSaleFormValues,
} from './salesValidation';

export default function EditSaleModal({
  sale,
  products,
  todayWitaIso,
  onClose,
  onUpdated,
  onNotFound,
}) {
  const [values, setValues] = useState(() => ({
    sale_date: sale?.sale_date || '',
    product_id: sale?.product_id || '',
    quantity_produced:
      sale?.quantity_produced === null || sale?.quantity_produced === undefined
        ? ''
        : String(sale.quantity_produced),
    quantity_sold:
      sale?.quantity_sold === null || sale?.quantity_sold === undefined
        ? ''
        : String(sale.quantity_sold),
    total_amount: formatTotalForInput(sale?.total_amount),
  }));

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const productOptions = useMemo(() => {
    if (!sale?.product_id) {
      return products;
    }
    const exists = products.some((item) => item.id === sale.product_id);
    if (exists) {
      return products;
    }
    return [
      ...products,
      {
        id: sale.product_id,
        name: sale.product_name || 'Produk Arsip',
        unit_label: sale.unit_label || 'pcs',
      },
    ];
  }, [products, sale]);

  const activeProduct = useMemo(
    () => productOptions.find((item) => item.id === values.product_id),
    [productOptions, values.product_id],
  );
  const unitLabel = activeProduct?.unit_label || sale?.unit_label || 'pcs';
  const productColor = getProductColor(activeProduct?.name || sale?.product_name);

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
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting || !sale?.id) {
      return;
    }

    const { errors, isValid, payload } = validateSaleFormValues(values, {
      todayWitaIso,
      allowEmptyProduced: true,
    });

    if (!isValid) {
      setFieldErrors(errors);
      setFormError(null);
      return;
    }

    // Kirim HANYA field yang benar-benar berubah sesuai kontrak PATCH /sales/{id}
    const patch = {};
    if (payload.sale_date !== sale.sale_date) {
      patch.sale_date = payload.sale_date;
    }
    if (payload.product_id !== sale.product_id) {
      patch.product_id = payload.product_id;
    }
    if (payload.quantity_sold !== Number(sale.quantity_sold)) {
      patch.quantity_sold = payload.quantity_sold;
    }
    const originalProduced =
      sale.quantity_produced === null || sale.quantity_produced === undefined
        ? null
        : Number(sale.quantity_produced);
    if (payload.quantity_produced !== originalProduced) {
      patch.quantity_produced = payload.quantity_produced;
    }
    if (Number(payload.total_amount) !== Number(sale.total_amount)) {
      patch.total_amount = payload.total_amount;
    }

    if (Object.keys(patch).length === 0) {
      setFormError({
        code: 'NO_CHANGES',
        message: 'Belum ada perubahan data untuk disimpan.',
      });
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setIsSubmitting(true);

    try {
      await updateSale(sale.id, patch);
      onUpdated();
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
          });
        }
      } else if (code === ERROR_CODES.DUPLICATE_SALE) {
        setFormError({
          code,
          message:
            'Kombinasi produk dan tanggal tersebut sudah tercatat pada baris lain.',
        });
      } else if (code === ERROR_CODES.NOT_FOUND) {
        setFormError({
          code,
          message:
            'Data penjualan tidak ditemukan atau sudah dihapus. Muat ulang tabel untuk melihat data terbaru.',
        });
        onNotFound?.();
      } else {
        setFormError({
          code,
          message:
            err?.message ||
            ERROR_MESSAGES[code] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-sale-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 backdrop-blur-xs p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-xl space-y-5">
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="edit-sale-modal-title"
              className="text-heading-2 text-brand-secondary"
            >
              Ubah Data Penjualan
            </h2>
            <p className="text-label-caption text-text-muted">
              Hanya kolom yang berubah yang akan dikirim ke server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Tutup modal ubah data"
            className="rounded-full p-1.5 text-text-muted hover:bg-neutral-bg hover:text-brand-secondary cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Alert Error */}
        {formError && (
          <div
            role="alert"
            className={`rounded-xl border px-3.5 py-3 flex items-start gap-2.5 text-[12.5px] leading-5 font-medium ${
              formError.code === ERROR_CODES.DUPLICATE_SALE ||
              formError.code === 'NO_CHANGES'
                ? 'border-brand-primary bg-brand-yellow-soft text-brand-secondary'
                : 'border-brand-accent/25 bg-brand-accent/10 text-brand-accent'
            }`}
          >
            {formError.code === ERROR_CODES.DUPLICATE_SALE ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{formError.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-sale-date"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Tanggal Transaksi
              </label>
              <input
                id="edit-sale-date"
                type="date"
                max={todayWitaIso}
                value={values.sale_date}
                onChange={(event) =>
                  handleFieldChange('sale_date', event.target.value)
                }
                disabled={isSubmitting}
                className={`h-11 w-full rounded-xl border px-3.5 text-body-regular text-text-primary outline-none transition-colors ${
                  fieldErrors.sale_date
                    ? 'border-brand-accent bg-neutral-surface'
                    : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface'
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
                htmlFor="edit-sale-product"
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
                  id="edit-sale-product"
                  value={values.product_id}
                  onChange={(event) =>
                    handleFieldChange('product_id', event.target.value)
                  }
                  disabled={isSubmitting}
                  className={`h-11 w-full rounded-xl border pl-8 pr-3.5 text-body-regular font-medium text-brand-secondary outline-none transition-colors ${
                    fieldErrors.product_id
                      ? 'border-brand-accent bg-neutral-surface'
                      : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface'
                  }`}
                >
                  {productOptions.map((product) => (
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

          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-sale-produced"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Jumlah Produksi{' '}
                <span className="font-normal text-text-muted">(Opsional)</span>
              </label>
              <div className="relative">
                <input
                  id="edit-sale-produced"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  placeholder="Kosongkan jika tidak diketahui"
                  value={values.quantity_produced}
                  onChange={(event) =>
                    handleFieldChange('quantity_produced', event.target.value)
                  }
                  disabled={isSubmitting}
                  className={`h-11 w-full rounded-xl border pl-3.5 pr-11 text-body-medium font-semibold text-brand-secondary outline-none transition-colors ${
                    fieldErrors.quantity_produced
                      ? 'border-brand-accent bg-neutral-surface'
                      : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface'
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
                htmlFor="edit-sale-sold"
                className="block text-label-caption font-semibold text-brand-secondary"
              >
                Jumlah Terjual
              </label>
              <div className="relative">
                <input
                  id="edit-sale-sold"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={values.quantity_sold}
                  onChange={(event) =>
                    handleFieldChange('quantity_sold', event.target.value)
                  }
                  disabled={isSubmitting}
                  className={`h-11 w-full rounded-xl border pl-3.5 pr-11 text-body-medium font-semibold text-brand-secondary outline-none transition-colors ${
                    fieldErrors.quantity_sold
                      ? 'border-brand-accent bg-neutral-surface'
                      : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface'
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

          <div className="space-y-1.5">
            <label
              htmlFor="edit-sale-total"
              className="block text-label-caption font-semibold text-brand-secondary"
            >
              Total Harga (Rp)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-body-medium font-semibold text-text-muted">
                Rp
              </span>
              <input
                id="edit-sale-total"
                type="text"
                inputMode="decimal"
                value={values.total_amount}
                onChange={(event) =>
                  handleFieldChange('total_amount', event.target.value)
                }
                disabled={isSubmitting}
                className={`h-11 w-full rounded-xl border pl-10 pr-3.5 text-body-medium font-semibold text-brand-secondary outline-none transition-colors ${
                  fieldErrors.total_amount
                    ? 'border-brand-accent bg-neutral-surface'
                    : 'border-neutral-border bg-neutral-bg focus:border-brand-secondary focus:bg-neutral-surface'
                }`}
              />
            </div>
            {fieldErrors.total_amount && (
              <p className="text-label-caption text-brand-accent">
                {fieldErrors.total_amount}
              </p>
            )}
          </div>

          {/* Preview Sisa Produk */}
          <div
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-2 ${
              wastePreview.status === 'invalid'
                ? 'border-brand-accent/35 bg-brand-accent/10 text-brand-accent'
                : 'border-brand-primary/65 bg-brand-yellow-soft text-brand-secondary'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-[12px] font-semibold">
              <BarChart2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Perkiraan Sisa (Otomatis)</span>
            </span>
            <strong className="text-[12.5px] font-bold">
              {wastePreview.status === 'valid'
                ? `${formatInteger(wastePreview.waste)} ${unitLabel} (${formatDecimal(wastePreview.ratePercent, 1)}%)`
                : wastePreview.status === 'invalid'
                  ? 'Melebihi produksi'
                  : '—'}
            </strong>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2.5 text-body-medium font-medium text-text-muted hover:text-brand-secondary cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-5 py-2.5 text-body-medium font-semibold text-neutral-surface hover:opacity-95 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Simpan Perubahan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
