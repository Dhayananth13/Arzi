import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { ConversationPanel } from './components/ConversationPanel';
import { CaseCard } from './components/CaseCard';
import { LetterCard } from './components/LetterCard';
import { SettingsModal } from './components/SettingsModal';
import { HeroShowcase, StorySections } from './components/ShowcaseSections';
import {
  AppSettings,
  CaseState,
  ChatMessage,
  HealthStatus,
  LANGUAGE_OPTIONS_BY_CODE,
  LanguageCode,
  LetterSelection,
} from './types';
import { ActiveRecording, startMicRecording } from './utils/audio';
import {
  buildDictionaryContext,
  extractUserName,
  isBrowserSpeechRecognitionSupported,
  runBrowserSpeechRecognition,
  speakText,
  stopSpeaking,
} from './utils/speech';
import {
  DEMO_ARZI_FINAL_REPLY,
  DEMO_ARZI_QUESTION,
  DEMO_CASE_PARTIAL,
  DEMO_CASE_READY,
  DEMO_CLEAN_TURN_1,
  DEMO_RAW_SEGMENTS,
  DEMO_USER_ANSWER,
} from './data/demoScript';

const SETTINGS_STORAGE_KEY = 'arzi_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  speechEngine: 'auto',
  wisprKey: '',
  geminiKey: '',
  geminiModel: 'gemini-4-hydrogen',
  letterLanguage: 'en',
  speakReplies: true,
};

function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
    if (!merged.geminiModel || merged.geminiModel.trim() === 'gemini-3.5-flash') {
      merged.geminiModel = DEFAULT_SETTINGS.geminiModel;
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(next: AppSettings) {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function isUsableKey(val: string | undefined): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && !trimmed.startsWith('your-');
}

function createId(prefix = 'msg'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function parseWisprTranscript(data: Record<string, unknown>): string {
  const candidates = [
    data.text,
    data.transcript,
    data.output,
    (data.result as Record<string, unknown> | undefined)?.text,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return '';
}

const HEALTH_CACHE_TTL_MS = 30_000;
let cachedHealth: { data: HealthStatus; fetchedAt: number } | null = null;
let healthInFlight: Promise<HealthStatus> | null = null;

function fetchHealthCached(): Promise<HealthStatus> {
  if (cachedHealth && Date.now() - cachedHealth.fetchedAt < HEALTH_CACHE_TTL_MS) {
    return Promise.resolve(cachedHealth.data);
  }
  if (!healthInFlight) {
    healthInFlight = fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthStatus) => {
        const normalized: HealthStatus = {
          wispr: Boolean(data?.wispr),
          gemini: Boolean(data?.gemini),
        };
        cachedHealth = { data: normalized, fetchedAt: Date.now() };
        return normalized;
      })
      .catch(() => ({ wispr: false, gemini: false }))
      .finally(() => {
        healthInFlight = null;
      });
  }
  return healthInFlight;
}

export default function App() {
  const [health, setHealth] = useState<HealthStatus>(
    () => cachedHealth?.data || { wispr: false, gemini: false }
  );
  const [healthLoaded, setHealthLoaded] = useState(() => Boolean(cachedHealth));
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [selectedLanguages, setSelectedLanguages] = useState<LanguageCode[]>([
    'hi',
    'en',
  ]);
  const [conversationId, setConversationId] = useState<string>(() =>
    createId('conv')
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [caseState, setCaseState] = useState<CaseState | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceEditing, setIsVoiceEditing] = useState(false);
  const [isRefiningEdit, setIsRefiningEdit] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [statusText, setStatusText] = useState('Ready to listen');
  const [keyWarningText, setKeyWarningText] = useState<string | null>(null);

  const recordingRef = useRef<ActiveRecording | null>(null);
  const browserRecRef = useRef<{
    stop: () => void;
    resultPromise: Promise<string>;
  } | null>(null);
  const pendingSelectionRef = useRef<LetterSelection | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  const scrollToWorkspace = () => {
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    let active = true;
    fetchHealthCached().then((data) => {
      if (!active) return;
      setHealth(data);
      setHealthLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearDemoTimers();
      recordingRef.current?.cancel();
      stopSpeaking();
    };
  }, [clearDemoTimers]);

  const hasWispr = health.wispr || isUsableKey(settings.wisprKey);
  const hasGemini = health.gemini || isUsableKey(settings.geminiKey);

  const activeEngineLabel = useMemo(() => {
    if (settings.speechEngine === 'wispr') {
      return hasWispr ? 'Wispr Flow' : 'Wispr (key not set)';
    }
    if (settings.speechEngine === 'gemini') {
      return hasGemini ? 'Gemini' : 'Gemini (key not set)';
    }
    if (settings.speechEngine === 'browser') {
      return 'Browser';
    }
    if (hasWispr) return 'Wispr Flow';
    if (hasGemini) return 'Gemini';
    return 'Browser';
  }, [settings.speechEngine, hasWispr, hasGemini]);

  const dictionaryContext = useMemo(
    () =>
      buildDictionaryContext(
        caseState?.fields || [],
        caseState?.authority || ''
      ),
    [caseState]
  );

  const speakIfEnabled = useCallback(
    (text: string, lang: string) => {
      if (!settings.speakReplies || !text.trim()) return;
      setIsSpeaking(true);
      speakText(text, lang, () => setIsSpeaking(false));
    },
    [settings.speakReplies]
  );

  const buildAuthHeaders = useCallback(() => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (isUsableKey(settings.wisprKey)) {
      headers['x-wispr-key'] = settings.wisprKey.trim();
    }
    if (isUsableKey(settings.geminiKey)) {
      headers['x-gemini-key'] = settings.geminiKey.trim();
    }
    return headers;
  }, [settings.wisprKey, settings.geminiKey]);

  const buildWisprContext = useCallback(
    (
      history: ChatMessage[],
      textboxSelection?: LetterSelection | null
    ): Record<string, unknown> => {
      const { firstName, lastName } = extractUserName(caseState?.fields || []);
      const last8 = history
        .filter(
          (m) =>
            !m.isOptimistic &&
            m.status !== 'error' &&
            m.text.trim().length > 0
        )
        .slice(-8)
        .map((m) => ({
          role: m.role,
          content: m.text,
        }));

      const ctx: Record<string, unknown> = {
        app: { name: 'Arzi', type: 'other' },
        dictionary_context: dictionaryContext,
        conversation: {
          id: conversationId,
          participants: ['Citizen', 'Arzi'],
          messages: last8,
        },
      };

      if (firstName) ctx.user_first_name = firstName;
      if (lastName) ctx.user_last_name = lastName;
      if (caseState?.letter) ctx.content_text = caseState.letter;
      if (textboxSelection) {
        ctx.textbox_contents = {
          before_text: textboxSelection.beforeText.slice(-600),
          selected_text: textboxSelection.selectedText,
          after_text: textboxSelection.afterText.slice(0, 600),
        };
      }

      return ctx;
    },
    [caseState, conversationId, dictionaryContext]
  );

  const callWispr = useCallback(
    async (
      audioBase64: string,
      history: ChatMessage[],
      textboxSelection?: LetterSelection | null
    ): Promise<string> => {
      const res = await fetch('/api/wispr', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          audio: audioBase64,
          language: selectedLanguages,
          context: buildWisprContext(history, textboxSelection),
        }),
      });

      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error('Could not read speech service response.');
      }

      if (!res.ok) {
        const msg =
          data?.error === 'key not set'
            ? `key not set (${String(data.key || 'Wispr')})`
            : String(data?.error || 'Wispr transcription failed');
        throw new Error(msg);
      }

      const transcript = parseWisprTranscript(data);
      if (!transcript) {
        throw new Error('No speech recognized by Wispr Flow');
      }
      return transcript;
    },
    [buildAuthHeaders, buildWisprContext, selectedLanguages]
  );

  const callGeminiTranscribe = useCallback(
    async (audioBase64: string): Promise<string> => {
      const langNames = selectedLanguages.map(
        (code) => LANGUAGE_OPTIONS_BY_CODE.get(code)?.name || code
      );
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          mode: 'transcribe',
          audio: audioBase64,
          languages: langNames,
          model: settings.geminiModel,
        }),
      });

      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error('Could not read transcription response.');
      }

      if (!res.ok) {
        const msg =
          data?.error === 'key not set'
            ? `key not set (${String(data.key || 'Gemini')})`
            : String(data?.error || 'Gemini transcription failed');
        throw new Error(msg);
      }

      if (!data?.text || !String(data.text).trim()) {
        throw new Error('Could not hear speech clearly. Please try again.');
      }
      return String(data.text).trim();
    },
    [buildAuthHeaders, selectedLanguages, settings.geminiModel]
  );

  const transcribeRecordedAudio = useCallback(
    async (
      audioBase64: string,
      history: ChatMessage[],
      textboxSelection?: LetterSelection | null
    ): Promise<string> => {
      const pref = settings.speechEngine;

      if (pref === 'wispr') {
        return callWispr(audioBase64, history, textboxSelection);
      }
      if (pref === 'gemini') {
        return callGeminiTranscribe(audioBase64);
      }

      // Auto order: Wispr Flow -> Gemini audio transcription
      if (hasWispr) {
        try {
          setStatusText('Transcribing with Wispr Flow…');
          return await callWispr(audioBase64, history, textboxSelection);
        } catch (wisprErr) {
          if (hasGemini) {
            setStatusText('Falling back to Gemini transcription…');
            return await callGeminiTranscribe(audioBase64);
          }
          throw wisprErr;
        }
      }

      if (hasGemini) {
        setStatusText('Transcribing speech with Gemini…');
        return await callGeminiTranscribe(audioBase64);
      }

      return callWispr(audioBase64, history, textboxSelection);
    },
    [
      callGeminiTranscribe,
      callWispr,
      hasGemini,
      hasWispr,
      settings.speechEngine,
    ]
  );

  const runGeminiThink = useCallback(
    async (
      userMessage: ChatMessage,
      priorMessages: ChatMessage[],
      currentCaseState: CaseState | null,
      pendingAssistantId: string
    ) => {
      setStatusText('Drafting petition with Arzi…');
      const todayDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });

      const conversationPayload = [
        ...priorMessages.filter((m) => !m.isOptimistic && m.status !== 'error'),
        userMessage,
      ].map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          mode: 'think',
          model: settings.geminiModel,
          letterLanguage: settings.letterLanguage,
          selectedLanguages,
          todayDate,
          currentCase: currentCaseState,
          messages: conversationPayload,
        }),
      });

      let data: Record<string, unknown>;
      try {
        data = await res.json();
      } catch {
        throw new Error('Arzi received an unreadable reply from the model. Please try again.');
      }

      if (!res.ok) {
        const msg =
          data?.error === 'key not set'
            ? `key not set (${String(data.key || 'Gemini')})`
            : String(data?.error || 'Could not generate response. Please try again.');
        throw new Error(msg);
      }

      if (typeof data?.reply_to_user !== 'string' || !data.reply_to_user.trim()) {
        throw new Error('Model returned an incomplete reply. Please try again.');
      }

      const replyLang =
        typeof data.reply_language === 'string' && data.reply_language
          ? data.reply_language
          : 'hi-IN';
      const replyText = data.reply_to_user;

      const updatedCase: CaseState = {
        doc_type: (data.doc_type as CaseState['doc_type']) || 'other_application',
        authority:
          typeof data.authority === 'string' && data.authority
            ? data.authority
            : 'Concerned Government Authority',
        fields: Array.isArray(data.fields) ? data.fields : [],
        missing: Array.isArray(data.missing) ? data.missing : [],
        ready: Boolean(data.ready),
        letter: typeof data.letter === 'string' ? data.letter : '',
        summary_spoken:
          typeof data.summary_spoken === 'string' && data.summary_spoken
            ? data.summary_spoken
            : replyText,
        reply_language: replyLang,
      };

      setCaseState(updatedCase);

      const assistantMsg: ChatMessage = {
        id: createId('arzi'),
        role: 'assistant',
        text: replyText,
        language: replyLang,
        status: 'sent',
      };

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === userMessage.id) {
            return { ...m, isOptimistic: false, status: 'sent' };
          }
          if (m.id === pendingAssistantId) {
            return assistantMsg;
          }
          return m;
        })
      );
      setStatusText('Ready to listen');
      speakIfEnabled(replyText, replyLang);
    },
    [
      buildAuthHeaders,
      selectedLanguages,
      settings.geminiModel,
      settings.letterLanguage,
      speakIfEnabled,
    ]
  );

  const handleUserUtterance = useCallback(
    async (spokenText: string, existingOptimisticUserId?: string) => {
      const cleanText = spokenText.trim();
      if (!cleanText) return;

      setKeyWarningText(null);
      const userId = existingOptimisticUserId || createId('user');
      const pendingAssistantId = createId('arzi-pending');
      const userMsg: ChatMessage = {
        id: userId,
        role: 'user',
        text: cleanText,
        status: 'sending',
      };
      const optimisticAssistantMsg: ChatMessage = {
        id: pendingAssistantId,
        role: 'assistant',
        text: 'Drafting your petition…',
        isOptimistic: true,
        status: 'sending',
      };

      // Snapshot clean prior history before optimistic append
      const priorMessages = messages.filter(
        (m) => m.id !== userId && !m.isOptimistic && m.status !== 'error'
      );

      // Optimistically render user turn + drafting indicator immediately
      setMessages((prev) => {
        const withoutOld = prev.filter(
          (m) => m.id !== userId && m.status !== 'error'
        );
        return [...withoutOld, userMsg, optimisticAssistantMsg];
      });
      setIsBusy(true);

      try {
        await runGeminiThink(
          userMsg,
          priorMessages,
          caseState,
          pendingAssistantId
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Something went wrong';
        if (msg.toLowerCase().includes('key not set')) {
          const replyMsg: ChatMessage = {
            id: createId('arzi-key'),
            role: 'assistant',
            text: 'Key not set — live AI replies need a Gemini key in .env or Settings. You can still try ▶ Demo.',
            language: 'en-IN',
            status: 'sent',
          };
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === userId) return { ...m, isOptimistic: false, status: 'sent' };
              if (m.id === pendingAssistantId) return replyMsg;
              return m;
            })
          );
          setKeyWarningText(
            'Key not set — add a Gemini key in .env or Settings, or try ▶ Demo.'
          );
          setStatusText('Key not set');
        } else {
          // Roll back optimistic assistant bubble and flag user message for one-tap retry
          setMessages((prev) =>
            prev
              .filter((m) => m.id !== pendingAssistantId)
              .map((m) =>
                m.id === userId
                  ? { ...m, isOptimistic: false, status: 'error' }
                  : m
              )
          );
          setKeyWarningText(msg);
          setStatusText('Could not send — tap Retry on your message');
        }
      } finally {
        setIsBusy(false);
      }
    },
    [caseState, messages, runGeminiThink]
  );

  const handleRetryMessage = useCallback(
    (msg: ChatMessage) => {
      if (isBusy) return;
      void handleUserUtterance(msg.text, msg.id);
    },
    [handleUserUtterance, isBusy]
  );

  const handleToggleMic = async () => {
    if (isBusy) return;
    stopSpeaking();
    setIsSpeaking(false);
    setKeyWarningText(null);

    if (isRecording) {
      setIsRecording(false);
      setIsBusy(true);
      setStatusText('Processing your voice…');

      // Optimistic user bubble while speech is being transcribed
      const pendingVoiceId = createId('user-voice');
      setMessages((prev) => [
        ...prev,
        {
          id: pendingVoiceId,
          role: 'user',
          text: 'Transcribing your voice…',
          isOptimistic: true,
          status: 'sending',
        },
      ]);

      try {
        let transcript = '';
        if (browserRecRef.current) {
          const rec = browserRecRef.current;
          browserRecRef.current = null;
          rec.stop();
          transcript = await rec.resultPromise;
        } else if (recordingRef.current) {
          const rec = recordingRef.current;
          recordingRef.current = null;
          const wavBase64 = await rec.stop();
          transcript = await transcribeRecordedAudio(wavBase64, messages);
        }

        if (transcript) {
          await handleUserUtterance(transcript, pendingVoiceId);
        } else {
          setMessages((prev) => prev.filter((m) => m.id !== pendingVoiceId));
          setStatusText('Did not catch anything. Tap mic to try again.');
        }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== pendingVoiceId));
        const msg = err instanceof Error ? err.message : 'Voice input failed';
        if (msg.toLowerCase().includes('key not set')) {
          setKeyWarningText(
            'Key not set — live speech needs a Wispr or Gemini key in .env (or try ▶ Demo).'
          );
          setStatusText('Key not set');
        } else {
          setKeyWarningText(msg);
          setStatusText('Ready to listen');
        }
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (!hasWispr && !hasGemini) {
      setKeyWarningText(
        'Key not set — speech and Gemini keys are not configured. Add them in .env or Settings, or tap ▶ Demo.'
      );
      setStatusText('Key not set');
      return;
    }

    const useBrowserEngine =
      settings.speechEngine === 'browser' &&
      isBrowserSpeechRecognitionSupported();

    try {
      if (useBrowserEngine) {
        browserRecRef.current = runBrowserSpeechRecognition(selectedLanguages);
      } else {
        recordingRef.current = await startMicRecording();
      }
      setIsRecording(true);
      setStatusText('Listening… speak naturally in your language');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access microphone';
      setKeyWarningText(msg);
      setStatusText('Microphone unavailable');
    }
  };

  const applyVoiceEdit = useCallback(
    async (spokenFix: string, sel: LetterSelection) => {
      if (!caseState) return;
      const baseLetter = caseState.letter;
      const initialReplacement = spokenFix.trim();
      const noteId = createId('edit');
      const historyEditId = createId('user-edit');

      const buildLetterWith = (value: string) =>
        baseLetter.slice(0, sel.start) + value + baseLetter.slice(sel.end);

      // Optimistically splice spoken fix into the letter and chat log immediately
      setCaseState((prev) =>
        prev ? { ...prev, letter: buildLetterWith(initialReplacement) } : prev
      );
      setMessages((prev) => [
        ...prev,
        {
          id: noteId,
          role: 'assistant',
          text: `✏️ ${sel.selectedText} → ${initialReplacement}`,
          isEditNote: true,
          isOptimistic: hasGemini,
        },
        {
          id: historyEditId,
          role: 'user',
          text: `Updated "${sel.selectedText}" in the letter to "${initialReplacement}".`,
          isOptimistic: hasGemini,
          status: hasGemini ? 'sending' : 'sent',
        },
      ]);

      if (!hasGemini) {
        setStatusText('Letter updated by voice');
        return;
      }

      let finalReplacement = initialReplacement;
      setIsRefiningEdit(true);
      setStatusText('Polishing correction in letter tone…');

      try {
        const res = await fetch('/api/gemini', {
          method: 'POST',
          headers: buildAuthHeaders(),
          body: JSON.stringify({
            mode: 'voice_edit',
            model: settings.geminiModel,
            spokenFix,
            beforeText: sel.beforeText,
            selectedText: sel.selectedText,
            afterText: sel.afterText,
            letterLanguage: settings.letterLanguage,
            docType: caseState.doc_type,
            authority: caseState.authority,
          }),
        });

        const data = await res.json();
        if (
          res.ok &&
          typeof data?.replacement_text === 'string' &&
          data.replacement_text.trim()
        ) {
          finalReplacement = data.replacement_text.trim();
        }
      } catch {
        // Keep the optimistic spokenFix if voice_edit refinement fails
      } finally {
        setIsRefiningEdit(false);
      }

      if (finalReplacement !== initialReplacement) {
        setCaseState((prev) =>
          prev ? { ...prev, letter: buildLetterWith(finalReplacement) } : prev
        );
      }

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === noteId) {
            return {
              ...m,
              text: `✏️ ${sel.selectedText} → ${finalReplacement}`,
              isOptimistic: false,
            };
          }
          if (m.id === historyEditId) {
            return {
              ...m,
              text: `Updated "${sel.selectedText}" in the letter to "${finalReplacement}".`,
              isOptimistic: false,
              status: 'sent',
            };
          }
          return m;
        })
      );
      setStatusText('Letter updated by voice');
    },
    [
      buildAuthHeaders,
      caseState,
      hasGemini,
      settings.geminiModel,
      settings.letterLanguage,
    ]
  );

  const handleToggleVoiceEdit = async (selection: LetterSelection | null) => {
    if (isBusy) return;
    stopSpeaking();
    setIsSpeaking(false);
    setKeyWarningText(null);

    if (isVoiceEditing) {
      setIsVoiceEditing(false);
      setIsBusy(true);
      setStatusText('Applying spoken correction…');
      const activeSel = pendingSelectionRef.current;
      pendingSelectionRef.current = null;

      try {
        let spokenFix = '';
        if (browserRecRef.current) {
          const rec = browserRecRef.current;
          browserRecRef.current = null;
          rec.stop();
          spokenFix = await rec.resultPromise;
        } else if (recordingRef.current) {
          const rec = recordingRef.current;
          recordingRef.current = null;
          const wavBase64 = await rec.stop();
          spokenFix = await transcribeRecordedAudio(
            wavBase64,
            messages,
            activeSel
          );
        }

        if (spokenFix && activeSel) {
          await applyVoiceEdit(spokenFix, activeSel);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Voice edit failed';
        if (msg.toLowerCase().includes('key not set')) {
          setKeyWarningText('Key not set — add a Wispr or Gemini key to voice-edit.');
          setStatusText('Key not set');
        } else {
          setKeyWarningText(msg);
          setStatusText('Ready to listen');
        }
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (!selection) return;
    if (!hasWispr && !hasGemini) {
      setKeyWarningText(
        'Key not set — Wispr or Gemini key is required for live voice edits.'
      );
      setStatusText('Key not set');
      return;
    }

    pendingSelectionRef.current = selection;
    try {
      if (
        settings.speechEngine === 'browser' &&
        isBrowserSpeechRecognitionSupported()
      ) {
        browserRecRef.current = runBrowserSpeechRecognition(selectedLanguages);
      } else {
        recordingRef.current = await startMicRecording();
      }
      setIsVoiceEditing(true);
      setStatusText(`Speak replacement for "${selection.selectedText}"…`);
    } catch (err) {
      pendingSelectionRef.current = null;
      setKeyWarningText(
        err instanceof Error ? err.message : 'Could not start microphone'
      );
    }
  };

  const handleToggleLanguage = (code: LanguageCode) => {
    setSelectedLanguages((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const handleNewArzi = () => {
    clearDemoTimers();
    recordingRef.current?.cancel();
    recordingRef.current = null;
    browserRecRef.current?.stop();
    browserRecRef.current = null;
    stopSpeaking();

    setIsRecording(false);
    setIsVoiceEditing(false);
    setIsBusy(false);
    setIsSpeaking(false);
    setIsDemoRunning(false);
    setMessages([]);
    setCaseState(null);
    setConversationId(createId('conv'));
    setKeyWarningText(null);
    setStatusText('Ready to listen');
  };

  const handleRunDemo = () => {
    clearDemoTimers();
    stopSpeaking();
    setKeyWarningText(null);
    setIsRecording(false);
    setIsVoiceEditing(false);
    setIsBusy(false);
    setIsDemoRunning(true);
    setSelectedLanguages(['hi', 'en']);

    const turn1Id = createId('demo-u1');
    setMessages([
      {
        id: turn1Id,
        role: 'user',
        text: DEMO_CLEAN_TURN_1,
        demoSegments: DEMO_RAW_SEGMENTS,
        fadeFillers: false,
      },
    ]);
    setCaseState(DEMO_CASE_PARTIAL);
    setStatusText('Demo: Cleaning spoken fillers and identifying office…');

    const t1 = window.setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) => (m.id === turn1Id ? { ...m, fadeFillers: true } : m))
      );
    }, 1100);

    const t1Remove = window.setTimeout(() => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === turn1Id
            ? { ...m, demoSegments: undefined, fadeFillers: undefined }
            : m
        )
      );
    }, 1850);

    const t2 = window.setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: createId('demo-a1'),
          role: 'assistant',
          text: DEMO_ARZI_QUESTION,
          language: 'hi-IN',
        },
      ]);
      setStatusText('Demo: Arzi asks only for missing Pension ID & month…');
      speakIfEnabled(DEMO_ARZI_QUESTION, 'hi-IN');
    }, 2400);

    const t3 = window.setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: createId('demo-u2'),
          role: 'user',
          text: DEMO_USER_ANSWER,
        },
      ]);
      setStatusText('Demo: Adding Pension ID BH-GPL-48213 & July 2026…');
    }, 5200);

    const t4 = window.setTimeout(() => {
      setCaseState(DEMO_CASE_READY);
      setMessages((prev) => [
        ...prev,
        {
          id: createId('demo-a2'),
          role: 'assistant',
          text: DEMO_ARZI_FINAL_REPLY,
          language: 'hi-IN',
        },
      ]);
      setStatusText('Demo complete — Letter is READY TO SIGN');
      setIsDemoRunning(false);
      speakIfEnabled(DEMO_ARZI_FINAL_REPLY, 'hi-IN');
    }, 7000);

    demoTimersRef.current = [t1, t1Remove, t2, t3, t4];
  };

  const handleReadLetterAloud = () => {
    if (!caseState) return;
    const textToSpeak = caseState.summary_spoken || caseState.letter;
    const lang = caseState.reply_language || 'hi-IN';
    setIsSpeaking(true);
    speakText(textToSpeak, lang, () => setIsSpeaking(false));
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Header
        activeEngineLabel={activeEngineLabel}
        isDemoRunning={isDemoRunning}
        missingGemini={healthLoaded && !hasGemini}
        missingWispr={healthLoaded && !hasWispr}
        onRunDemo={handleRunDemo}
        onNewArzi={handleNewArzi}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
        <HeroShowcase
          onStartSpeaking={scrollToWorkspace}
          onRunDemo={() => {
            scrollToWorkspace();
            handleRunDemo();
          }}
        />

        <div
          ref={workspaceRef}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
        >
          <div className="min-w-0 lg:col-span-5">
            <ConversationPanel
              selectedLanguages={selectedLanguages}
              onToggleLanguage={handleToggleLanguage}
              messages={messages}
              isRecording={isRecording}
              isBusy={isBusy}
              isSpeaking={isSpeaking}
              statusText={statusText}
              keyWarningText={keyWarningText}
              onToggleMic={handleToggleMic}
              onSendText={handleUserUtterance}
              onRetryMessage={handleRetryMessage}
              onStopSpeaking={() => {
                stopSpeaking();
                setIsSpeaking(false);
              }}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
            <CaseCard
              caseState={caseState}
              dictionaryContext={dictionaryContext}
            />
            <LetterCard
              letter={caseState?.letter || ''}
              summarySpoken={caseState?.summary_spoken || ''}
              replyLanguage={caseState?.reply_language || 'hi-IN'}
              isVoiceEditing={isVoiceEditing}
              isRefiningEdit={isRefiningEdit}
              isBusy={isBusy}
              onChangeLetter={(nextLetter) =>
                setCaseState((prev) =>
                  prev ? { ...prev, letter: nextLetter } : prev
                )
              }
              onReadAloud={handleReadLetterAloud}
              onToggleVoiceEdit={handleToggleVoiceEdit}
            />
          </div>
        </div>

        <StorySections
          onStartSpeaking={scrollToWorkspace}
          onRunDemo={() => {
            scrollToWorkspace();
            handleRunDemo();
          }}
        />
      </main>

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
