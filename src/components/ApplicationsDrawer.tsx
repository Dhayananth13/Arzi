import { useEffect } from 'react';
import {
  X,
  FileText,
  Clock,
  ArrowUpRight,
  Trash2,
  FastForward,
  CheckCircle2,
  FolderOpen,
} from 'lucide-react';
import { DOC_TYPE_LABELS, SavedApplication } from '../types';
import {
  FOLLOW_UP_THRESHOLD_DAYS,
  daysSinceSubmitted,
  getNextHigherOfficer,
} from '../utils/applications';

interface ApplicationsDrawerProps {
  open: boolean;
  applications: SavedApplication[];
  isDemoMode: boolean;
  isBusy: boolean;
  onClose: () => void;
  onOpenApplication: (app: SavedApplication) => void;
  onStartFollowUp: (app: SavedApplication) => void;
  onDeleteApplication: (id: string) => void;
  onSimulateThirtyDays: () => void;
}

export function ApplicationsDrawer({
  open,
  applications,
  isDemoMode,
  isBusy,
  onClose,
  onOpenApplication,
  onStartFollowUp,
  onDeleteApplication,
  onSimulateThirtyDays,
}: ApplicationsDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasDemoApp = applications.some((a) => a.isDemo);
  const showSimulateButton =
    (isDemoMode || hasDemoApp) && applications.length > 0;
  const allAlreadyPast30 =
    applications.length > 0 &&
    applications.every(
      (a) => daysSinceSubmitted(a) >= FOLLOW_UP_THRESHOLD_DAYS
    );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#1d2a4d]/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="My applications"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l-2 border-[#1d2a4d]/20 bg-[#f6f1e7] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1d2a4d]/15 bg-[#fffdf8] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-heading text-xl font-bold text-[#1d2a4d]">
              My applications · मेरी अर्ज़ियाँ
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#1d2a4d]/70">
              Saved on this device when you download or share a letter
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close My applications"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#1d2a4d]/20 bg-white text-[#1d2a4d] hover:bg-[#f6f1e7]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Demo Mode 30-day Simulator Bar */}
        {showSimulateButton && (
          <div className="border-b border-amber-300 bg-amber-50 px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 text-xs font-semibold text-amber-950">
                {allAlreadyPast30
                  ? 'Demo time advanced: 31 days elapsed — follow-up options unlocked below.'
                  : 'Demo mode: test the 30-day no-reply escalation flow.'}
              </div>
              <button
                type="button"
                data-testid="simulate-30-days-btn"
                onClick={onSimulateThirtyDays}
                disabled={allAlreadyPast30}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1d2a4d] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#141e38] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simulate 30 days</span>
              </button>
            </div>
          </div>
        )}

        {/* Applications List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {applications.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#1d2a4d]/20 bg-[#fffdf8] p-6 text-center">
              <FolderOpen
                className="mx-auto h-9 w-9 text-[#1d2a4d]/40"
                aria-hidden="true"
              />
              <p className="font-heading mt-3 text-base font-bold text-[#1d2a4d]">
                No saved applications yet
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#1d2a4d]/75">
                When you tap <strong>Download PDF</strong> or{' '}
                <strong>Share on WhatsApp</strong> on any letter, Arzi saves it
                here on your device and tracks the 30-day reply window.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {applications.map((app) => {
                const elapsedDays = daysSinceSubmitted(app);
                const needsFollowUp = elapsedDays >= FOLLOW_UP_THRESHOLD_DAYS;
                const isRti = app.doc_type === 'rti_application';
                const nextOfficer = getNextHigherOfficer(
                  app.authority,
                  app.doc_type,
                  app.fields
                );

                return (
                  <li
                    key={app.id}
                    data-testid="saved-application-card"
                    className="rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#1d2a4d]/10 px-2 py-0.5 text-xs font-bold text-[#1d2a4d]">
                            <FileText className="h-3 w-3" aria-hidden="true" />
                            {DOC_TYPE_LABELS[app.doc_type]}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                              app.status === 'Follow-up drafted'
                                ? 'bg-indigo-100 text-[#1d2a4d]'
                                : 'bg-emerald-100 text-[#166534]'
                            }`}
                          >
                            <CheckCircle2
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            {app.status}
                          </span>
                        </div>
                        <h3 className="mt-2 break-words text-sm font-bold text-[#1d2a4d]">
                          To: {app.authority}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#1d2a4d]/70">
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {app.dateLabel} ·{' '}
                            {elapsedDays === 0
                              ? 'Submitted today'
                              : `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteApplication(app.id)}
                        aria-label={`Remove ${DOC_TYPE_LABELS[app.doc_type]} to ${app.authority}`}
                        className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#1d2a4d]/55 hover:bg-red-50 hover:text-[#b3261e]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* 30-day Follow-up Offer */}
                    {needsFollowUp && (
                      <div className="mt-3.5 rounded-xl border border-[#b3261e]/30 bg-red-50/75 p-3">
                        <p className="text-xs font-bold text-[#b3261e]">
                          {elapsedDays} days passed since submission
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#1d2a4d]/85">
                          {isRti
                            ? `Draft a First Appeal under Section 19(1) of the RTI Act to ${nextOfficer}.`
                            : `Draft a formal reminder and escalation letter to the next higher officer (${nextOfficer}).`}
                        </p>
                        <button
                          type="button"
                          data-testid="write-followup-btn"
                          disabled={isBusy}
                          onClick={() => onStartFollowUp(app)}
                          className="mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#b3261e] px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#961f18] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>No reply? Arzi will write the next letter</span>
                        </button>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#1d2a4d]/10 pt-3">
                      <button
                        type="button"
                        onClick={() => onOpenApplication(app)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#1d2a4d] hover:bg-[#f6f1e7]"
                      >
                        <span>Open in letter view</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
