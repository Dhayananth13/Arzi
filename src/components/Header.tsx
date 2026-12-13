import { Play, RotateCcw, Settings, Radio, FolderOpen, Download } from 'lucide-react';

interface HeaderProps {
  activeEngineLabel: string;
  isDemoRunning: boolean;
  applicationsCount: number;
  canInstallPwa?: boolean;
  onRunDemo: () => void;
  onNewArzi: () => void;
  onOpenApplications: () => void;
  onOpenSettings: () => void;
  onInstallPwa?: () => void;
}

export function Header({
  activeEngineLabel,
  isDemoRunning,
  applicationsCount,
  canInstallPwa = false,
  onRunDemo,
  onNewArzi,
  onOpenApplications,
  onOpenSettings,
  onInstallPwa,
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

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-2.5">
            {canInstallPwa && onInstallPwa && (
              <button
                type="button"
                data-testid="install-pwa-btn"
                onClick={onInstallPwa}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F54D34] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-[#dc3f28] sm:min-h-[48px] sm:px-4 sm:py-2.5 sm:text-sm whitespace-nowrap"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Install Arzi</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRunDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#b3261e] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-[#961f18] sm:min-h-[48px] sm:px-4 sm:py-2.5 sm:text-sm whitespace-nowrap"
            >
              <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
              <span>{isDemoRunning ? 'Replay Demo' : 'Demo'}</span>
            </button>

            <button
              type="button"
              data-testid="my-applications-btn"
              onClick={onOpenApplications}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] sm:min-h-[48px] sm:px-4 sm:py-2.5 sm:text-sm whitespace-nowrap"
            >
              <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>My applications</span>
              {applicationsCount > 0 && (
                <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-[#1d2a4d] px-1.5 py-0.5 text-xs font-bold text-white">
                  {applicationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="start-new-petition-btn"
              onClick={onNewArzi}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] sm:min-h-[48px] sm:px-4 sm:py-2.5 sm:text-sm whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Start new petition</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] sm:min-h-[48px] sm:px-4 sm:py-2.5 sm:text-sm whitespace-nowrap"
            >
              <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>
    </div>
  );
}
