import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import { ConversationPanel } from './components/ConversationPanel';
import { CaseCard } from './components/CaseCard';
import { LetterCard } from './components/LetterCard';
import { SettingsModal } from './components/SettingsModal';
import { ApplicationsDrawer } from './components/ApplicationsDrawer';
import { HeroShowcase, StorySections } from './components/ShowcaseSections';
import {
  AppSettings,
  CaseState,
  ChatMessage,
  DocType,
  HealthStatus,
  LANGUAGE_OPTIONS_BY_CODE,
  LanguageCode,
  LetterSelection,
  SavedApplication,
} from './types';
import { usePWAInstall } from './hooks/usePWAInstall';
import { ActiveRecording, startMicRecording } from './utils/audio';
import {
  buildDictionaryContext,
  isBrowserSpeechRecognitionSupported,
  runBrowserSpeechRecognition,
  speakWithGemini,
  stopSpeaking,
} from './utils/speech';
import {
  buildFollowUpUserPrompt,
  buildOfflineFollowUp,
  formatIndianDate,
  loadApplications,
  saveApplications,
  simulateThirtyDaysElapsed,
  upsertSubmittedApplication,
} from './utils/applications';
import {
  buildTemplateFallbackCase,
  detectDocTypeFromText,
  getRetrySpokenMessage,
} from './utils/templates';
import {
  bcp47ToLanguageCode,
  buildValidatedCaseTurn,
  detectLanguageFromText,
  getOffTopicReply,
  isOffTopicUtterance,
} from './utils/caseEngine';

const AI_THINK_TIMEOUT_MS = 8000;
import {
  DEMO_ARZI_FINAL_REPLY,
  DEMO_ARZI_QUESTION,
  DEMO_CLEAN_TURN_1,
  DEMO_RAW_SEGMENTS,
  DEMO_USER_ANSWER,
  getDemoCasePartial,
  getDemoCaseReady,
} from './data/demoScript';

const SETTINGS_STORAGE_KEY = 'arzi_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  speechEngine: 'auto',
  geminiModel: 'gemini-4-hydrogen',
  letterLanguage: 'en',
  speakReplies: true,
};

function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings> & {
      speechEngine?: string;
    };
    const normalizedEngine: AppSettings['speechEngine'] =
      parsed.speechEngine === 'gemini' ||
      parsed.speechEngine === 'browser' ||
      parsed.speechEngine === 'auto'
        ? parsed.speechEngine
        : 'auto';
    const merged: AppSettings = {
      speechEngine: normalizedEngine,
      geminiModel:
        typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
          ? parsed.geminiModel.trim()
          : DEFAULT_SETTINGS.geminiModel,
      letterLanguage:
        parsed.letterLanguage === 'hi' ||
        parsed.letterLanguage === 'speaker' ||
        parsed.letterLanguage === 'en'
          ? parsed.letterLanguage
          : DEFAULT_SETTINGS.letterLanguage,
      speakReplies:
        typeof parsed.speakReplies === 'boolean'
          ? parsed.speakReplies
          : DEFAULT_SETTINGS.speakReplies,
    };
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

function createId(prefix = 'msg'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

const HEALTH_CACHE_TTL_MS = 30_000;
let cachedHealth: { data: HealthStatus; fetchedAt: number } | null = null;
let healthInFlight: Promise<HealthStatus> | null = null;

export function resetHealthCache() {
  cachedHealth = null;
  healthInFlight = null;
}

function fetchHealthCached(): Promise<HealthStatus> {
  if (cachedHealth && Date.now() - cachedHealth.fetchedAt < HEALTH_CACHE_TTL_MS) {
    return Promise.resolve(cachedHealth.data);
  }
  if (!healthInFlight) {
    healthInFlight = fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthStatus) => {
        const normalized: HealthStatus = {
          gemini: Boolean(data?.gemini),
          model: typeof data?.model === 'string' ? data.model : undefined,
        };
        cachedHealth = { data: normalized, fetchedAt: Date.now() };
        return normalized;
      })
      .catch(() => ({ gemini: false }))
      .finally(() => {
        healthInFlight = null;
      });
  }
  return healthInFlight;
}

export default function App() {
  const [health, setHealth] = useState<HealthStatus>(
    () => cachedHealth?.data || { gemini: false }
  );
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [applications, setApplications] = useState<SavedApplication[]>(() =>
    loadApplications()
  );
  const [applicationsOpen, setApplicationsOpen] = useState(false);
  const [hasDemoSession, setHasDemoSession] = useState(false);
  const { isInstallable, install: installPwa } = usePWAInstall();

  const [selectedLanguages, setSelectedLanguages] = useState<LanguageCode[]>([
    'hi',
  ]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [caseState, setCaseState] = useState<CaseState | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceEditing, setIsVoiceEditing] = useState(false);
  const [isRefiningEdit, setIsRefiningEdit] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [statusText, setStatusText] = useState('Ready to listen');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [showTemplateFallback, setShowTemplateFallback] = useState(false);
  const [focusTypingSignal, setFocusTypingSignal] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const lastUserStatementRef = useRef<string>('');

  const recordingRef = useRef<ActiveRecording | null>(null);
  const browserRecRef = useRef<{
    stop: () => void;
    resultPromise: Promise<string>;
  } | null>(null);
  const pendingSelectionRef = useRef<LetterSelection | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const letterEditTimerRef = useRef<number | null>(null);
  const lastCommittedLetterRef = useRef<string>('');
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const conversationPanelRef = useRef<HTMLDivElement | null>(null);

  const scrollToWorkspace = () => {
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToConversation = () => {
    conversationPanelRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  useEffect(() => {
    let active = true;
    fetchHealthCached().then((data) => {
      if (!active) return;
      setHealth(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  const clearLetterEditTimer = useCallback(() => {
    if (letterEditTimerRef.current !== null) {
      window.clearTimeout(letterEditTimerRef.current);
      letterEditTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearDemoTimers();
      clearLetterEditTimer();
      recordingRef.current?.cancel();
      stopSpeaking();
    };
  }, [clearDemoTimers, clearLetterEditTimer]);

  const hasGemini = health.gemini;

  const activeEngineLabel = useMemo(() => {
    if (settings.speechEngine === 'browser') {
      return 'Speech: Browser';
    }
    if (settings.speechEngine === 'gemini') {
      return 'Speech: Gemini';
    }
    return hasGemini ? 'Speech: Gemini' : 'Speech: Browser';
  }, [settings.speechEngine, hasGemini]);

  const dictionaryContext = useMemo(
    () =>
      buildDictionaryContext(
        caseState?.fields || [],
        caseState?.authority || ''
      ),
    [caseState]
  );

  const speakIfEnabled = useCallback(
    (text: string, lang: string, cacheKey?: string) => {
      if (!settings.speakReplies || !text.trim()) return;
      setIsSpeaking(true);
      speakWithGemini({
        text,
        lang,
        cacheKey,
        useGemini: hasGemini,
        onEnd: () => setIsSpeaking(false),
      });
    },
    [hasGemini, settings.speakReplies]
  );

  const speakRetryPrompt = useCallback(() => {
    const retryPrompt = getRetrySpokenMessage(selectedLanguages);
    setIsSpeaking(true);
    speakWithGemini({
      text: retryPrompt.text,
      lang: retryPrompt.lang,
      cacheKey: `retry:${retryPrompt.lang}`,
      useGemini: hasGemini,
      onEnd: () => setIsSpeaking(false),
    });
    return retryPrompt;
  }, [hasGemini, selectedLanguages]);

  const callGeminiTranscribe = useCallback(
    async (audioBase64: string): Promise<string> => {
      const langNames = selectedLanguages.map(
        (code) => LANGUAGE_OPTIONS_BY_CODE.get(code)?.name || code
      );
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'transcribe',
          audio: audioBase64,
          languages: langNames,
          vocabularyHints: dictionaryContext,
          model: settings.geminiModel,
        }),
      });

      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error('transcribe_failed');
      }

      if (!res.ok) {
        throw new Error('transcribe_failed');
      }

      if (!data?.text || !String(data.text).trim()) {
        throw new Error('transcribe_empty');
      }
      return String(data.text).trim();
    },
    [dictionaryContext, selectedLanguages, settings.geminiModel]
  );

  const switchToTypingFallback = useCallback((message: string) => {
    setFallbackNotice(message);
    setShowTemplateFallback(false);
    setStatusText('Switched to typing box — type your problem below');
    setFocusTypingSignal((n) => n + 1);
  }, []);

  const respondPoliteOffTopic = useCallback(
    (
      langCode: LanguageCode,
      isSilence: boolean,
      userText?: string,
      existingUserId?: string
    ) => {
      const reply = getOffTopicReply(langCode, isSilence);
      const replyId = createId('arzi-guide');
      setFallbackNotice(null);
      setShowTemplateFallback(false);
      setMessages((prev) => {
        const cleaned = existingUserId
          ? prev.filter((m) => m.id !== existingUserId)
          : prev;
        const next: ChatMessage[] = [...cleaned];
        if (userText) {
          next.push({
            id: existingUserId || createId('user'),
            role: 'user',
            text: userText,
            status: 'sent',
          });
        }
        next.push({
          id: replyId,
          role: 'assistant',
          text: reply.text,
          language: reply.lang,
          status: 'sent',
        });
        return next;
      });
      setStatusText('Ready to listen');
      setIsSpeaking(true);
      speakWithGemini({
        text: reply.text,
        lang: reply.lang,
        cacheKey: `guide:${isSilence ? 'silence' : 'offtopic'}:${reply.lang}`,
        useGemini: hasGemini,
        onEnd: () => setIsSpeaking(false),
      });
    },
    [hasGemini]
  );

  const transcribeRecordedAudio = useCallback(
    async (audioBase64: string): Promise<string> => {
      setStatusText('Transcribing speech with Gemini…');
      try {
        return await callGeminiTranscribe(audioBase64);
      } catch (err) {
        // Silence / empty audio should trigger polite redirection immediately without retrying
        if (err instanceof Error && err.message === 'transcribe_empty') {
          return '';
        }
        const retryPrompt = speakRetryPrompt();
        setStatusText(retryPrompt.text);
        await waitMs(300);
        try {
          return await callGeminiTranscribe(audioBase64);
        } catch (retryErr) {
          if (retryErr instanceof Error && retryErr.message === 'transcribe_empty') {
            return '';
          }
          throw retryErr;
        }
      }
    },
    [callGeminiTranscribe, speakRetryPrompt]
  );

  const runGeminiThink = useCallback(
    async (
      userMessage: ChatMessage,
      priorMessages: ChatMessage[],
      currentCaseState: CaseState | null,
      pendingAssistantId: string,
      preserveAuthority = false,
      activeLanguages: LanguageCode[] = selectedLanguages
    ) => {
      setStatusText('Drafting petition with Arzi…');
      const todayDate = formatIndianDate(new Date());

      const conversationPayload = [
        ...priorMessages.filter((m) => !m.isOptimistic && m.status !== 'error'),
        userMessage,
      ].map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const controller = new AbortController();
      const timeoutId = window.setTimeout(
        () => controller.abort(),
        AI_THINK_TIMEOUT_MS
      );

      let res: Response;
      try {
        res = await fetch('/api/gemini', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            mode: 'think',
            model: settings.geminiModel,
            letterLanguage: settings.letterLanguage,
            selectedLanguages: activeLanguages,
            todayDate,
            currentCase: currentCaseState,
            messages: conversationPayload,
          }),
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw new Error('think_timeout');
        }
        throw err;
      } finally {
        window.clearTimeout(timeoutId);
      }

      let data: Record<string, unknown>;
      try {
        data = await res.json();
      } catch {
        throw new Error('think_unreadable');
      }

      if (!res.ok) {
        throw new Error('think_failed');
      }

      if (typeof data?.reply_to_user !== 'string' || !data.reply_to_user.trim()) {
        throw new Error('think_incomplete');
      }

      const aiLangCode = bcp47ToLanguageCode(
        typeof data.reply_language === 'string' ? data.reply_language : null
      );
      const effectiveLanguages: LanguageCode[] = aiLangCode
        ? [aiLangCode]
        : activeLanguages;
      if (aiLangCode && aiLangCode !== activeLanguages[0]) {
        setSelectedLanguages([aiLangCode]);
      }

      const aiLetter = typeof data.letter === 'string' ? data.letter.trim() : '';
      const aiFields = Array.isArray(data.fields)
        ? (data.fields as CaseState['fields'])
        : [];

      // If Gemini politely redirected an off-topic message (no active case, no fields, no letter), keep its reply without creating a bogus case
      if (!currentCaseState && !aiLetter && aiFields.length === 0) {
        const replyLang =
          typeof data.reply_language === 'string' && data.reply_language.trim()
            ? data.reply_language.trim()
            : LANGUAGE_OPTIONS_BY_CODE.get(effectiveLanguages[0])?.bcp47 || 'hi-IN';
        const assistantMsg: ChatMessage = {
          id: createId('arzi-guide'),
          role: 'assistant',
          text: data.reply_to_user.trim(),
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
        setFallbackNotice(null);
        setShowTemplateFallback(false);
        setStatusText('Ready to listen');
        speakIfEnabled(assistantMsg.text, replyLang, assistantMsg.id);
        return;
      }

      const normalized = buildValidatedCaseTurn({
        latestUserUtterance: userMessage.text,
        priorCase: currentCaseState,
        selectedLanguages: effectiveLanguages,
        todayDate,
        preserveAuthority,
        aiResult: {
          doc_type: data.doc_type as DocType | undefined,
          authority:
            typeof data.authority === 'string' ? data.authority : undefined,
          fields: aiFields,
          letter: aiLetter,
          reply_to_user: data.reply_to_user,
          reply_language:
            typeof data.reply_language === 'string'
              ? data.reply_language
              : undefined,
          summary_spoken:
            typeof data.summary_spoken === 'string'
              ? data.summary_spoken
              : undefined,
        },
      });

      const updatedCase = normalized.caseState;
      const replyText = normalized.replyText;
      const replyLang = normalized.replyLanguage;

      clearLetterEditTimer();
      lastCommittedLetterRef.current = updatedCase.letter;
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
      setFallbackNotice(null);
      setShowTemplateFallback(false);
      setStatusText('Ready to listen');
      speakIfEnabled(replyText, replyLang, assistantMsg.id);
    },
    [
      clearLetterEditTimer,
      selectedLanguages,
      settings.geminiModel,
      settings.letterLanguage,
      speakIfEnabled,
    ]
  );

  const handleUserUtterance = useCallback(
    async (spokenText: string, existingOptimisticUserId?: string) => {
      const cleanText = spokenText.trim();
      if (!cleanText) {
        respondPoliteOffTopic(selectedLanguages[0] || 'hi', true, undefined, existingOptimisticUserId);
        return;
      }

      // Detect spoken/typed language and switch the selected language button automatically if different
      const detectedLang = detectLanguageFromText(cleanText);
      const activeLanguages: LanguageCode[] =
        detectedLang && detectedLang !== selectedLanguages[0]
          ? [detectedLang]
          : selectedLanguages;
      if (detectedLang && detectedLang !== selectedLanguages[0]) {
        setSelectedLanguages([detectedLang]);
      }

      // Politely redirect non-civic requests (e.g. "tell me a joke") or silence aloud
      if (isOffTopicUtterance(cleanText, Boolean(caseState))) {
        respondPoliteOffTopic(
          activeLanguages[0] || 'hi',
          false,
          cleanText,
          existingOptimisticUserId
        );
        return;
      }

      lastUserStatementRef.current = cleanText;
      setFallbackNotice(null);
      setShowTemplateFallback(false);
      const userId = existingOptimisticUserId || createId('user');
      const pendingAssistantId = createId('arzi-pending');
      const todayDate = formatIndianDate(new Date());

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

      // Offline deterministic mode when Gemini is not available
      if (!hasGemini) {
        const offlineTurn = buildValidatedCaseTurn({
          latestUserUtterance: cleanText,
          priorCase: caseState,
          selectedLanguages: activeLanguages,
          todayDate,
          aiResult: null,
          forceTemplate: true,
        });
        clearLetterEditTimer();
        lastCommittedLetterRef.current = offlineTurn.caseState.letter;
        setCaseState(offlineTurn.caseState);

        const assistantId = createId('arzi-offline');
        setMessages((prev) => {
          const withoutOld = prev.filter(
            (m) => m.id !== userId && m.status !== 'error'
          );
          return [
            ...withoutOld,
            { ...userMsg, status: 'sent' as const },
            {
              id: assistantId,
              role: 'assistant',
              text: offlineTurn.replyText,
              language: offlineTurn.replyLanguage,
              status: 'sent' as const,
            },
          ];
        });
        setFallbackNotice(null);
        setShowTemplateFallback(false);
        setStatusText('Built from offline template');
        speakIfEnabled(offlineTurn.replyText, offlineTurn.replyLanguage, assistantId);
        return;
      }

      // Optimistically render user turn + drafting indicator immediately
      setMessages((prev) => {
        const withoutOld = prev.filter(
          (m) => m.id !== userId && m.status !== 'error'
        );
        return [...withoutOld, userMsg, optimisticAssistantMsg];
      });
      setIsBusy(true);

      const tryThink = () =>
        runGeminiThink(
          userMsg,
          priorMessages,
          caseState,
          pendingAssistantId,
          false,
          activeLanguages
        );

      try {
        try {
          await tryThink();
        } catch (firstErr) {
          // If AI timed out at 8s, fall back to offline template immediately instead of waiting another 8s
          if (firstErr instanceof Error && firstErr.message === 'think_timeout') {
            throw firstErr;
          }
          // Speak localized retry prompt aloud and retry once automatically
          const retryPrompt = speakRetryPrompt();
          setStatusText(retryPrompt.text);
          await waitMs(300);
          await tryThink();
        }
      } catch {
        // Build letter automatically from 12-type offline template + collected fields
        const offlineTurn = buildValidatedCaseTurn({
          latestUserUtterance: cleanText,
          priorCase: caseState,
          selectedLanguages: activeLanguages,
          todayDate,
          aiResult: null,
          forceTemplate: true,
        });

        clearLetterEditTimer();
        lastCommittedLetterRef.current = offlineTurn.caseState.letter;
        setCaseState(offlineTurn.caseState);

        const retryPrompt = getRetrySpokenMessage(activeLanguages);
        const fallbackReplyId = createId('arzi-offline');
        // Keep user turn retryable + show friendly alert, while delivering the working offline template letter & next question
        setMessages((prev) =>
          prev
            .map((m) => {
              if (m.id === userId) {
                return { ...m, isOptimistic: false, status: 'error' as const };
              }
              if (m.id === pendingAssistantId) {
                return {
                  id: fallbackReplyId,
                  role: 'assistant' as const,
                  text: offlineTurn.replyText,
                  language: offlineTurn.replyLanguage,
                  status: 'sent' as const,
                };
              }
              return m;
            })
        );
        setFallbackNotice(retryPrompt.text);
        setShowTemplateFallback(true);
        setStatusText('Built from offline template');
        speakIfEnabled(
          offlineTurn.replyText,
          offlineTurn.replyLanguage,
          fallbackReplyId
        );
      } finally {
        setIsBusy(false);
      }
    },
    [
      caseState,
      clearLetterEditTimer,
      hasGemini,
      messages,
      respondPoliteOffTopic,
      runGeminiThink,
      selectedLanguages,
      speakIfEnabled,
      speakRetryPrompt,
    ]
  );

  const handleUseTemplateFallback = useCallback(
    (explicitDocType?: DocType) => {
      const statement = lastUserStatementRef.current;
      const chosenType =
        explicitDocType ||
        caseState?.doc_type ||
        detectDocTypeFromText(statement);
      const todayDate = formatIndianDate(new Date());
      const { caseState: templateCase, assistantReply } =
        buildTemplateFallbackCase(
          chosenType,
          statement,
          selectedLanguages,
          todayDate,
          caseState?.fields || []
        );

      clearLetterEditTimer();
      lastCommittedLetterRef.current = templateCase.letter;
      setCaseState(templateCase);
      setFallbackNotice(null);
      setShowTemplateFallback(false);

      const replyId = createId('arzi-template');
      setMessages((prev) => [
        ...prev.map((m) =>
          m.status === 'error' ? { ...m, status: 'sent' as const } : m
        ),
        {
          id: replyId,
          role: 'assistant',
          text: assistantReply,
          language: templateCase.reply_language,
          status: 'sent',
        },
      ]);
      setStatusText('Built from offline template');
      speakIfEnabled(assistantReply, templateCase.reply_language, replyId);
    },
    [
      caseState?.doc_type,
      caseState?.fields,
      clearLetterEditTimer,
      selectedLanguages,
      speakIfEnabled,
    ]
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
    setFallbackNotice(null);
    setShowTemplateFallback(false);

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
          transcript = await transcribeRecordedAudio(wavBase64);
        }

        if (transcript && transcript.trim()) {
          await handleUserUtterance(transcript, pendingVoiceId);
        } else {
          respondPoliteOffTopic(
            selectedLanguages[0] || 'hi',
            true,
            undefined,
            pendingVoiceId
          );
        }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== pendingVoiceId));
        const msg = err instanceof Error ? err.message : '';
        if (/not-allowed|service-not-allowed|denied|permission/i.test(msg)) {
          switchToTypingFallback(
            'Microphone permission was denied. Switched to the typing box below — you can type your problem instead.'
          );
        } else if (/audio-capture|notfound|unavailable|getusermedia|secure context/i.test(msg)) {
          switchToTypingFallback(
            'Microphone is unavailable on this device. Switched to the typing box below — you can type your problem instead.'
          );
        } else if (/no speech|no-speech|transcribe_empty/i.test(msg)) {
          respondPoliteOffTopic(selectedLanguages[0] || 'hi', true);
        } else {
          const retryPrompt = getRetrySpokenMessage(selectedLanguages);
          setFallbackNotice(retryPrompt.text);
          setShowTemplateFallback(true);
          setStatusText(retryPrompt.text);
        }
      } finally {
        setIsBusy(false);
      }
      return;
    }

    const useBrowserEngine =
      (settings.speechEngine === 'browser' ||
        (settings.speechEngine === 'auto' && !hasGemini)) &&
      isBrowserSpeechRecognitionSupported();

    if (!useBrowserEngine && !hasGemini) {
      switchToTypingFallback(
        'Voice recording is unavailable in this browser right now. Switched to the typing box below — you can type your problem instead.'
      );
      return;
    }

    try {
      if (useBrowserEngine) {
        browserRecRef.current = runBrowserSpeechRecognition(selectedLanguages);
      } else {
        recordingRef.current = await startMicRecording();
      }
      setIsRecording(true);
      setStatusText('Listening… speak naturally in your language');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/denied|notallowed|permission/i.test(msg)) {
        switchToTypingFallback(
          'Microphone permission was denied. Switched to the typing box below — you can type your problem instead.'
        );
      } else {
        switchToTypingFallback(
          'Microphone is unavailable on this device. Switched to the typing box below — you can type your problem instead.'
        );
      }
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
      clearLetterEditTimer();
      const initialLetter = buildLetterWith(initialReplacement);
      lastCommittedLetterRef.current = initialLetter;
      setCaseState((prev) =>
        prev ? { ...prev, letter: initialLetter } : prev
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
          headers: { 'Content-Type': 'application/json' },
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
        const refinedLetter = buildLetterWith(finalReplacement);
        lastCommittedLetterRef.current = refinedLetter;
        setCaseState((prev) =>
          prev ? { ...prev, letter: refinedLetter } : prev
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
      caseState,
      clearLetterEditTimer,
      hasGemini,
      settings.geminiModel,
      settings.letterLanguage,
    ]
  );

  const handleManualLetterChange = useCallback(
    (nextLetter: string) => {
      setCaseState((prev) => (prev ? { ...prev, letter: nextLetter } : prev));
      clearLetterEditTimer();

      letterEditTimerRef.current = window.setTimeout(() => {
        letterEditTimerRef.current = null;
        if (nextLetter === lastCommittedLetterRef.current) return;
        lastCommittedLetterRef.current = nextLetter;
        setMessages((prev) => [
          ...prev,
          {
            id: createId('edit-letter'),
            role: 'assistant',
            text: '✏️ Letter updated',
            isEditNote: true,
          },
          {
            id: createId('user-letter-sync'),
            role: 'user',
            text: `I updated the letter text directly. Keep these changes in all future turns:\n\n${nextLetter}`,
            hiddenInChat: true,
            status: 'sent',
          },
        ]);
        setStatusText('Letter updated');
      }, 1500);
    },
    [clearLetterEditTimer]
  );

  const handleToggleVoiceEdit = async (selection: LetterSelection | null) => {
    if (isBusy) return;
    stopSpeaking();
    setIsSpeaking(false);
    setFallbackNotice(null);
    setShowTemplateFallback(false);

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
          spokenFix = await transcribeRecordedAudio(wavBase64);
        }

        if (spokenFix && activeSel) {
          await applyVoiceEdit(spokenFix, activeSel);
        }
      } catch {
        const retryPrompt = getRetrySpokenMessage(selectedLanguages);
        setFallbackNotice(retryPrompt.text);
        setShowTemplateFallback(false);
        setStatusText(retryPrompt.text);
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (!selection) return;
    const useBrowserEngine =
      (settings.speechEngine === 'browser' ||
        (settings.speechEngine === 'auto' && !hasGemini)) &&
      isBrowserSpeechRecognitionSupported();

    if (!useBrowserEngine && !hasGemini) {
      switchToTypingFallback(
        'Microphone is unavailable in this browser. You can edit the letter directly or type below.'
      );
      return;
    }

    pendingSelectionRef.current = selection;
    try {
      if (useBrowserEngine) {
        browserRecRef.current = runBrowserSpeechRecognition(selectedLanguages);
      } else {
        recordingRef.current = await startMicRecording();
      }
      setIsVoiceEditing(true);
      setStatusText(`Speak replacement for "${selection.selectedText}"…`);
    } catch (err) {
      pendingSelectionRef.current = null;
      const msg = err instanceof Error ? err.message : '';
      if (/denied|notallowed|permission/i.test(msg)) {
        switchToTypingFallback(
          'Microphone permission was denied. You can edit the letter directly or type below.'
        );
      } else {
        switchToTypingFallback(
          'Microphone is unavailable on this device. You can edit the letter directly or type below.'
        );
      }
    }
  };

  const handleToggleLanguage = (code: LanguageCode) => {
    setSelectedLanguages([code]);
  };

  const handleNewArzi = () => {
    clearDemoTimers();
    clearLetterEditTimer();
    lastCommittedLetterRef.current = '';
    lastUserStatementRef.current = '';
    recordingRef.current?.cancel();
    recordingRef.current = null;
    browserRecRef.current?.stop();
    browserRecRef.current = null;
    stopSpeaking();

    setIsRecording(false);
    setIsVoiceEditing(false);
    setIsRefiningEdit(false);
    setIsBusy(false);
    setIsSpeaking(false);
    setIsDemoRunning(false);
    setHasDemoSession(false);
    setMessages([]);
    setCaseState(null);
    setFallbackNotice(null);
    setShowTemplateFallback(false);
    setResetSignal((n) => n + 1);
    setStatusText('Ready to listen');
  };

  const handleRunDemo = () => {
    clearDemoTimers();
    clearLetterEditTimer();
    stopSpeaking();
    setFallbackNotice(null);
    setShowTemplateFallback(false);
    setIsRecording(false);
    setIsVoiceEditing(false);
    setIsBusy(false);
    setIsDemoRunning(true);
    setHasDemoSession(true);
    setSelectedLanguages(['hi']);
    scrollToConversation();

    const todayDate = formatIndianDate(new Date());
    const demoPartial = getDemoCasePartial(todayDate);
    const demoReady = getDemoCaseReady(todayDate);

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
    lastCommittedLetterRef.current = demoPartial.letter;
    setCaseState(demoPartial);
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
      speakIfEnabled(DEMO_ARZI_QUESTION, 'hi-IN', 'demo-question');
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
      clearLetterEditTimer();
      lastCommittedLetterRef.current = demoReady.letter;
      setCaseState(demoReady);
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
      speakIfEnabled(DEMO_ARZI_FINAL_REPLY, 'hi-IN', 'demo-final');
    }, 7000);

    demoTimersRef.current = [t1, t1Remove, t2, t3, t4];
  };

  const handleReadLetterAloud = () => {
    if (!caseState) return;
    const textToSpeak = caseState.summary_spoken || caseState.letter;
    const lang = caseState.reply_language || 'hi-IN';
    setIsSpeaking(true);
    speakWithGemini({
      text: textToSpeak,
      lang,
      cacheKey: `letter:${caseState.doc_type}:${caseState.authority}:${textToSpeak.length}:${textToSpeak.slice(0, 80)}`,
      useGemini: hasGemini,
      onEnd: () => setIsSpeaking(false),
    });
  };

  const handleRecordSubmitted = useCallback(() => {
    if (!caseState || !caseState.letter.trim()) return;
    setApplications((prev) => {
      const { list } = upsertSubmittedApplication(
        prev,
        caseState,
        hasDemoSession
      );
      saveApplications(list);
      return list;
    });
    setStatusText('Saved to My applications (Submitted)');
  }, [caseState, hasDemoSession]);

  const handleOpenApplication = useCallback(
    (app: SavedApplication) => {
      clearDemoTimers();
      clearLetterEditTimer();
      stopSpeaking();
      setIsSpeaking(false);
      setIsDemoRunning(false);
      setApplicationsOpen(false);

      const loadedCase: CaseState = {
        doc_type: app.doc_type,
        authority: app.authority,
        fields: app.fields,
        missing: [],
        ready: true,
        letter: app.letter,
        summary_spoken: app.summary_spoken,
        reply_language: app.reply_language || 'hi-IN',
      };
      lastCommittedLetterRef.current = loadedCase.letter;
      setCaseState(loadedCase);
      setMessages([
        {
          id: createId('arzi-load'),
          role: 'assistant',
          text: `Opened your saved application to ${app.authority} (${app.dateLabel}). You can listen to it, edit it by voice, or download it again.`,
          language: loadedCase.reply_language,
          status: 'sent',
        },
      ]);
      setStatusText('Loaded saved application');
      scrollToWorkspace();
    },
    [clearDemoTimers, clearLetterEditTimer]
  );

  const handleDeleteApplication = useCallback((id: string) => {
    setApplications((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveApplications(next);
      return next;
    });
  }, []);

  const handleSimulateThirtyDays = useCallback(() => {
    setApplications((prev) => {
      const next = simulateThirtyDaysElapsed(prev);
      saveApplications(next);
      return next;
    });
  }, []);

  const handleStartFollowUp = useCallback(
    async (app: SavedApplication) => {
      clearDemoTimers();
      clearLetterEditTimer();
      stopSpeaking();
      setIsSpeaking(false);
      setIsDemoRunning(false);
      setApplicationsOpen(false);
      setFallbackNotice(null);
      setShowTemplateFallback(false);
      scrollToWorkspace();

      const todayDate = formatIndianDate(new Date());
      setApplications((prev) => {
        const next = prev.map((item) =>
          item.id === app.id
            ? {
                ...item,
                status: 'Follow-up drafted' as const,
                followUpStage: (item.followUpStage || 0) + 1,
              }
            : item
        );
        saveApplications(next);
        return next;
      });

      if (!hasGemini) {
        const offline = buildOfflineFollowUp(app, todayDate);
        lastCommittedLetterRef.current = offline.caseState.letter;
        setCaseState(offline.caseState);
        const replyId = createId('arzi-followup');
        setMessages([
          {
            id: createId('user-followup'),
            role: 'user',
            text: offline.userText,
            status: 'sent',
          },
          {
            id: replyId,
            role: 'assistant',
            text: offline.assistantReply,
            language: offline.caseState.reply_language,
            status: 'sent',
          },
        ]);
        setStatusText('Follow-up letter ready to sign');
        speakIfEnabled(
          offline.assistantReply,
          offline.caseState.reply_language,
          replyId
        );
        return;
      }

      const seedCase: CaseState = {
        doc_type: app.doc_type,
        authority: app.authority,
        fields: app.fields,
        missing: [],
        ready: false,
        letter: app.letter,
        summary_spoken: app.summary_spoken,
        reply_language: app.reply_language || 'hi-IN',
      };
      const userId = createId('user-followup');
      const pendingAssistantId = createId('arzi-followup-pending');
      const userPrompt = buildFollowUpUserPrompt(app, todayDate);
      const userMsg: ChatMessage = {
        id: userId,
        role: 'user',
        text: userPrompt,
        status: 'sending',
      };
      const optimisticAssistant: ChatMessage = {
        id: pendingAssistantId,
        role: 'assistant',
        text:
          app.doc_type === 'rti_application'
            ? 'Drafting your RTI First Appeal under Section 19(1)…'
            : 'Drafting your reminder letter to the next higher officer…',
        isOptimistic: true,
        status: 'sending',
      };

      setCaseState(seedCase);
      setMessages([userMsg, optimisticAssistant]);
      setIsBusy(true);

      try {
        await runGeminiThink(userMsg, [], seedCase, pendingAssistantId, true);
      } catch {
        // Fall back seamlessly to local template if live Gemini call fails
        const offline = buildOfflineFollowUp(app, todayDate);
        lastCommittedLetterRef.current = offline.caseState.letter;
        setCaseState(offline.caseState);
        const replyId = createId('arzi-followup-fallback');
        setMessages([
          { ...userMsg, isOptimistic: false, status: 'sent' },
          {
            id: replyId,
            role: 'assistant',
            text: offline.assistantReply,
            language: offline.caseState.reply_language,
            status: 'sent',
          },
        ]);
        setStatusText('Follow-up letter ready to sign');
        speakIfEnabled(
          offline.assistantReply,
          offline.caseState.reply_language,
          replyId
        );
      } finally {
        setIsBusy(false);
      }
    },
    [
      clearDemoTimers,
      clearLetterEditTimer,
      hasGemini,
      runGeminiThink,
      speakIfEnabled,
    ]
  );

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Header
        activeEngineLabel={activeEngineLabel}
        isDemoRunning={isDemoRunning}
        applicationsCount={applications.length}
        canInstallPwa={isInstallable}
        onRunDemo={handleRunDemo}
        onNewArzi={handleNewArzi}
        onOpenApplications={() => setApplicationsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onInstallPwa={() => {
          void installPwa();
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6">
        <HeroShowcase
          onStartSpeaking={scrollToWorkspace}
          onRunDemo={handleRunDemo}
        />

        <div
          ref={workspaceRef}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
        >
          <div
            ref={conversationPanelRef}
            className="min-w-0 scroll-mt-24 lg:col-span-5"
          >
            <ConversationPanel
              selectedLanguages={selectedLanguages}
              onToggleLanguage={handleToggleLanguage}
              messages={messages}
              isRecording={isRecording}
              isBusy={isBusy}
              isSpeaking={isSpeaking}
              statusText={statusText}
              fallbackNotice={fallbackNotice}
              showTemplateFallback={showTemplateFallback}
              onToggleMic={handleToggleMic}
              onSendText={handleUserUtterance}
              onRetryMessage={handleRetryMessage}
              onUseTemplateFallback={handleUseTemplateFallback}
              onStopSpeaking={() => {
                stopSpeaking();
                setIsSpeaking(false);
              }}
              focusTypingSignal={focusTypingSignal}
              resetSignal={resetSignal}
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
              letterSource={caseState?.letterSource}
              isReady={Boolean(caseState?.ready)}
              isVoiceEditing={isVoiceEditing}
              isRefiningEdit={isRefiningEdit}
              isBusy={isBusy}
              onChangeLetter={handleManualLetterChange}
              onReadAloud={handleReadLetterAloud}
              onToggleVoiceEdit={handleToggleVoiceEdit}
              onRecordSubmitted={handleRecordSubmitted}
            />
          </div>
        </div>

        <StorySections
          onStartSpeaking={scrollToWorkspace}
          onRunDemo={handleRunDemo}
        />
      </main>

      <ApplicationsDrawer
        open={applicationsOpen}
        applications={applications}
        isDemoMode={hasDemoSession}
        isBusy={isBusy}
        onClose={() => setApplicationsOpen(false)}
        onOpenApplication={handleOpenApplication}
        onStartFollowUp={(app) => {
          void handleStartFollowUp(app);
        }}
        onDeleteApplication={handleDeleteApplication}
        onSimulateThirtyDays={handleSimulateThirtyDays}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
