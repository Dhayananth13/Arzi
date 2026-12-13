import { CaseField, LANGUAGE_OPTIONS_BY_CODE, LanguageCode } from '../types';

export const CORE_DICTIONARY_TERMS = [
  'RTI',
  'PIO',
  'BDO',
  'SDM',
  'Tehsildar',
  'Collector',
  'Gram Panchayat',
  'Aadhaar',
  'MGNREGA',
  'PM-KISAN',
  'CPGRAMS',
];

const DATE_OR_TIME_REGEX =
  /(\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{4}|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|months?|years?|days?|since)\b|^\d+$)/i;

const EXCLUDED_FIELD_LABEL_REGEX =
  /date|since|last|period|month|problem|issue|summary/i;

export function buildDictionaryContext(
  fields: CaseField[],
  authority: string
): string[] {
  const terms = new Set<string>(CORE_DICTIONARY_TERMS);

  const addCandidate = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    // Skip sentences (more than 4 words or > 38 chars) and dates
    const words = clean.split(/\s+/);
    if (words.length > 4 || clean.length > 38) return;
    if (DATE_OR_TIME_REGEX.test(clean)) return;
    if (/^\[.*\]$/.test(clean)) return;
    terms.add(clean);
  };

  for (const field of fields) {
    if (EXCLUDED_FIELD_LABEL_REGEX.test(field.label)) {
      continue;
    }

    // Split multi-part names/locations by comma if helpful
    const parts = field.value.split(/[,/]+/);
    for (const part of parts) {
      addCandidate(part);
    }
  }

  if (authority) {
    authority.split(/[,]+/).forEach((part) => addCandidate(part));
  }

  return Array.from(terms);
}

export function extractUserName(fields: CaseField[]): {
  firstName?: string;
  lastName?: string;
} {
  const nameField = fields.find((f) => {
    const label = f.label.trim().toLowerCase();
    if (
      /father|mother|husband|wife|spouse|village|block|district|state|office|bank|scheme|department|authority/i.test(
        label
      )
    ) {
      return false;
    }
    return /\b(name|applicant|citizen|petitioner|नाम)\b/i.test(label);
  });
  if (!nameField || !nameField.value.trim()) return {};

  const parts = nameField.value.trim().split(/\s+/);
  if (parts.length === 0) return {};
  if (parts.length === 1) return { firstName: parts[0] };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

interface VoiceIndex {
  exact: Map<string, SpeechSynthesisVoice>;
  byPrefix: Map<string, SpeechSynthesisVoice>;
}

let cachedVoiceIndex: VoiceIndex | null = null;
let voicesListenerAttached = false;

function getVoiceIndex(): VoiceIndex {
  if (cachedVoiceIndex && cachedVoiceIndex.exact.size > 0) {
    return cachedVoiceIndex;
  }

  const exact = new Map<string, SpeechSynthesisVoice>();
  const byPrefix = new Map<string, SpeechSynthesisVoice>();

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (!voicesListenerAttached) {
      voicesListenerAttached = true;
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        cachedVoiceIndex = null;
      });
    }
    const voices = window.speechSynthesis.getVoices();
    for (const voice of voices) {
      const fullTag = voice.lang.toLowerCase();
      if (!exact.has(fullTag)) exact.set(fullTag, voice);
      const prefix = fullTag.split('-')[0];
      if (prefix && !byPrefix.has(prefix)) byPrefix.set(prefix, voice);
    }
  }

  cachedVoiceIndex = { exact, byPrefix };
  return cachedVoiceIndex;
}

export function speakText(
  text: string,
  lang = 'hi-IN',
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.95;

    const voiceIndex = getVoiceIndex();
    const lowerLang = lang.toLowerCase();
    const langPrefix = lowerLang.split('-')[0];
    const matchedVoice =
      voiceIndex.exact.get(lowerLang) || voiceIndex.byPrefix.get(langPrefix);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

const MAX_TTS_CACHE_ENTRIES = 40;
const ttsAudioCache = new Map<string, string>();
const ttsInFlight = new Map<string, Promise<string | null>>();

let activePlaybackId = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeTtsAbort: AbortController | null = null;

function setCachedTtsUrl(key: string, objectUrl: string) {
  if (ttsAudioCache.has(key)) {
    const prev = ttsAudioCache.get(key);
    ttsAudioCache.delete(key);
    if (prev && prev !== objectUrl) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // Ignore revoke errors
      }
    }
  } else if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestUrl = ttsAudioCache.get(oldestKey);
      ttsAudioCache.delete(oldestKey);
      if (oldestUrl) {
        try {
          URL.revokeObjectURL(oldestUrl);
        } catch {
          // Ignore revoke errors
        }
      }
    }
  }
  ttsAudioCache.set(key, objectUrl);
}

export function stopSpeaking() {
  activePlaybackId += 1;

  if (activeTtsAbort) {
    try {
      activeTtsAbort.abort();
    } catch {
      // Ignore abort errors
    }
    activeTtsAbort = null;
  }

  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore audio pause errors
    }
    activeAudioEl = null;
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

export interface SpeakWithGeminiOptions {
  text: string;
  lang?: string;
  cacheKey?: string;
  useGemini: boolean;
  headers?: Record<string, string>;
  onEnd?: () => void;
}

async function fetchGeminiTtsAudioUrl(
  cacheKey: string,
  text: string,
  lang: string,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<string | null> {
  const cached = ttsAudioCache.get(cacheKey);
  if (cached) return cached;

  const existingPromise = ttsInFlight.get(cacheKey);
  if (existingPromise) return existingPromise;

  const requestPromise = (async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({ text, language: lang }),
        signal,
      });

      if (!res.ok) return null;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('audio/')) return null;

      const blob = await res.blob();
      if (!blob || blob.size === 0) return null;

      const objectUrl = URL.createObjectURL(blob);
      setCachedTtsUrl(cacheKey, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      ttsInFlight.delete(cacheKey);
    }
  })();

  ttsInFlight.set(cacheKey, requestPromise);
  return requestPromise;
}

export function speakWithGemini({
  text,
  lang = 'hi-IN',
  cacheKey,
  useGemini,
  headers = {},
  onEnd,
}: SpeakWithGeminiOptions): void {
  const cleanText = text.trim();
  stopSpeaking();

  if (!cleanText || typeof window === 'undefined') {
    onEnd?.();
    return;
  }

  const playbackId = activePlaybackId;

  const finishIfCurrent = () => {
    if (playbackId === activePlaybackId) {
      onEnd?.();
    }
  };

  const fallbackToBrowser = () => {
    if (playbackId !== activePlaybackId) return;
    speakText(cleanText, lang, finishIfCurrent);
  };

  if (!useGemini || typeof Audio === 'undefined') {
    fallbackToBrowser();
    return;
  }

  const resolvedKey = `${cacheKey ? `${cacheKey}::` : ''}${lang.toLowerCase()}::${cleanText}`;
  const controller = new AbortController();
  activeTtsAbort = controller;

  void fetchGeminiTtsAudioUrl(
    resolvedKey,
    cleanText,
    lang,
    headers,
    controller.signal
  ).then((audioUrl) => {
    if (playbackId !== activePlaybackId) return;
    if (activeTtsAbort === controller) {
      activeTtsAbort = null;
    }

    if (!audioUrl) {
      fallbackToBrowser();
      return;
    }

    try {
      const audio = new Audio(audioUrl);
      activeAudioEl = audio;

      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        finishIfCurrent();
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        fallbackToBrowser();
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (activeAudioEl === audio) activeAudioEl = null;
          fallbackToBrowser();
        });
      }
    } catch {
      fallbackToBrowser();
    }
  });
}

interface BrowserRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isBrowserSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserRecognitionInstance;
    webkitSpeechRecognition?: new () => BrowserRecognitionInstance;
  };
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function runBrowserSpeechRecognition(
  selectedLanguages: LanguageCode[]
): { stop: () => void; resultPromise: Promise<string> } {
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserRecognitionInstance;
    webkitSpeechRecognition?: new () => BrowserRecognitionInstance;
  };
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!Ctor) {
    return {
      stop: () => undefined,
      resultPromise: Promise.reject(new Error('Browser speech recognition not supported')),
    };
  }

  const recognition = new Ctor();
  const primaryLang =
    LANGUAGE_OPTIONS_BY_CODE.get(selectedLanguages[0])?.bcp47 || 'hi-IN';

  recognition.lang = primaryLang;
  recognition.interimResults = false;
  recognition.continuous = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';
  let settled = false;

  const resultPromise = new Promise<string>((resolve, reject) => {
    recognition.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const item = event.results[i]?.[0]?.transcript;
        if (item) parts.push(item);
      }
      finalTranscript = parts.join(' ').trim();
    };

    recognition.onerror = (event) => {
      if (!settled) {
        settled = true;
        reject(new Error(event.error || 'Speech recognition failed'));
      }
    };

    recognition.onend = () => {
      if (!settled) {
        settled = true;
        if (finalTranscript) {
          resolve(finalTranscript);
        } else {
          reject(new Error('No speech detected'));
        }
      }
    };

    try {
      recognition.start();
    } catch (err) {
      settled = true;
      reject(err instanceof Error ? err : new Error('Unable to start speech recognition'));
    }
  });

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    },
    resultPromise,
  };
}
