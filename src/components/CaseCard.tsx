import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CaseState, DOC_TYPE_LABELS } from '../types';
import { getValidationBreakdown } from '../utils/caseEngine';

interface CaseCardProps {
  caseState: CaseState | null;
  dictionaryContext: string[];
}

export function CaseCard({ caseState, dictionaryContext }: CaseCardProps) {
  const [showUnderHood, setShowUnderHood] = useState(false);

  const docLabel = caseState
    ? DOC_TYPE_LABELS[caseState.doc_type] || 'Civic Application'
    : 'New Petition';
  const isReady = Boolean(caseState?.ready);
  const validation = getValidationBreakdown(caseState);

  const letterSourceLabel = !caseState?.letter?.trim()
    ? 'Not generated yet'
    : caseState.letterSource === 'template'
      ? 'Offline template'
      : 'AI-generated';

  return (
    <div className="no-print">
      <section
        aria-label="Case summary"
        className="relative overflow-hidden rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#1d2a4d]/65">
              Case File · अर्ज़ी विवरण
            </div>
            <h2 className="font-heading mt-1 text-xl font-bold text-[#1d2a4d] sm:text-2xl">
              {docLabel}
            </h2>
            <p className="mt-1 break-words text-base font-semibold text-[#1d2a4d]/85">
              To:{' '}
              <span className="underline decoration-[#1d2a4d]/30 underline-offset-4">
                {caseState?.authority || 'Waiting for problem details…'}
              </span>
            </p>
          </div>

          {/* Rotated Rubber Stamp */}
          <div
            aria-label={isReady ? 'Status: Ready to sign' : 'Status: Draft'}
            className={`shrink-0 select-none rounded-lg border-[3px] px-3.5 py-1.5 font-heading text-sm font-bold uppercase tracking-widest transition-all duration-300 ${
              isReady
                ? '-rotate-3 border-[#166534] bg-emerald-50 text-[#166534] ring-2 ring-[#166534]/20'
                : '-rotate-6 border-[#b3261e] bg-red-50/70 text-[#b3261e]'
            }`}
          >
            {isReady ? 'READY TO SIGN' : 'DRAFT'}
          </div>
        </div>

        {/* Collected Fields */}
        {caseState && caseState.fields.length > 0 ? (
          <dl className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[#1d2a4d]/10 pt-4 sm:grid-cols-2">
            {caseState.fields.map((field, idx) => (
              <div
                key={`${field.label}-${idx}`}
                className="min-w-0 rounded-xl bg-[#f6f1e7]/80 px-3.5 py-2.5"
              >
                <dt className="text-xs font-bold uppercase tracking-wide text-[#1d2a4d]/65">
                  {field.label}
                </dt>
                <dd className="mt-0.5 break-words text-sm font-semibold text-[#1d2a4d]">
                  {field.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-4 border-t border-[#1d2a4d]/10 pt-4 text-sm text-[#1d2a4d]/65">
            Details you speak (your name, village/ward, district, ID, and problem) will appear here automatically.
          </p>
        )}

        {/* Missing Items */}
        {caseState && caseState.missing.length > 0 && (
          <div className="mt-4 border-t border-[#1d2a4d]/10 pt-3.5">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#b3261e]">
              Still needed · अभी चाहिए
            </div>
            <div className="flex flex-wrap gap-2">
              {caseState.missing.map((item, idx) => (
                <span
                  key={`${item}-${idx}`}
                  className="inline-flex items-center rounded-lg border-2 border-dashed border-[#b3261e]/60 bg-red-50/50 px-3 py-1 text-sm font-semibold text-[#b3261e]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Vocabulary & Spelling Context Strip */}
        <div className="mt-4 border-t border-[#1d2a4d]/10 pt-3">
          <div className="flex flex-wrap items-baseline gap-1.5 text-xs text-[#1d2a4d]/75">
            <span className="font-bold uppercase tracking-wider text-[#1d2a4d]">
              Names Arzi will spell right:
            </span>
            <span className="leading-relaxed">
              {dictionaryContext.join(' · ')}
            </span>
          </div>
        </div>
      </section>

      {/* Subtle, collapsed-by-default Under the hood section */}
      <div className="mt-2 px-1">
        <button
          type="button"
          data-testid="under-the-hood-toggle"
          aria-expanded={showUnderHood}
          onClick={() => setShowUnderHood((prev) => !prev)}
          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#1d2a4d]/65 transition-colors hover:text-[#1d2a4d]"
        >
          {showUnderHood ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Under the hood</span>
        </button>

        {showUnderHood && (
          <div
            data-testid="under-the-hood-panel"
            className="mt-1.5 rounded-xl border border-[#1d2a4d]/12 bg-[#fffdf8]/90 px-4 py-3 text-xs text-[#1d2a4d]/80"
          >
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <dt className="font-bold uppercase tracking-wide text-[#1d2a4d]/60">
                  Detected petition type
                </dt>
                <dd className="mt-0.5 font-medium text-[#1d2a4d]">
                  {caseState ? `${docLabel} (${caseState.doc_type})` : 'Not detected yet'}
                </dd>
              </div>

              <div>
                <dt className="font-bold uppercase tracking-wide text-[#1d2a4d]/60">
                  Letter source
                </dt>
                <dd className="mt-0.5 font-medium text-[#1d2a4d]">
                  {letterSourceLabel}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="font-bold uppercase tracking-wide text-[#1d2a4d]/60">
                  Chosen office &amp; why
                </dt>
                <dd className="mt-0.5 text-[#1d2a4d]">
                  <span className="font-semibold">
                    {caseState?.authority || 'Not routed yet'}
                  </span>
                  {caseState ? ` — ${validation.officeReason}` : ` — ${validation.officeReason}`}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="font-bold uppercase tracking-wide text-[#1d2a4d]/60">
                  Required fields ({validation.requiredFilled.length}/{validation.requiredTotal} filled)
                </dt>
                <dd className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-[#1d2a4d]">
                  <span>
                    <strong className="text-[#166534]">Filled:</strong>{' '}
                    {validation.requiredFilled.length > 0
                      ? validation.requiredFilled.join(', ')
                      : 'None yet'}
                  </span>
                  <span>
                    <strong className="text-[#b3261e]">Missing:</strong>{' '}
                    {validation.requiredMissing.length > 0
                      ? validation.requiredMissing.join(', ')
                      : 'None'}
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
