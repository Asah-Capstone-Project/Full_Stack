import { CheckCircle2, FileText, Sparkles } from 'lucide-react';
import {
  formatDecimal,
  formatInteger,
  formatShortDateWita,
  toSafeNumber,
} from '../../utils/formatters';

function SummaryCardSkeleton() {
  return (
    <div className="rounded-[22px] border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex items-start gap-3.5 animate-pulse">
      <div className="h-10 w-10 rounded-full bg-neutral-border/70 shrink-0" />
      <div className="space-y-2 flex-1 min-w-0">
        <div className="h-3 w-28 rounded bg-neutral-border/70" />
        <div className="h-7 w-24 rounded bg-neutral-border" />
        <div className="h-3 w-36 rounded bg-neutral-border/60" />
      </div>
    </div>
  );
}

export default function HistorySummaryCards({
  items,
  total,
  loading,
  detailCache,
}) {
  if (loading && items.length === 0) {
    return (
      <section
        aria-label="Memuat ringkasan riwayat prediksi"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <SummaryCardSkeleton />
        <SummaryCardSkeleton />
        <SummaryCardSkeleton />
      </section>
    );
  }

  const enrichedItems = items.map((run) => detailCache[run.id] || run);
  const loadedCount = enrichedItems.length;
  const totalCount = toSafeNumber(total) ?? loadedCount;

  const succeededRuns = enrichedItems.filter(
    (run) => run.status === 'succeeded',
  );
  const failedRuns = enrichedItems.filter((run) => run.status === 'failed');

  const succeededCount = succeededRuns.length;
  const failedCount = failedRuns.length;
  const succeededRate =
    loadedCount > 0 ? (succeededCount / loadedCount) * 100 : null;

  const runsWithSource = enrichedItems.filter(
    (run) =>
      run.explanation?.source === 'ai' ||
      run.explanation?.source === 'fallback',
  );
  const aiCount = enrichedItems.filter(
    (run) => run.explanation?.source === 'ai',
  ).length;
  const fallbackCount = enrichedItems.filter(
    (run) => run.explanation?.source === 'fallback',
  ).length;

  const hasExplanationSourceInfo = runsWithSource.length > 0;
  const aiPercent =
    succeededCount > 0 ? Math.round((aiCount / succeededCount) * 100) : null;

  const latestTargetDate = enrichedItems[0]?.target_date || null;

  return (
    <section
      aria-label="Ringkasan statistik riwayat prediksi"
      className="grid grid-cols-1 sm:grid-cols-3 gap-4"
    >
      {/* Kartu 1: Prediksi Berhasil */}
      <article className="rounded-[22px] border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex items-start gap-3.5 min-w-0">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary"
          aria-hidden="true"
        >
          <CheckCircle2 className="h-5 w-5" />
        </span>

        <div className="min-w-0 space-y-1">
          <p className="text-[10.5px] leading-4 font-bold uppercase tracking-[0.12em] text-text-muted">
            PREDIKSI BERHASIL
          </p>
          <p className="font-display text-[22px] leading-[28px] font-bold text-brand-secondary">
            {formatInteger(succeededCount)}{' '}
            <span className="text-[14px] font-semibold text-text-muted">
              {succeededRate !== null
                ? `(${formatDecimal(succeededRate, 1)}%)`
                : 'catatan'}
            </span>
          </p>
          <p className="text-[11.5px] leading-4 text-text-muted">
            {loadedCount > 0
              ? `Dari ${formatInteger(loadedCount)} data termuat (${formatInteger(totalCount)} total)`
              : 'Belum ada riwayat prediksi tercatat'}
          </p>
        </div>
      </article>

      {/* Kartu 2: Penjelasan AI atau Target Terakhir */}
      <article className="rounded-[22px] border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex items-start gap-3.5 min-w-0">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary"
          aria-hidden="true"
        >
          <Sparkles className="h-5 w-5" />
        </span>

        <div className="min-w-0 space-y-1">
          <p className="text-[10.5px] leading-4 font-bold uppercase tracking-[0.12em] text-text-muted">
            {hasExplanationSourceInfo ? 'PENJELASAN AI' : 'TARGET TERAKHIR'}
          </p>
          <p className="font-display text-[22px] leading-[28px] font-bold text-brand-secondary truncate">
            {hasExplanationSourceInfo ? (
              <>
                {formatInteger(aiCount)} Run{' '}
                {aiPercent !== null && (
                  <span className="text-[14px] font-semibold text-text-muted">
                    ({aiPercent}%)
                  </span>
                )}
              </>
            ) : latestTargetDate ? (
              formatShortDateWita(latestTargetDate)
            ) : (
              '—'
            )}
          </p>
          <p className="text-[11.5px] leading-4 text-text-muted">
            {hasExplanationSourceInfo
              ? 'Penjelasan disusun otomatis oleh layanan AI'
              : 'Tanggal target prediksi terbaru tersimpan'}
          </p>
        </div>
      </article>

      {/* Kartu 3: Template Cadangan (Angka Tunggal + Info Gagal di Subteks) */}
      <article className="rounded-[22px] border border-neutral-border bg-neutral-surface p-5 shadow-2xs flex items-start gap-3.5 min-w-0">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-bg border border-neutral-border text-text-muted"
          aria-hidden="true"
        >
          <FileText className="h-5 w-5" />
        </span>

        <div className="min-w-0 space-y-1">
          <p className="text-[10.5px] leading-4 font-bold uppercase tracking-[0.12em] text-text-muted">
            TEMPLATE CADANGAN
          </p>
          <p className="font-display text-[22px] leading-[28px] font-bold text-brand-secondary">
            {formatInteger(fallbackCount)} Run
          </p>
          <p className="text-[11.5px] leading-4 text-text-muted">
            {failedCount > 0
              ? `Mode cadangan • ${formatInteger(failedCount)} gagal diproses`
              : 'Mode cadangan saat layanan AI tidak tersedia'}
          </p>
        </div>
      </article>
    </section>
  );
}
