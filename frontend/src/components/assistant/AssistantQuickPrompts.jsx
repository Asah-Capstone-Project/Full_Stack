import {
  ArrowUpRight,
  BookOpen,
  HelpCircle,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

const QUICK_PROMPTS = [
  {
    id: 'prompt-prediction',
    category: 'Prediksi Besok',
    intent: 'prediction',
    icon: Sparkles,
    message:
      'Berapa rekomendasi produksi Banana Strudel, Banana Nugget, dan Banana Cake untuk besok?',
  },
  {
    id: 'prompt-sales',
    category: 'Ringkasan Penjualan',
    intent: 'sales',
    icon: TrendingUp,
    message:
      'Bagaimana ringkasan penjualan 30 hari terakhir dan produk mana yang paling laris?',
  },
  {
    id: 'prompt-import-guide',
    category: 'Panduan Impor',
    intent: 'system_guide',
    icon: BookOpen,
    message:
      'Bagaimana cara mengunggah file CSV atau XLSX data penjualan sesuai template?',
  },
  {
    id: 'prompt-readiness-guide',
    category: 'Panduan Prediksi',
    intent: 'system_guide',
    icon: HelpCircle,
    message:
      'Apa syarat data penjualan agar prediksi produksi harian bisa dijalankan?',
  },
];

export default function AssistantQuickPrompts({ disabled, onSelectPrompt }) {
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted text-center sm:text-left">
        SARAN PERTANYAAN CEPAT
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {QUICK_PROMPTS.map((prompt) => {
          const Icon = prompt.icon;
          return (
            <button
              key={prompt.id}
              type="button"
              disabled={disabled}
              onClick={() =>
                onSelectPrompt({
                  message: prompt.message,
                  intent: prompt.intent,
                })
              }
              className="group text-left rounded-2xl border border-neutral-border bg-neutral-surface p-4 shadow-2xs transition-all hover:border-brand-primary hover:bg-brand-yellow-soft/35 cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-yellow-soft px-2.5 py-1 text-[10.5px] font-bold text-brand-secondary">
                  <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{prompt.category}</span>
                </span>
                <ArrowUpRight
                  className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-secondary shrink-0"
                  aria-hidden="true"
                />
              </div>

              <p className="text-[13px] leading-[19px] font-medium text-brand-secondary">
                {prompt.message}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
