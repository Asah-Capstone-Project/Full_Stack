import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FileText,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import { ERROR_CODES } from '../../constants/errorCodes';
import { resolveAssistantNavigation } from '../../utils/assistantNavigation';
import { formatInteger, formatTimeWita } from '../../utils/formatters';

const BULLET_LINE_PATTERN = /^(?:[-•*])\s+(.*)$/;
const ORDERED_LINE_PATTERN = /^\d+[.)]\s+(.*)$/;

/**
 * Formatter ringan yang aman untuk jawaban asisten tanpa dangerouslySetInnerHTML
 * dan tanpa library markdown eksternal. Memisahkan paragraf, daftar bullet, dan daftar bernomor.
 */
function parseSafeBlocks(rawText) {
  const text = String(rawText ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return [];
  }

  const lines = text.split('\n');
  const blocks = [];
  let currentBlock = null;

  const flushCurrent = () => {
    if (currentBlock) {
      blocks.push(currentBlock);
      currentBlock = null;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushCurrent();
      continue;
    }

    const bulletMatch = BULLET_LINE_PATTERN.exec(trimmed);
    if (bulletMatch) {
      if (currentBlock?.type !== 'ul') {
        flushCurrent();
        currentBlock = { type: 'ul', items: [] };
      }
      currentBlock.items.push(bulletMatch[1]);
      continue;
    }

    const orderedMatch = ORDERED_LINE_PATTERN.exec(trimmed);
    if (orderedMatch) {
      if (currentBlock?.type !== 'ol') {
        flushCurrent();
        currentBlock = { type: 'ol', items: [] };
      }
      currentBlock.items.push(orderedMatch[1]);
      continue;
    }

    if (currentBlock?.type !== 'p') {
      flushCurrent();
      currentBlock = { type: 'p', lines: [] };
    }
    currentBlock.lines.push(trimmed);
  }

  flushCurrent();
  return blocks;
}

function SafeAssistantText({ text }) {
  const blocks = parseSafeBlocks(text);

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-[22px] text-text-primary break-words">
      {blocks.map((block, blockIdx) => {
        if (block.type === 'ul') {
          return (
            <ul
              key={`ul-${blockIdx}`}
              className="list-disc pl-5 space-y-1 text-text-primary"
            >
              {block.items.map((item, itemIdx) => (
                <li key={`li-${blockIdx}-${itemIdx}`}>{item}</li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol
              key={`ol-${blockIdx}`}
              className="list-decimal pl-5 space-y-1 text-text-primary"
            >
              {block.items.map((item, itemIdx) => (
                <li key={`oli-${blockIdx}-${itemIdx}`}>{item}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={`p-${blockIdx}`} className="whitespace-pre-line">
            {block.lines.join('\n')}
          </p>
        );
      })}
    </div>
  );
}

export default function AssistantMessageBubble({
  entry,
  isSending,
  onRetryFailed,
}) {
  const navigate = useNavigate();
  const timeLabel = formatTimeWita(entry.timestamp);

  // Gelembung pesan pengguna
  if (entry.role === 'user') {
    return (
      <div className="flex justify-end gap-2.5 items-end">
        <div className="max-w-[85%] sm:max-w-[75%] space-y-1">
          <div className="rounded-[20px] rounded-br-md bg-brand-secondary px-4 py-3 text-[13.5px] leading-[21px] text-neutral-surface shadow-2xs whitespace-pre-line break-words">
            {entry.text}
          </div>
          {timeLabel && (
            <p className="text-[10.5px] text-text-muted text-right pr-1">
              {timeLabel}
            </p>
          )}
        </div>

        <span
          className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-secondary/10 text-brand-secondary border border-neutral-border"
          aria-hidden="true"
        >
          <User className="h-4 w-4" />
        </span>
      </div>
    );
  }

  // Gelembung error ramah dengan tombol Coba Lagi
  if (entry.role === 'error') {
    const isRateLimited = entry.errorCode === ERROR_CODES.RATE_LIMITED;
    const isTimeout = entry.errorCode === ERROR_CODES.AI_TIMEOUT;

    return (
      <div className="flex justify-start gap-2.5 items-start">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-accent/10 text-brand-accent border border-brand-accent/25 mt-0.5"
          aria-hidden="true"
        >
          {isRateLimited || isTimeout ? (
            <Clock className="h-4 w-4" />
          ) : (
            <AlertCircle className="h-4 w-4" />
          )}
        </span>

        <div
          role="alert"
          className={`max-w-[88%] sm:max-w-[78%] rounded-[20px] rounded-bl-md border p-4 space-y-2.5 ${
            isRateLimited
              ? 'border-brand-primary bg-brand-yellow-soft text-brand-secondary'
              : 'border-brand-accent/25 bg-brand-accent/8 text-brand-accent'
          }`}
        >
          <div className="space-y-1">
            <p className="text-[13px] font-bold leading-5">
              {isRateLimited
                ? 'Permintaan Dibatasi Sementara'
                : isTimeout
                  ? 'Asisten AI Membutuhkan Waktu Lebih Lama'
                  : 'Gagal Mendapatkan Balasan Asisten'}
            </p>
            <p className="text-[12.5px] leading-5 opacity-95">
              {entry.text}
              {isTimeout &&
                ' Layanan AI mungkin sedang menyala. Silakan coba kirim ulang.'}
              {isRateLimited &&
                typeof entry.retryAfter === 'number' &&
                entry.retryAfter > 0 &&
                ` Coba kembali dalam sekitar ${formatInteger(entry.retryAfter)} detik.`}
            </p>
            {entry.requestId && (
              <p className="text-[10.5px] font-mono opacity-75 break-all">
                ID: {entry.requestId}
              </p>
            )}
          </div>

          {entry.retryPayload && (
            <button
              type="button"
              disabled={isSending}
              onClick={() => onRetryFailed(entry)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-secondary px-3.5 py-2 text-[12px] font-semibold text-neutral-surface hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-55"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Coba Lagi</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Gelembung balasan Asisten AI
  const sources = Array.isArray(entry.sources) ? entry.sources : [];
  const resolvedNav = resolveAssistantNavigation(entry.navigation);

  return (
    <div className="flex justify-start gap-2.5 items-start">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-primary text-brand-secondary shadow-2xs mt-0.5"
        aria-hidden="true"
      >
        <Sparkles className="h-4 w-4" />
      </span>

      <div className="max-w-[88%] sm:max-w-[78%] space-y-1 min-w-0">
        <div className="rounded-[20px] rounded-bl-md border border-neutral-border bg-neutral-surface p-4 shadow-2xs space-y-3">
          <SafeAssistantText text={entry.text} />

          {/* Chip Sumber Referensi (jika tersedia) */}
          {sources.length > 0 && (
            <div className="pt-2.5 border-t border-neutral-border/70 space-y-1.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-text-muted">
                Sumber Data
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((src, idx) => (
                  <span
                    key={`${src.title}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-border bg-neutral-bg px-2.5 py-1 text-[11px] text-brand-secondary max-w-full"
                  >
                    <FileText
                      className="h-3 w-3 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <span className="font-semibold truncate">{src.title}</span>
                    {src.type && (
                      <span className="rounded bg-brand-yellow-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-secondary shrink-0">
                        {src.type}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Tombol Smart Navigation (hanya tampil bila route valid di App.jsx) */}
          {resolvedNav && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate(resolvedNav.to)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-yellow-soft border border-brand-primary px-3.5 py-2 text-[12px] font-bold text-brand-secondary hover:bg-brand-primary/60 transition-colors cursor-pointer"
              >
                <span>{resolvedNav.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {timeLabel && (
          <p className="text-[10.5px] text-text-muted pl-1">{timeLabel}</p>
        )}
      </div>
    </div>
  );
}
