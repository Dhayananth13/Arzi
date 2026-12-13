import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Printer,
  Share2,
  Copy,
  Check,
  Mic,
  Square,
  Pencil,
  Eye,
} from 'lucide-react';
import { LetterSelection, LetterSource } from '../types';

interface LetterCardProps {
  letter: string;
  summarySpoken: string;
  replyLanguage: string;
  letterSource?: LetterSource;
  isReady?: boolean;
  isVoiceEditing: boolean;
  isRefiningEdit?: boolean;
  isBusy: boolean;
  onChangeLetter: (next: string) => void;
  onReadAloud: () => void;
  onToggleVoiceEdit: (selection: LetterSelection | null) => void;
  onRecordSubmitted?: (channel: 'pdf' | 'whatsapp') => void;
}

function renderLetterWithPlaceholders(
  text: string,
  onClickPlaceholder: (start: number, end: number, token: string) => void
) {
  const parts: React.ReactNode[] = [];
  const regex = /(\[[^\]\n]+\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const start = match.index;
    const end = start + token.length;
    parts.push(
      <button
        key={`${start}-${token}`}
        type="button"
        onClick={() => onClickPlaceholder(start, end, token)}
        title="Tap to select this placeholder and fill it by voice"
        className="mx-0.5 inline break-words rounded bg-amber-100 px-1.5 py-0.5 text-left font-semibold text-[#b3261e] underline decoration-dashed decoration-[#b3261e]/60 underline-offset-2 hover:bg-amber-200 focus:outline-none focus:ring-2 focus:ring-[#b3261e]"
      >
        {token}
      </button>
    );
    lastIndex = end;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function LetterCard({
  letter,
  summarySpoken,
  letterSource,
  isReady = false,
  isVoiceEditing,
  isRefiningEdit = false,
  isBusy,
  onChangeLetter,
  onReadAloud,
  onToggleVoiceEdit,
  onRecordSubmitted,
}: LetterCardProps) {
  const [editMode, setEditMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selection, setSelection] = useState<LetterSelection | null>(null);
  const [selectionHint, setSelectionHint] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const prevReadyRef = useRef(false);

  const hasLetter = letter.trim().length > 0;

  const makeSelectionFromRange = useCallback(
    (start: number, end: number): LetterSelection | null => {
      if (start < 0 || end <= start || end > letter.length) return null;
      const selectedText = letter.slice(start, end);
      if (!selectedText.trim()) return null;
      return {
        start,
        end,
        selectedText,
        beforeText: letter.slice(Math.max(0, start - 600), start),
        afterText: letter.slice(end, Math.min(letter.length, end + 600)),
      };
    },
    [letter]
  );

  const syncPaperSelection = useCallback(() => {
    if (!hasLetter || editMode) return;
    const sel = window.getSelection();
    const container = paperRef.current;
    if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !container) return;

    const rawSelected = sel.toString();
    if (!rawSelected.trim()) return;

    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;

    const preRange = document.createRange();
    preRange.selectNodeContents(container);
    preRange.setEnd(range.startContainer, range.startOffset);
    const startOffset = preRange.toString().length;
    const endOffset = startOffset + rawSelected.length;

    const exactSlice = letter.slice(startOffset, endOffset);
    if (exactSlice === rawSelected) {
      setSelection(makeSelectionFromRange(startOffset, endOffset));
      setSelectionHint(null);
      return;
    }

    const fallbackIdx = letter.indexOf(rawSelected.trim());
    if (fallbackIdx !== -1) {
      const trimmed = rawSelected.trim();
      setSelection(makeSelectionFromRange(fallbackIdx, fallbackIdx + trimmed.length));
      setSelectionHint(null);
    }
  }, [editMode, hasLetter, letter, makeSelectionFromRange]);

  useEffect(() => {
    document.addEventListener('selectionchange', syncPaperSelection);
    return () => {
      document.removeEventListener('selectionchange', syncPaperSelection);
    };
  }, [syncPaperSelection]);

  useEffect(() => {
    if (!hasLetter) {
      setSelection(null);
      setSelectionHint(null);
      setEditMode(false);
      prevReadyRef.current = false;
    }
  }, [hasLetter]);

  // Automatically make the letter editable once it becomes READY TO SIGN
  useEffect(() => {
    if (isReady && hasLetter && !prevReadyRef.current) {
      setEditMode(true);
    }
    prevReadyRef.current = Boolean(isReady && hasLetter);
  }, [isReady, hasLetter]);

  const handleTextareaSelect = () => {
    const el = textareaRef.current;
    if (!el) return;
    const nextSel = makeSelectionFromRange(el.selectionStart, el.selectionEnd);
    setSelection(nextSel);
    if (nextSel) setSelectionHint(null);
  };

  const handlePlaceholderClick = (start: number, end: number) => {
    const nextSel = makeSelectionFromRange(start, end);
    setSelection(nextSel);
    setSelectionHint(null);
  };

  const handleVoiceEditClick = () => {
    if (!hasLetter) return;
    if (isVoiceEditing) {
      onToggleVoiceEdit(selection);
      return;
    }
    // Check live window selection one more time in case user selected just before clicking
    if (!selection) {
      syncPaperSelection();
      const sel = window.getSelection();
      const raw = sel?.toString().trim();
      if (raw && letter.includes(raw)) {
        const idx = letter.indexOf(raw);
        const liveSel = makeSelectionFromRange(idx, idx + raw.length);
        if (liveSel) {
          setSelection(liveSel);
          setSelectionHint(null);
          onToggleVoiceEdit(liveSel);
          return;
        }
      }
      setSelectionHint(
        'First highlight any words in the letter (or tap any [bracketed] item) that you want to fix.'
      );
      return;
    }
    setSelectionHint(null);
    onToggleVoiceEdit(selection);
  };

  const handleCopy = async () => {
    if (!hasLetter) return;
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = letter;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePrintPdf = () => {
    if (!hasLetter) return;
    onRecordSubmitted?.('pdf');
    window.print();
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(letter)}`;

  return (
    <section
      aria-label="Formal application letter"
      className={`print-only-container min-w-0 rounded-2xl border-2 bg-[#fffdf8] p-4 shadow-md sm:p-6 ${
        hasLetter
          ? 'border-[#1d2a4d]/20'
          : 'border-dashed border-[#1d2a4d]/20'
      }`}
    >
      {/* Top Toolbar */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#1d2a4d]/10 pb-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-lg font-bold text-[#1d2a4d]">
              Formal Application · औपचारिक अर्ज़ी
            </h3>
            {hasLetter && letterSource === 'template' && (
              <span
                data-testid="offline-template-badge"
                className="inline-flex items-center rounded-md border border-[#1d2a4d]/20 bg-[#f6f1e7] px-2 py-0.5 text-[11px] font-semibold text-[#1d2a4d]/80"
              >
                Built from offline template
              </span>
            )}
          </div>
          <p className="text-xs font-medium text-[#1d2a4d]/70">
            {editMode
              ? 'Editable — type or dictate directly with Wispr Flow, or highlight words to fix by voice'
              : 'Select any words or tap a [highlighted] item to fix it by voice'}
          </p>
        </div>

        <button
          type="button"
          disabled={!hasLetter}
          onClick={() => {
            setEditMode((prev) => !prev);
            setSelection(null);
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1d2a4d]/25 bg-[#f6f1e7] px-3.5 py-2 text-sm font-semibold text-[#1d2a4d] hover:bg-[#ede5d5] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          {editMode ? (
            <>
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Paper view</span>
            </>
          ) : (
            <>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>Edit text</span>
            </>
          )}
        </button>
      </div>

      {/* Voice-Edit Control Strip */}
      <div className="no-print mb-4 rounded-xl border border-[#1d2a4d]/15 bg-[#f6f1e7] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 break-words text-sm text-[#1d2a4d]">
            {selection ? (
              <span>
                Selected:{' '}
                <strong className="rounded bg-amber-100 px-1.5 py-0.5 text-[#b3261e]">
                  {selection.selectedText.length > 55
                    ? `${selection.selectedText.slice(0, 55)}…`
                    : selection.selectedText}
                </strong>
              </span>
            ) : (
              <span className="text-[#1d2a4d]/75">
                Highlight text or tap a{' '}
                <span className="font-semibold text-[#b3261e]">[placeholder]</span>{' '}
                below to change it by voice.
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="voice-edit-button"
            onClick={handleVoiceEditClick}
            disabled={!hasLetter || isBusy}
            className={`inline-flex min-h-[48px] max-w-full items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              isVoiceEditing
                ? 'bg-[#1d2a4d] ring-2 ring-[#b3261e]'
                : 'bg-[#b3261e] hover:bg-[#961f18]'
            }`}
          >
            {isVoiceEditing ? (
              <>
                <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                <span>Tap to apply spoken fix</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Fix selected text by voice</span>
              </>
            )}
          </button>
        </div>

        {isRefiningEdit && (
          <p aria-live="polite" className="mt-2 text-xs font-semibold text-[#1d2a4d]/75">
            Applied your spoken fix — polishing formal phrasing…
          </p>
        )}

        {selectionHint && (
          <p className="mt-2 text-xs font-semibold text-[#b3261e]">
            {selectionHint}
          </p>
        )}
      </div>

      {/* Letter Paper Body */}
      {!hasLetter ? (
        <div className="no-print rounded-xl border border-dashed border-[#1d2a4d]/20 bg-white/70 p-6 text-center">
          <p className="font-heading text-base font-bold text-[#1d2a4d]">
            Your formal letter will appear here
          </p>
          <p className="mt-1.5 text-sm text-[#1d2a4d]/70">
            Speak your problem on the left (or tap{' '}
            <strong className="text-[#b3261e]">▶ Demo</strong>). Arzi will format
            the official petition, read it back, and let you fix any part by voice.
          </p>
        </div>
      ) : editMode ? (
        <textarea
          ref={textareaRef}
          data-testid="letter-editor"
          value={letter}
          onChange={(e) => onChangeLetter(e.target.value)}
          onSelect={handleTextareaSelect}
          onKeyUp={handleTextareaSelect}
          onMouseUp={handleTextareaSelect}
          rows={18}
          aria-label="Editable application letter"
          className="no-print font-letter w-full rounded-xl border border-[#1d2a4d]/25 bg-white p-4 text-base leading-relaxed text-[#1d2a4d] focus:border-[#1d2a4d] focus:outline-none sm:p-5"
        />
      ) : (
        <div
          ref={paperRef}
          data-testid="letter-paper"
          onMouseUp={syncPaperSelection}
          onTouchEnd={syncPaperSelection}
          className="print-letter-body font-letter break-words whitespace-pre-wrap rounded-xl border border-[#1d2a4d]/15 bg-white p-4 text-base leading-relaxed text-[#1d2a4d] shadow-inner sm:p-7"
        >
          {renderLetterWithPlaceholders(letter, handlePlaceholderClick)}
        </div>
      )}

      {/* Print-only mirror when in edit mode so PDF always prints cleanly */}
      {hasLetter && editMode && (
        <div className="hidden print:block print-letter-body font-letter whitespace-pre-wrap">
          {letter}
        </div>
      )}

      {/* Action Buttons */}
      <div className="no-print mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#1d2a4d]/10 pt-4">
        <button
          type="button"
          data-testid="read-letter-btn"
          onClick={onReadAloud}
          disabled={!hasLetter && !summarySpoken}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#1d2a4d] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#141e38] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          <span>Read it to me</span>
        </button>

        <button
          type="button"
          data-testid="pdf-letter-btn"
          onClick={handlePrintPdf}
          disabled={!hasLetter}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Download PDF</span>
        </button>

        {hasLetter ? (
          <a
            data-testid="whatsapp-letter-btn"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onRecordSubmitted?.('whatsapp')}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-emerald-700 bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </a>
        ) : (
          <button
            type="button"
            data-testid="whatsapp-letter-btn"
            disabled
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-emerald-700/40 bg-emerald-700/40 px-4 py-2.5 text-sm font-bold text-white cursor-not-allowed opacity-55 whitespace-nowrap shrink-0"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </button>
        )}

        <button
          type="button"
          data-testid="copy-letter-btn"
          onClick={handleCopy}
          disabled={!hasLetter}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#1d2a4d]/25 bg-white px-4 py-2.5 text-sm font-semibold text-[#1d2a4d] transition-colors hover:border-[#1d2a4d] hover:bg-[#f6f1e7] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copy text</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
