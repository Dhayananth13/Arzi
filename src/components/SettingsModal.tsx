import { useEffect, useState } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import {
  AppSettings,
  LetterLanguageSetting,
  SpeechEnginePreference,
} from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  onSave,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showWisprKey, setShowWisprKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(settings);
    }
  }, [open, settings]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1d2a4d]/45 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-[#1d2a4d]/20 bg-[#fffdf8] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between border-b border-[#1d2a4d]/10 pb-3">
          <h2 id="settings-title" className="font-heading text-xl font-bold text-[#1d2a4d]">
            Settings · सेटिंग्स
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#1d2a4d] hover:bg-[#f6f1e7]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Speech Engine */}
          <div>
            <label
              htmlFor="speech-engine-select"
              className="block text-sm font-bold text-[#1d2a4d]"
            >
              Speech engine
            </label>
            <select
              id="speech-engine-select"
              value={draft.speechEngine}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  speechEngine: e.target.value as SpeechEnginePreference,
                })
              }
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-sm font-medium text-[#1d2a4d]"
            >
              <option value="auto">Auto (Wispr Flow → Gemini → Browser)</option>
              <option value="wispr">Wispr Flow</option>
              <option value="gemini">Gemini Audio Transcription</option>
              <option value="browser">Browser SpeechRecognition</option>
            </select>
          </div>

          {/* Letter Language */}
          <div>
            <label
              htmlFor="letter-lang-select"
              className="block text-sm font-bold text-[#1d2a4d]"
            >
              Letter language
            </label>
            <select
              id="letter-lang-select"
              value={draft.letterLanguage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  letterLanguage: e.target.value as LetterLanguageSetting,
                })
              }
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-sm font-medium text-[#1d2a4d]"
            >
              <option value="en">English (recommended for official offices)</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="speaker">Speaker&apos;s language</option>
            </select>
          </div>

          {/* Speak Replies Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-[#1d2a4d]/15 bg-[#f6f1e7] px-4 py-3">
            <div>
              <div className="text-sm font-bold text-[#1d2a4d]">
                Speak replies aloud
              </div>
              <div className="text-xs text-[#1d2a4d]/70">
                Reads Arzi&apos;s questions aloud using voice synthesis
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.speakReplies}
              onClick={() =>
                setDraft({ ...draft, speakReplies: !draft.speakReplies })
              }
              className={`min-h-[40px] min-w-[68px] rounded-full px-3 text-xs font-bold transition-colors ${
                draft.speakReplies
                  ? 'bg-[#166534] text-white'
                  : 'bg-[#1d2a4d]/20 text-[#1d2a4d]'
              }`}
            >
              {draft.speakReplies ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Gemini Model */}
          <div>
            <label
              htmlFor="gemini-model-input"
              className="block text-sm font-bold text-[#1d2a4d]"
            >
              Gemini model name
            </label>
            <input
              id="gemini-model-input"
              type="text"
              value={draft.geminiModel}
              onChange={(e) =>
                setDraft({ ...draft, geminiModel: e.target.value })
              }
              placeholder="gemini-4-hydrogen"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#1d2a4d]/25 bg-white px-3.5 py-2 text-sm text-[#1d2a4d]"
            />
          </div>

          {/* Optional Local Testing Keys */}
          <div className="rounded-xl border border-[#1d2a4d]/15 bg-[#f6f1e7]/70 p-3.5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-[#1d2a4d]/75">
              Optional keys for local testing (server .env takes priority)
            </div>

            <div>
              <label
                htmlFor="wispr-key-input"
                className="block text-xs font-bold text-[#1d2a4d]"
              >
                Wispr Flow API key (optional)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="wispr-key-input"
                  type={showWisprKey ? 'text' : 'password'}
                  value={draft.wisprKey}
                  onChange={(e) =>
                    setDraft({ ...draft, wisprKey: e.target.value })
                  }
                  placeholder="Optional for local testing"
                  className="min-h-[44px] flex-1 rounded-xl border border-[#1d2a4d]/25 bg-white px-3 py-2 text-sm text-[#1d2a4d]"
                />
                <button
                  type="button"
                  onClick={() => setShowWisprKey((v) => !v)}
                  aria-label="Toggle Wispr key visibility"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#1d2a4d]/20 bg-white text-[#1d2a4d]"
                >
                  {showWisprKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="gemini-key-input"
                className="block text-xs font-bold text-[#1d2a4d]"
              >
                Gemini API key (optional)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  id="gemini-key-input"
                  type={showGeminiKey ? 'text' : 'password'}
                  value={draft.geminiKey}
                  onChange={(e) =>
                    setDraft({ ...draft, geminiKey: e.target.value })
                  }
                  placeholder="Optional for local testing"
                  className="min-h-[44px] flex-1 rounded-xl border border-[#1d2a4d]/25 bg-white px-3 py-2 text-sm text-[#1d2a4d]"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((v) => !v)}
                  aria-label="Toggle Gemini key visibility"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#1d2a4d]/20 bg-white text-[#1d2a4d]"
                >
                  {showGeminiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-[#1d2a4d]/25 bg-white px-5 py-2.5 text-sm font-semibold text-[#1d2a4d] hover:bg-[#f6f1e7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-[#1d2a4d] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#141e38]"
            >
              Save settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
