import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import AssistantComposer from '../components/assistant/AssistantComposer';
import AssistantMessageBubble from '../components/assistant/AssistantMessageBubble';
import AssistantQuickPrompts from '../components/assistant/AssistantQuickPrompts';
import { ERROR_CODES, ERROR_MESSAGES } from '../constants/errorCodes';
import { useAuth } from '../context/AuthContext';
import {
  ASSISTANT_MAX_MESSAGE_LENGTH,
  sendAssistantMessage,
} from '../services/assistantService';

function createLocalMessageId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeAssistantError(err) {
  const code = err?.code || ERROR_CODES.INTERNAL_ERROR;
  const fallbackMessage =
    ERROR_MESSAGES[code] || ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR];

  let message = err?.message || fallbackMessage;

  if (
    code === ERROR_CODES.VALIDATION_FAILED &&
    Array.isArray(err?.details) &&
    err.details.length > 0 &&
    err.details[0]?.message
  ) {
    message = err.details[0].message;
  }

  return {
    code,
    message,
    retryAfter: err?.retryAfter ?? null,
    requestId: err?.requestId || null,
  };
}

export default function AssistantPage() {
  const { user } = useAuth();
  const displayName = user?.full_name || 'Pemilik Bananettes';

  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const messagesEndRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0 || isSending) {
      messagesEndRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'end',
      });
    }
  }, [messages.length, isSending]);

  const dispatchMessage = useCallback(
    async ({ message, intent, appendUserBubble = true, removeErrorId = null }) => {
      if (isSending) {
        return;
      }

      const trimmed = typeof message === 'string' ? message.trim() : '';

      if (!trimmed) {
        setValidationError('Tulis pertanyaan terlebih dahulu sebelum mengirim.');
        return;
      }

      if (trimmed.length > ASSISTANT_MAX_MESSAGE_LENGTH) {
        setValidationError(
          `Pesan maksimal ${ASSISTANT_MAX_MESSAGE_LENGTH} karakter.`,
        );
        return;
      }

      setValidationError('');
      setIsSending(true);

      const nowIso = new Date().toISOString();

      setMessages((prev) => {
        const filtered = removeErrorId
          ? prev.filter((item) => item.id !== removeErrorId)
          : prev;

        if (!appendUserBubble) {
          return filtered;
        }

        return [
          ...filtered,
          {
            id: createLocalMessageId('user'),
            role: 'user',
            text: trimmed,
            timestamp: nowIso,
          },
        ];
      });

      try {
        const data = await sendAssistantMessage({
          message: trimmed,
          intent,
        });

        if (!isMountedRef.current) {
          return;
        }

        setMessages((prev) => [
          ...prev,
          {
            id: createLocalMessageId('assistant'),
            role: 'assistant',
            text:
              data?.answer ||
              'Maaf, asisten tidak mengirimkan isi jawaban. Silakan coba lagi.',
            intent: data?.intent || null,
            sources: Array.isArray(data?.sources) ? data.sources : [],
            navigation: data?.navigation ?? null,
            timestamp: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        if (!isMountedRef.current) {
          return;
        }

        const normalized = normalizeAssistantError(err);

        setMessages((prev) => [
          ...prev,
          {
            id: createLocalMessageId('error'),
            role: 'error',
            text: normalized.message,
            errorCode: normalized.code,
            retryAfter: normalized.retryAfter,
            requestId: normalized.requestId,
            retryPayload: {
              message: trimmed,
              intent,
            },
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        if (isMountedRef.current) {
          setIsSending(false);
        }
      }
    },
    [isSending],
  );

  const handleSubmitComposer = useCallback(() => {
    const trimmed = inputValue.trim();

    if (!trimmed) {
      setValidationError('Tulis pertanyaan terlebih dahulu sebelum mengirim.');
      return;
    }

    if (trimmed.length > ASSISTANT_MAX_MESSAGE_LENGTH) {
      setValidationError(
        `Pesan maksimal ${ASSISTANT_MAX_MESSAGE_LENGTH} karakter.`,
      );
      return;
    }

    setInputValue('');
    dispatchMessage({ message: trimmed });
  }, [inputValue, dispatchMessage]);

  const handleSelectQuickPrompt = useCallback(
    ({ message, intent }) => {
      setInputValue('');
      dispatchMessage({ message, intent });
    },
    [dispatchMessage],
  );

  const handleRetryFailed = useCallback(
    (errorEntry) => {
      if (!errorEntry?.retryPayload) {
        return;
      }
      dispatchMessage({
        message: errorEntry.retryPayload.message,
        intent: errorEntry.retryPayload.intent,
        appendUserBubble: false,
        removeErrorId: errorEntry.id,
      });
    },
    [dispatchMessage],
  );

  const handleResetChat = useCallback(() => {
    if (isSending) {
      return;
    }
    setMessages([]);
    setInputValue('');
    setValidationError('');
  }, [isSending]);

  const handleInputChange = (nextValue) => {
    setInputValue(nextValue);
    if (validationError) {
      setValidationError('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Halaman Asisten AI */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted">
            <span
              className="h-2 w-2 rounded-full bg-brand-primary"
              aria-hidden="true"
            />
            <span>SMART NAVIGATION • ASISTEN AI</span>
          </div>
          <h1 className="font-display text-[26px] leading-[32px] md:text-[32px] md:leading-[38px] font-bold tracking-tight text-brand-secondary">
            Asisten AI Bananettes
          </h1>
          <p className="text-body-regular text-text-muted">
            Tanyakan ringkasan penjualan, prediksi besok, atau panduan sistem.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleResetChat}
            disabled={isSending}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-surface px-4 py-2 text-[12.5px] font-semibold text-brand-secondary hover:bg-brand-yellow-soft transition-colors cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Obrolan Baru</span>
          </button>
        )}
      </header>

      {/* Kontainer Utama Chat */}
      <section
        aria-label="Ruang percakapan Asisten AI"
        className="rounded-[24px] border border-neutral-border bg-neutral-surface shadow-2xs overflow-hidden flex flex-col"
      >
        {/* Area Daftar Pesan / Empty State */}
        <div className="min-h-[400px] max-h-[62vh] overflow-y-auto bg-neutral-bg/50 p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-4 sm:py-6 space-y-6">
              {/* Kartu Sapaan Awal */}
              <div className="rounded-[22px] border border-brand-primary/50 bg-brand-yellow-soft/55 p-5 sm:p-6 space-y-1.5">
                <h2 className="text-heading-2 text-brand-secondary">
                  Halo, {displayName}
                </h2>
                <p className="text-body-regular text-brand-secondary/85">
                  Tanyakan rekomendasi produksi, ringkasan penjualan 30 hari
                  terakhir, atau cara penggunaan Bananettes SPK.
                </p>
              </div>

              {/* Saran Pertanyaan Siap Klik */}
              <AssistantQuickPrompts
                disabled={isSending}
                onSelectPrompt={handleSelectQuickPrompt}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((entry) => (
                <AssistantMessageBubble
                  key={entry.id}
                  entry={entry}
                  isSending={isSending}
                  onRetryFailed={handleRetryFailed}
                />
              ))}

              {/* Indikator Mengetik / Memproses */}
              {isSending && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex justify-start items-start"
                >
                  <div className="rounded-[20px] rounded-bl-md border border-neutral-border bg-neutral-surface px-4 py-3 shadow-2xs inline-flex items-center gap-2 text-[13px] text-text-muted">
                    <Loader2
                      className="h-4 w-4 animate-spin text-brand-secondary shrink-0"
                      aria-hidden="true"
                    />
                    <span>Menyiapkan jawaban...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Composer Bawah */}
        <AssistantComposer
          value={inputValue}
          onChange={handleInputChange}
          onSubmit={handleSubmitComposer}
          isSending={isSending}
          validationError={validationError}
        />
      </section>
    </div>
  );
}
