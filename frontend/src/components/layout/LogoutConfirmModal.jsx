import { useEffect } from 'react';
import { Loader2, X } from 'lucide-react';

export default function LogoutConfirmModal({
  isOpen,
  isLoggingOut,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isLoggingOut) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isLoggingOut, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal={isOpen ? 'true' : undefined}
      aria-hidden={!isOpen}
      aria-labelledby="logout-confirm-modal-title"
      aria-describedby="logout-confirm-modal-desc"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-brand-secondary/50 backdrop-blur-[2px] p-4 transition-all duration-200 ease-out motion-reduce:transition-none ${
        isOpen
          ? 'visible opacity-100 pointer-events-auto'
          : 'invisible opacity-0 pointer-events-none'
      }`}
      onClick={(event) => {
        if (isOpen && event.target === event.currentTarget && !isLoggingOut) {
          onCancel();
        }
      }}
    >
      <div
        className={`w-full max-w-md rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-xl space-y-5 transition-all duration-200 ease-out transform motion-reduce:transition-none motion-reduce:transform-none ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0'
            : 'opacity-0 scale-95 translate-y-2'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <h2
              id="logout-confirm-modal-title"
              className="text-heading-3 text-brand-secondary"
            >
              Keluar dari Bananettes SPK?
            </h2>
            <p
              id="logout-confirm-modal-desc"
              className="text-body-regular text-[13.5px] leading-5 text-text-muted"
            >
              Sesi akun saat ini akan diakhiri dan Anda perlu masuk kembali
              untuk mengakses aplikasi.
            </p>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isLoggingOut}
            tabIndex={isOpen ? 0 : -1}
            aria-label="Tutup konfirmasi keluar"
            className="shrink-0 rounded-full p-1.5 text-text-muted hover:bg-neutral-bg hover:text-brand-secondary transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoggingOut}
            tabIndex={isOpen ? 0 : -1}
            className="rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2.5 text-body-medium font-semibold text-[#3B1F0E] hover:bg-neutral-bg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoggingOut}
            tabIndex={isOpen ? 0 : -1}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-accent px-5 py-2.5 text-body-medium font-semibold text-neutral-surface hover:opacity-95 transition-opacity cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoggingOut ? (
              <>
                <Loader2
                  className="h-4 w-4 animate-spin shrink-0"
                  aria-hidden="true"
                />
                <span>Keluar...</span>
              </>
            ) : (
              <span>Keluar</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
