import { Loader2, Send } from 'lucide-react';
import { ASSISTANT_MAX_MESSAGE_LENGTH } from '../../services/assistantService';
import { formatInteger } from '../../utils/formatters';

export default function AssistantComposer({
  value,
  onChange,
  onSubmit,
  isSending,
  validationError,
}) {
  const trimmedLength = value.trim().length;
  const rawLength = value.length;
  const isOverLimit = trimmedLength > ASSISTANT_MAX_MESSAGE_LENGTH;
  const showCounter = rawLength >= Math.floor(ASSISTANT_MAX_MESSAGE_LENGTH * 0.75);
  const canSend = !isSending && trimmedLength > 0 && !isOverLimit;

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className="border-t border-neutral-border bg-neutral-surface p-3.5 sm:p-4 space-y-2"
    >
      <div
        className={`flex items-end gap-2 rounded-2xl border bg-neutral-bg p-2 transition-colors ${
          validationError || isOverLimit
            ? 'border-brand-accent focus-within:ring-2 focus-within:ring-brand-accent/20'
            : 'border-neutral-border focus-within:border-brand-secondary focus-within:bg-neutral-surface focus-within:ring-2 focus-within:ring-brand-primary/30'
        }`}
      >
        <label htmlFor="assistant-chat-input" className="sr-only">
          Tulis pertanyaan untuk Asisten AI Bananettes
        </label>
        <textarea
          id="assistant-chat-input"
          rows={1}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSending}
          placeholder="Tanyakan penjualan, rekomendasi produksi besok, atau panduan sistem..."
          aria-invalid={Boolean(validationError || isOverLimit)}
          className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[13.5px] leading-5 text-text-primary placeholder:text-text-muted/75 outline-none disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label="Kirim pesan"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 text-[13px] font-semibold text-neutral-surface shadow-2xs transition-opacity hover:opacity-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isSending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {isSending ? 'Mengirim...' : 'Kirim'}
          </span>
        </button>
      </div>

      {/* Baris Validasi & Penghitung Karakter */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        {validationError ? (
          <p className="text-label-caption text-brand-accent font-medium">
            {validationError}
          </p>
        ) : (
          <p className="text-[11px] leading-4 text-text-muted">
            Tekan <strong className="font-semibold">Enter</strong> untuk kirim
            • <strong className="font-semibold">Shift+Enter</strong> untuk baris
            baru
          </p>
        )}

        {showCounter && (
          <span
            className={`text-[11px] font-semibold tabular-nums ${
              isOverLimit ? 'text-brand-accent' : 'text-text-muted'
            }`}
          >
            {formatInteger(trimmedLength)} /{' '}
            {formatInteger(ASSISTANT_MAX_MESSAGE_LENGTH)}
          </span>
        )}
      </div>
    </form>
  );
}
