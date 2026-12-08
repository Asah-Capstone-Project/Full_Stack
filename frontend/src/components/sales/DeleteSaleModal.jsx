import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Trash2, X } from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import { getProductColor } from '../../constants/productColors';
import { deleteSale } from '../../services/salesService';
import {
  formatInteger,
  formatRupiah,
  formatShortDateWita,
} from '../../utils/formatters';

export default function DeleteSaleModal({
  sale,
  onClose,
  onDeleted,
  onNotFound,
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDeleting, onClose]);

  const handleConfirmDelete = async () => {
    if (isDeleting || !sale?.id) {
      return;
    }

    setErrorMessage('');
    setIsDeleting(true);

    try {
      await deleteSale(sale.id);
      onDeleted();
    } catch (err) {
      const code = err?.code || ERROR_CODES.INTERNAL_ERROR;
      if (code === ERROR_CODES.NOT_FOUND) {
        setErrorMessage(
          'Data penjualan sudah tidak ditemukan. Daftar akan diperbarui.',
        );
        onNotFound?.();
      } else {
        setErrorMessage(
          err?.message ||
            ERROR_MESSAGES[code] ||
            ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-sale-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 backdrop-blur-xs p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-accent/10 text-brand-accent">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="delete-sale-modal-title"
                className="text-heading-3 text-brand-secondary"
              >
                Hapus Catatan Penjualan?
              </h2>
              <p className="text-label-caption text-text-muted">
                Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Tutup konfirmasi hapus"
            className="rounded-full p-1.5 text-text-muted hover:bg-neutral-bg hover:text-brand-secondary cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Ringkasan Data yang Akan Dihapus */}
        <div className="rounded-2xl border border-neutral-border bg-neutral-bg p-4 space-y-2 text-[13px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Tanggal</span>
            <strong className="font-semibold text-brand-secondary">
              {formatShortDateWita(sale?.sale_date)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Produk</span>
            <strong className="inline-flex items-center gap-1.5 font-semibold text-brand-secondary">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: getProductColor(sale?.product_name),
                }}
                aria-hidden="true"
              />
              <span>{sale?.product_name}</span>
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-text-muted">Jumlah Terjual</span>
            <strong className="font-semibold text-brand-secondary">
              {formatInteger(sale?.quantity_sold)} {sale?.unit_label || 'pcs'}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-border/70">
            <span className="text-text-muted">Total Harga</span>
            <strong className="font-bold text-brand-secondary">
              {formatRupiah(sale?.total_amount)}
            </strong>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-brand-accent/25 bg-brand-accent/10 px-3.5 py-2.5 flex items-start gap-2 text-label-caption text-brand-accent"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2.5 text-body-medium font-medium text-text-muted hover:text-brand-secondary cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-accent px-5 py-2.5 text-body-medium font-semibold text-neutral-surface hover:opacity-95 cursor-pointer disabled:opacity-60"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Menghapus...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Ya, Hapus Data</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
