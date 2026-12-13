import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FAST_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_GEMINI_MODEL = 'gemini-4-hydrogen';
const TRANSCRIBE_GEMINI_MODEL = 'gemini-3.5-transcribe';
const TTS_GEMINI_MODEL = 'gemini-3.8-flash-lite-tts';
const HARDCODED_DEFAULT_MODEL = FAST_GEMINI_MODEL;
const GEMINI_SERVER_TIMEOUT_MS = 22000;

const LEGACY_INVALID_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

function isValidGeminiModelName(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('your-') || trimmed.startsWith('MY_')) return false;
  if (LEGACY_INVALID_MODELS.has(trimmed)) return false;
  return /^[a-z0-9][a-z0-9._-]*$/i.test(trimmed) && trimmed.startsWith('gemini-');
}

const DEFAULT_GEMINI_MODEL = isValidGeminiModelName(process.env.GEMINI_MODEL)
  ? process.env.GEMINI_MODEL.trim()
  : HARDCODED_DEFAULT_MODEL;

function normalizeModelName(requested) {
  if (isValidGeminiModelName(requested)) {
    return requested.trim();
  }
  return DEFAULT_GEMINI_MODEL;
}

function extractGeminiErrorDetails(err) {
  const raw = err?.message || 'Gemini request failed';
  let message = raw;
  let code = err?.code || null;
  let status = Number(err?.status || err?.statusCode || 0);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) message = parsed.error.message;
    if (parsed?.error?.status) code = parsed.error.status;
    if (!status && parsed?.error?.code) status = Number(parsed.error.code);
  } catch {
    // Plain string error message
  }
  if (!status || status < 400 || status > 599) {
    status = code === 'GEMINI_TIMEOUT' ? 504 : 502;
  }
  return { status, code, message };
}

function extractGeminiErrorMessage(err) {
  return extractGeminiErrorDetails(err).message;
}

function withServerTimeout(promise, timeoutMs = GEMINI_SERVER_TIMEOUT_MS) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Gemini request timed out after ${Math.round(timeoutMs / 1000)}s`);
      err.status = 504;
      err.code = 'GEMINI_TIMEOUT';
      reject(err);
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

function withFastModelConfig(params) {
  const model = params.model || HARDCODED_DEFAULT_MODEL;
  if (/^gemini-4-/i.test(model)) {
    return {
      ...params,
      config: {
        ...(params.config || {}),
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
          ...(params.config?.thinkingConfig || {}),
        },
      },
    };
  }
  return params;
}

async function generateContentWithRetry(ai, params, explicitFallbackModel) {
  const primaryParams = withFastModelConfig(params);
  const fallbackModel =
    explicitFallbackModel ||
    (primaryParams.model === FAST_GEMINI_MODEL
      ? FALLBACK_GEMINI_MODEL
      : FAST_GEMINI_MODEL);

  try {
    return await withServerTimeout(ai.models.generateContent(primaryParams));
  } catch (err) {
    const details = extractGeminiErrorDetails(err);
    console.error('[api/gemini] primary call failed:', {
      model: primaryParams.model,
      status: details.status,
      code: details.code,
      message: details.message,
    });

    const isRetryable =
      details.status === 503 ||
      details.status === 429 ||
      details.status === 404 ||
      details.status === 504 ||
      details.status >= 500 ||
      details.message.includes('UNAVAILABLE');

    if (isRetryable && fallbackModel && primaryParams.model !== fallbackModel) {
      const fallbackParams = withFastModelConfig({
        ...params,
        model: fallbackModel,
      });
      console.error('[api/gemini] retrying with fallback model:', {
        fallbackModel,
      });
      return await withServerTimeout(ai.models.generateContent(fallbackParams));
    }
    throw err;
  }
}

function isKeySet(value) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.trim().startsWith('your-')
  );
}

function getBuiltInGeminiKey() {
  return isKeySet(process.env.GEMINI_API_KEY)
    ? process.env.GEMINI_API_KEY.trim()
    : null;
}

const DOC_TYPES = [
  'rti_application',
  'public_grievance',
  'pension_complaint',
  'ration_card_request',
  'land_record_correction',
  'police_complaint',
  'consumer_complaint',
  'bank_complaint',
  'scholarship_appeal',
  'wage_complaint',
  'health_service_complaint',
  'other_application',
];

const ARZI_THINK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply_to_user: {
      type: Type.STRING,
      description:
        'Warm, simple reply in the user language and script, asking at most two short essential questions. No markdown.',
    },
    reply_language: {
      type: Type.STRING,
      description: 'BCP-47 language tag for speechSynthesis, e.g. hi-IN, en-IN, ta-IN, bn-IN, te-IN, mr-IN.',
    },
    doc_type: {
      type: Type.STRING,
      enum: DOC_TYPES,
      description: 'Best matching Indian civic/government petition document type.',
    },
    authority: {
      type: Type.STRING,
      description: 'Target government office/designation, e.g. District Social Welfare Officer, Gopalganj.',
    },
    fields: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['label', 'value'],
      },
      description: 'Collected factual details (name, location, scheme ID, dates, issue summary).',
    },
    missing: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Short labels for essential details still missing before the letter is ready to sign.',
    },
    ready: {
      type: Type.BOOLEAN,
      description: 'True only when enough essential details exist to finalize and sign the letter.',
    },
    letter: {
      type: Type.STRING,
      description: 'Complete formal petition letter using [placeholders] for any unknown info.',
    },
    summary_spoken: {
      type: Type.STRING,
      description: 'Short spoken summary of the drafted letter in the user language so it can be read aloud.',
    },
  },
  required: [
    'reply_to_user',
    'reply_language',
    'doc_type',
    'authority',
    'fields',
    'missing',
    'ready',
    'letter',
    'summary_spoken',
  ],
};

const VOICE_EDIT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    replacement_text: {
      type: Type.STRING,
      description: 'Formal, grammatically seamless replacement text for the selected span in the letter language.',
    },
    change_summary: {
      type: Type.STRING,
      description: 'Very brief plain summary of the edit.',
    },
  },
  required: ['replacement_text', 'change_summary'],
};

const SYSTEM_INSTRUCTION_CACHE = new Map();
const MAX_PROMPT_CACHE_SIZE = 24;

function buildSystemInstruction(letterLanguage, todayDate) {
  const cacheKey = `${letterLanguage}:${todayDate}`;
  const cached = SYSTEM_INSTRUCTION_CACHE.get(cacheKey);
  if (cached) return cached;

  const targetLetterLang =
    letterLanguage === 'hi'
      ? 'Hindi (Devanagari script, formal official sarkari Hindi)'
      : letterLanguage === 'speaker'
        ? 'the same language and script the speaker is using'
        : 'English (formal Indian official petition style)';

  const instruction = `You are Arzi, a warm, patient voice petition writer for citizens in India (especially elderly pensioners, daily-wage workers, farmers, and widows with low literacy).

CRITICAL RULES:
1. Focus on understanding the citizen's speech, classifying the exact doc_type, and extracting clean factual fields. Ask ONLY ONE short, simple follow-up question at a time for the next missing essential detail (who, where, scheme/reference ID, dates, or what happened).
2. Reply in the user's language and script, warm and simple, using everyday words. NEVER use markdown, bullet lists, asterisks, or bold formatting in reply_to_user or summary_spoken.
3. NEVER ask for full bank account numbers, full debit/credit card numbers, full Aadhaar numbers, OTPs, or passwords. Ask only for a scheme ID, pension ID, ration card reference, or last 4 digits if needed.
4. NEVER invent facts. If a detail (such as mobile number, specific date, office address, or pin code) has not been provided, keep a clear bracketed placeholder like [Mobile number], [District], [Date], etc. The user's corrections ALWAYS win: if the user corrects an earlier value (e.g. "no, not July, it was June"), UPDATE that existing field in place instead of adding a duplicate field.
5. Draft only, NO legal advice. If the user describes a life-threatening emergency, crime in progress, medical crisis, or immediate danger, tell them to call 112 first in reply_to_user.
6. Letter format:
   - To, Designation, Office, District, State
   - Subject
   - Respected Sir/Madam,
   - Numbered facts with dates
   - What was already tried (visits to bank/office, dates/officials met)
   - A specific request / relief sought
   - Enclosures (if any)
   - Place: [Village/Town, District]
   - Date: ${todayDate}
   - Yours faithfully,
   - Name
   - Address
   - [Mobile number]
   - [Signature / Thumb impression]
   Write the letter in ${targetLetterLang}.
7. RTI rule: If doc_type is rti_application, address the Public Information Officer (PIO), explicitly cite Section 6(1) of the RTI Act 2005, list numbered information questions, include a "[Rs. 10 IPO / Court Fee Stamp]" fee placeholder, and note the BPL (Below Poverty Line) fee exemption under Section 7(5). If the citizen asks for an RTI follow-up or appeal after 30 days with no reply, draft a First Appeal under Section 19(1) of the RTI Act 2005 addressed to the First Appellate Authority (FAA), citing the original RTI date, PIO, lapse of the 30-day statutory period under Section 7(1), and requesting free-of-cost supply of information under Section 7(6).
8. Follow-up grievance rule: If the citizen asks for a 30-day follow-up or reminder on a previously submitted non-RTI grievance with no reply, address the reminder/escalation letter to the next higher supervising officer (for example District Magistrate / Collector above DSWO/BDO/SDM, Superintendent of Police above SHO, Regional Manager above Bank Branch Manager), clearly citing the original application date, original authority, and reference/scheme IDs, and requesting urgent intervention.
9. Keep fields concise and deduplicated (e.g., Name, Village, Block, District, Pension ID, Last Paid, Problem). Set ready=true ONLY when all essential required fields for that petition type are filled (even if [Mobile number] or [Signature / Thumb impression] placeholders remain).
10. summary_spoken must be a warm 2–4 sentence spoken summary of who the letter is addressed to and what it asks for, in the user's language, ready for text-to-speech.
11. Off-topic rule: If the citizen says something that is NOT a civic or government problem (for example asking for a joke, weather, poem, trivia, or general chat), politely reply in their spoken language that Arzi helps write formal petitions for issues like pension, ration card, land records, or RTI, and ask what problem they need help with. Do not invent a petition — leave letter empty and ready=false.`;

  if (SYSTEM_INSTRUCTION_CACHE.size >= MAX_PROMPT_CACHE_SIZE) {
    const oldestKey = SYSTEM_INSTRUCTION_CACHE.keys().next().value;
    if (oldestKey !== undefined) SYSTEM_INSTRUCTION_CACHE.delete(oldestKey);
  }
  SYSTEM_INSTRUCTION_CACHE.set(cacheKey, instruction);
  return instruction;
}

const GEMINI_CLIENT_CACHE = new Map();
const MAX_CLIENT_CACHE_SIZE = 16;

function getGeminiClient(apiKey) {
  let client = GEMINI_CLIENT_CACHE.get(apiKey);
  if (!client) {
    if (GEMINI_CLIENT_CACHE.size >= MAX_CLIENT_CACHE_SIZE) {
      const oldestKey = GEMINI_CLIENT_CACHE.keys().next().value;
      if (oldestKey !== undefined) GEMINI_CLIENT_CACHE.delete(oldestKey);
    }
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    GEMINI_CLIENT_CACHE.set(apiKey, client);
  }
  return client;
}

const GEMINI_TTS_CLIENT_CACHE = new Map();

function getGeminiTtsClient(apiKey) {
  let client = GEMINI_TTS_CLIENT_CACHE.get(apiKey);
  if (!client) {
    if (GEMINI_TTS_CLIENT_CACHE.size >= MAX_CLIENT_CACHE_SIZE) {
      const oldestKey = GEMINI_TTS_CLIENT_CACHE.keys().next().value;
      if (oldestKey !== undefined) GEMINI_TTS_CLIENT_CACHE.delete(oldestKey);
    }
    // speechMetadata and speechConfig require v1beta
    client = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    GEMINI_TTS_CLIENT_CACHE.set(apiKey, client);
  }
  return client;
}

const TTS_VOICE_PROFILES = {
  hi: {
    voiceName: 'Kore',
    style: 'Warm, clear, patient Indian Hindi speaker, gentle conversational pace easy for elderly citizens to understand',
  },
  en: {
    voiceName: 'Zephyr',
    style: 'Warm, polite, clear Indian English speaker, calm and unhurried conversational pace',
  },
  ta: {
    voiceName: 'Kore',
    style: 'Warm, respectful, clear Indian Tamil speaker, natural conversational pace',
  },
  bn: {
    voiceName: 'Zephyr',
    style: 'Warm, gentle, clear Indian Bengali speaker, natural conversational pace',
  },
  te: {
    voiceName: 'Kore',
    style: 'Warm, respectful, clear Indian Telugu speaker, natural conversational pace',
  },
  mr: {
    voiceName: 'Kore',
    style: 'Warm, polite, clear Indian Marathi speaker, natural conversational pace',
  },
};

function resolveTtsProfile(language) {
  const normalized =
    typeof language === 'string' ? language.trim().toLowerCase() : 'hi-in';
  const prefix = normalized.split(/[-_]/)[0] || 'hi';
  return (
    TTS_VOICE_PROFILES[prefix] || {
      voiceName: 'Kore',
      style: 'Warm, respectful, clear Indian speaker, calm and easy to understand',
    }
  );
}

const MEDIA_MIME_BY_EXT = new Map([
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
]);

let cachedAssetManifest = null;

function buildAssetManifest() {
  if (cachedAssetManifest) return cachedAssetManifest;

  const manifest = {};
  const assetRoots = [
    path.resolve(__dirname, 'public', 'assets'),
    path.resolve(__dirname, 'dist', 'assets'),
  ];

  const scanDir = (dirPath, urlPrefix) => {
    if (!fs.existsSync(dirPath)) return;
    let entries;
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('._') || entry.name === '.DS_Store') continue;
      const fullPath = path.join(dirPath, entry.name);
      const urlPath = `${urlPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        scanDir(fullPath, urlPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const mime = MEDIA_MIME_BY_EXT.get(ext);
        if (mime && !manifest[urlPath]) {
          manifest[urlPath] = mime;
        }
      }
    }
  };

  for (const root of assetRoots) {
    scanDir(root, '/assets');
  }

  cachedAssetManifest = manifest;
  return manifest;
}

const app = express();
app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'private, max-age=30');
  res.json({
    gemini: isKeySet(process.env.GEMINI_API_KEY),
    model: DEFAULT_GEMINI_MODEL,
  });
});

app.get('/api/assets-manifest', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  res.json({ assets: buildAssetManifest() });
});

app.get('/api/system-prompt', (_req, res) => {
  const todayDate = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({
    systemPrompt: buildSystemInstruction('en', todayDate),
  });
});

app.post('/api/gemini', async (req, res) => {
  const geminiKey = getBuiltInGeminiKey();

  if (!geminiKey) {
    return res.status(400).json({ error: 'key not set', key: 'GEMINI_API_KEY' });
  }

  const body = req.body || {};
  const modelName = normalizeModelName(body.model);

  const ai = getGeminiClient(geminiKey);

  try {
    if (body.mode === 'transcribe') {
      const { audio, languages, vocabularyHints } = body;
      if (typeof audio !== 'string' || audio.trim().length === 0) {
        return res.status(400).json({ error: 'audio (base64 WAV) is required' });
      }

      const langList = Array.isArray(languages) && languages.length > 0
        ? languages.join(', ')
        : 'Hindi, English';

      const cleanHints = Array.isArray(vocabularyHints)
        ? vocabularyHints
            .filter((item) => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim())
            .slice(0, 50)
        : [];

      const hintsClause =
        cleanHints.length > 0
          ? ` Vocabulary and spelling hints (spell these names, places, and civic terms accurately if spoken): ${cleanHints.join(', ')}.`
          : '';

      const response = await generateContentWithRetry(
        ai,
        {
          model: TRANSCRIBE_GEMINI_MODEL,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/wav',
                  data: audio,
                },
              },
              {
                text: `Transcribe this citizen's spoken audio accurately in the ACTUAL language and native script they spoke (even if it differs from the selected language ${langList} — for example Tamil in Tamil script, Bengali in Bengali script, Telugu in Telugu script, Marathi or Hindi in Devanagari, or English in Latin script). If the audio is silent or contains no speech, return an empty string. Clean up obvious hesitation fillers only if repeated, preserve self-corrections cleanly, and keep all names, villages, blocks, districts, and IDs verbatim.${hintsClause} Return ONLY the plain transcript text with no quotes or extra explanation.`,
              },
            ],
          },
        },
        modelName
      );

      return res.json({ text: (response.text || '').trim() });
    }

    if (body.mode === 'voice_edit') {
      const {
        spokenFix,
        beforeText = '',
        selectedText = '',
        afterText = '',
        letterLanguage = 'en',
        docType = 'public_grievance',
        authority = '',
      } = body;

      if (typeof spokenFix !== 'string' || spokenFix.trim().length === 0) {
        return res.status(400).json({ error: 'spokenFix is required' });
      }

      const prompt = `A citizen wants to update a highlighted part of their formal government letter (${docType} to ${authority || 'the concerned authority'}).
Target letter language setting: ${letterLanguage}.

Text immediately BEFORE selection:
"""
${String(beforeText).slice(-600)}
"""

Currently SELECTED text to replace:
"""
${String(selectedText)}
"""

Text immediately AFTER selection:
"""
${String(afterText).slice(0, 600)}
"""

Citizen's spoken correction:
"""
${spokenFix}
"""

Convert the citizen's spoken correction into formal petition phrasing in the exact same language and tone as the surrounding letter so it drops seamlessly in place of the selected text without duplicating adjacent words. Never invent facts.`;

      const response = await generateContentWithRetry(ai, {
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: VOICE_EDIT_SCHEMA,
        },
      });

      let parsed;
      try {
        parsed = JSON.parse((response.text || '{}').trim());
      } catch {
        return res.status(502).json({
          error: 'Model returned an invalid response while editing text. Please try again.',
        });
      }
      return res.json(parsed);
    }

    // Default mode: 'think'
    const {
      messages = [],
      letterLanguage = 'en',
      selectedLanguages = ['hi', 'en'],
      currentCase = null,
      todayDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    } = body;

    const historyText = Array.isArray(messages)
      ? messages
          .map((m) => `${m.role === 'assistant' ? 'Arzi' : 'Citizen'}: ${m.text}`)
          .join('\n')
      : '';

    const prompt = `Selected spoken languages: ${Array.isArray(selectedLanguages) ? selectedLanguages.join(', ') : 'hi, en'}
Current case state: ${currentCase ? JSON.stringify(currentCase) : 'None yet'}

Conversation so far:
${historyText}

Analyze the citizen's latest message, update the petition case state and draft letter, and respond in JSON matching the schema.`;

    const response = await generateContentWithRetry(ai, {
      model: modelName,
      contents: prompt,
      config: {
        systemInstruction: buildSystemInstruction(letterLanguage, todayDate),
        responseMimeType: 'application/json',
        responseSchema: ARZI_THINK_SCHEMA,
      },
    });

    let parsed;
    try {
      parsed = JSON.parse((response.text || '{}').trim());
    } catch {
      return res.status(502).json({
        error: 'Model returned an invalid response. Please try again.',
      });
    }
    return res.json(parsed);
  } catch (err) {
    const details = extractGeminiErrorDetails(err);
    console.error('[api/gemini] proxy error:', {
      mode: body.mode || 'think',
      model: modelName,
      status: details.status,
      code: details.code,
      message: details.message,
    });
    return res.status(details.status).json({
      error: details.message,
      code: details.code || 'GEMINI_ERROR',
      model: modelName,
    });
  }
});

const MAX_TTS_TEXT_CHARS = 4000;

app.post('/api/tts', async (req, res) => {
  const geminiKey = getBuiltInGeminiKey();

  if (!geminiKey) {
    return res.status(400).json({ error: 'key not set', key: 'GEMINI_API_KEY' });
  }

  const body = req.body || {};
  const rawText = typeof body.text === 'string' ? body.text.trim() : '';
  if (!rawText) {
    return res.status(400).json({ error: 'text is required' });
  }

  const text = rawText.slice(0, MAX_TTS_TEXT_CHARS);
  const language =
    typeof body.language === 'string' && body.language.trim()
      ? body.language.trim().slice(0, 24)
      : 'hi-IN';

  const profile = resolveTtsProfile(language);
  const ttsAi = getGeminiTtsClient(geminiKey);

  try {
    const response = await ttsAi.models.generateContent({
      model: TTS_GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: profile.style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: profile.voiceName },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({ error: 'TTS returned no audio' });
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-TTS-Model', TTS_GEMINI_MODEL);
    res.setHeader('X-TTS-Voice', profile.voiceName);
    return res.status(200).send(wavBuffer);
  } catch (err) {
    const cleanMessage = extractGeminiErrorMessage(err);
    console.error('Gemini TTS error:', cleanMessage);
    return res.status(err?.status || 500).json({
      error: cleanMessage,
    });
  }
});

async function startServer() {
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production';

  let mountedVite = false;
  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR !== 'true',
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      mountedVite = true;
    } catch {
      mountedVite = false;
    }
  }

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  if (!mountedVite) {
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          etag: true,
          lastModified: true,
          setHeaders: (res, filePath) => {
            if (
              filePath.endsWith('.html') ||
              filePath.endsWith(`${path.sep}sw.js`) ||
              filePath.endsWith('.webmanifest')
            ) {
              res.setHeader('Cache-Control', 'no-cache');
            } else if (/[-_][a-f0-9]{8,}\.(js|css|webp|mp4|png|jpg)$/i.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=86400');
            }
          },
        })
      );
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res
          .status(503)
          .send('Build output /dist not found. Run npm run build first.');
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Arzi server running on http://${HOST}:${PORT}`);
  });
}

startServer();
