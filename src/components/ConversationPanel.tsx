import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Square, Send, Volume2, RotateCcw } from 'lucide-react';
import {
  ChatMessage,
  LANGUAGE_OPTIONS,
  LanguageCode,
} from '../types';

interface ConversationPanelProps {
  selectedLanguages: LanguageCode[];
  onToggleLanguage: (code: LanguageCode) => void;
  messages: ChatMessage[];
  isRecording: boolean;
  isBusy: boolean;
  isSpeaking: boolean;
  statusText: string;
  keyWarningText: string | null;
  onToggleMic: () => void;
  onSendText: (text: string) => void;
  onRetryMessage?: (msg: ChatMessage) => void;
  onStopSpeaking: () => void;
}

export function ConversationPanel({
  selectedLanguages,
  onToggleLanguage,
  messages,
  isRecording,
  isBusy,
  isSpeaking,
  statusText,
  keyWarningText,
  onToggleMic,
  onSendText,
  onRetryMessage,
  onStopSpeaking,
}: ConversationPanelProps) {
  const [typedInput, setTypedInput] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const selectedLanguageSet = useMemo(
    () => new Set(selectedLanguages),
    [selectedLanguages]
  );

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isBusy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = typedInput.trim();
    if (!trimmed || isBusy) return;
    setTypedInput('');
    onSendText(trimmed);
  };

  return (
    <section
      aria-label="Voice conversation"
      className="no-print flex flex-col rounded-2xl border-2 border-[#1d2a4d]/15 bg-[#fffdf8] shadow-sm"
    >
      {/* Language Chips */}
      <div className="border-b border-[#1d2a4d]/10 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-[#1d2a4d]/75">
            Speak in / भाषा चुनें
          </h2>
          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1d2a4d]/10 px-3 py-1 text-xs font-semibold text-[#1d2a4d] hover:bg-[#1d2a4d]/20"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop voice</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const active = selectedLanguageSet.has(lang.code);
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onToggleLanguage(lang.code)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#1d2a4d] bg-[#1d2a4d] text-white'
                    : 'border-[#1d2a4d]/20 bg-[#f6f1e7] text-[#1d2a4d] hover:border-[#1d2a4d]/50'
                }`}
              >
                <span>{lang.nativeName}</span>
                {lang.nativeName !== lang.name && (
                  <span className={`ml-1.5 text-xs ${active ? 'text-white/80' : 'text-[#1d2a4d]/65'}`}>
                    {lang.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat Thread */}
      <div className="flex min-h-[160px] max-h-[260px] flex-1 flex-col gap-3.5 overflow-y-auto p-4 sm:min-h-[240px] sm:max-h-[420px] sm:p-5">
        {messages.length === 0 ? (
          <div className="my-auto rounded-2xl border-2 border-dashed border-[#1d2a4d]/15 bg-[#f6f1e7]/60 p-5 text-center sm:p-6">
            <p className="text-lg font-bold text-[#1d2a4d]">
              अपनी समस्या बोलकर बताएं
            </p>
            <p className="mt-1.5 text-base text-[#1d2a4d]/80">
              Tap the big red button below and explain your problem in your own words. No typing needed.
            </p>
            <p className="mt-3 text-sm text-[#1d2a4d]/65">
              Or tap <strong className="text-[#b3261e]">▶ Demo</strong> above to watch a sample pension petition.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isEditNote) {
              return (
                <div
                  key={msg.id}
                  className={`max-w-full self-center break-words rounded-xl border border-[#1d2a4d]/20 bg-[#f6f1e7] px-4 py-2 text-center text-sm font-medium text-[#1d2a4d] transition-opacity ${
                    msg.isOptimistic ? 'opacity-75' : ''
                  }`}
                >
                  {msg.text}
                  {msg.isOptimistic && (
                    <span className="ml-2 text-xs text-[#1d2a4d]/60">
                      (refining…)
                    </span>
                  )}
                </div>
              );
            }

            const isUser = msg.role === 'user';
            const isFailed = msg.status === 'error';
            const isPending = Boolean(msg.isOptimistic || msg.status === 'sending');
            return (
              <div
                key={msg.id}
                className={`max-w-[90%] break-words rounded-2xl px-4 py-3 text-base leading-relaxed shadow-xs transition-opacity ${
                  isUser
                    ? isFailed
                      ? 'self-end rounded-br-sm border-2 border-[#b3261e] bg-[#1d2a4d]/90 text-white'
                      : 'self-end rounded-br-sm bg-[#1d2a4d] text-white'
                    : 'self-start rounded-bl-sm border border-[#1d2a4d]/20 bg-[#f6f1e7] text-[#1d2a4d]'
                } ${isPending ? 'opacity-80' : ''}`}
              >
                <div className="mb-1 flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider opacity-70">
                  <span>{isUser ? 'Citizen / आप' : 'Arzi / अर्ज़ी'}</span>
                  {isPending && !isFailed && (
                    <span className="font-medium normal-case tracking-normal">
                      {isUser ? 'Sending…' : 'Drafting…'}
                    </span>
                  )}
                </div>

                {msg.demoSegments ? (
                  <p className="text-base leading-relaxed">
                    {msg.demoSegments.map((seg, idx) =>
                      seg.isFiller ? (
                        <span
                          key={idx}
                          className={`filler-strike mx-0.5 rounded bg-red-100 px-1 text-sm font-semibold ${
                            msg.fadeFillers ? 'filler-faded' : ''
                          }`}
                        >
                          {seg.text}
                        </span>
                      ) : (
                        <span key={idx}>{seg.text}</span>
                      )
                    )}
                  </p>
                ) : (
                  <p className="whitespace-pre-wrap text-base leading-relaxed">
                    {msg.text}
                  </p>
                )}

                {isFailed && onRetryMessage && (
                  <div className="mt-2 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => onRetryMessage(msg)}
                      disabled={isBusy}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs font-bold text-[#b3261e] hover:bg-red-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Big Red Mic Button & Status */}
      <div className="border-t border-[#1d2a4d]/10 bg-[#f6f1e7]/55 px-4 py-5">
        <div className="flex flex-col items-center gap-3">
          <div className="relative flex items-center justify-center">
            {isRecording && (
              <span
                aria-hidden="true"
                className="absolute h-28 w-28 animate-ping rounded-full bg-[#b3261e]/25"
              />
            )}
            <button
              type="button"
              onClick={onToggleMic}
              disabled={isBusy}
              aria-label={isRecording ? 'Stop recording' : 'Start speaking'}
              className={`relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-white text-white shadow-lg transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${
                isRecording
                  ? 'bg-[#1d2a4d] ring-4 ring-[#b3261e]'
                  : 'bg-[#b3261e] hover:bg-[#961f18]'
              }`}
            >
              {isRecording ? (
                <Square className="h-9 w-9 fill-current" aria-hidden="true" />
              ) : (
                <Mic className="h-11 w-11" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="text-center">
            <p className="text-base font-bold text-[#1d2a4d]">
              {isRecording
                ? 'सुन रहे हैं… रोकने के लिए दबाएं · Tap to stop'
                : 'बोलने के लिए दबाएं · Tap to speak'}
            </p>
            <p
              aria-live="polite"
              className="mt-1 min-h-[20px] text-sm font-medium text-[#1d2a4d]/75"
            >
              {statusText}
            </p>
          </div>

          {keyWarningText && (
            <div
              role="alert"
              className="w-full rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-center text-sm font-semibold text-amber-950"
            >
              {keyWarningText}
            </div>
          )}

          {/* Small Type Instead Box */}
          <form onSubmit={handleSubmit} className="mt-1 flex w-full items-center gap-2">
            <label htmlFor="type-instead-input" className="sr-only">
              Type instead
            </label>
            <input
              id="type-instead-input"
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              disabled={isBusy || isRecording}
              placeholder="Type instead / यहाँ लिखें..."
              className="min-h-[44px] flex-1 rounded-xl border border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-sm text-[#1d2a4d] placeholder:text-[#1d2a4d]/45 focus:border-[#1d2a4d] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!typedInput.trim() || isBusy || isRecording}
              aria-label="Send message"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#1d2a4d] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#141e38] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
