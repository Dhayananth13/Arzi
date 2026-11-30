import { Play, RotateCcw, Settings, AlertTriangle, Radio } from 'lucide-react';

interface HeaderProps {
  activeEngineLabel: string;
  isDemoRunning: boolean;
  missingGemini: boolean;
  missingWispr: boolean;
  onRunDemo: () => void;
  onNewArzi: () => void;
  onOpenSettings: () => void;
}

export function Header({
  activeEngineLabel,
  isDemoRunning,
  missingGemini,
  missingWispr,
  onRunDemo,
  onNewArzi,
  onOpenSettings,
}: HeaderProps) {
  return (
    <div className="no-print">
      <header className="border-b-2 border-[#1d2a4d]/15 bg-[#fffdf8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-3">
              <h1 className="font-heading text-3xl font-bold tracking-tight text-[#1d2a4d] sm:text-4xl">
                Arzi<span className="text-[#b3261e]">.</span>
              </h1>
              <button
                type="button"
                data-testid="speech-engine-pill"
                onClick={onOpenSettings}
                title="Active speech engine — click to change in Settings"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#1d2a4d]/20 bg-[#f6f1e7] px-3 py-1 text-xs font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d]/40 hover:bg-[#ede5d5] whitespace-nowrap shrink-0"
              >
                <Radio className="h-3.5 w-3.5 text-[#b3261e]" aria-hidden="true" />
                <span>{activeEngineLabel}</span>
              </button>
            </div>
            <p className="mt-0.5 text-sm font-medium text-[#1d2a4d]/80 sm:text-base">
              बोलिए, अर्ज़ी हम लिखेंगे · Speak it. We&apos;ll write it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRunDemo}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#b3261e] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-[#961f18] whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{isDemoRunning ? 'Replay Demo' : '▶ Demo'}</span>
            </button>

            <button
              type="button"
              onClick={onNewArzi}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>New arzi</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>

      {(missingGemini || missingWispr) && (
        <div
          role="status"
          className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-950 sm:px-6"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-1 text-sm font-medium sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
            {missingGemini && (
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Gemini key not set — live conversations need GEMINI_API_KEY in .env. You can still try ▶ Demo.
                </span>
              </div>
            )}
            {missingWispr && (
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Wispr key not set — using Gemini/browser speech for now.
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
