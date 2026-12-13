# AGENTS.md

Operating instructions for AI coding agents (Claude Code, Codex, Cursor, AI Studio, GitHub Copilot) working on **Arzi**.

---

## 1. What Arzi is

**Arzi** ("बोलिए, अर्ज़ी हम लिखेंगे · Speak it. We'll write it.") is a voice-first civic petition writer for citizens in India who can explain a public infrastructure or welfare problem out loud, but cannot read or write a formal government application. Voice is the product, not a secondary feature: every step—describing the issue, answering follow-ups, hearing the letter read back, and fixing errors—works by voice without requiring a keyboard.

---

## 2. Hard rules

1. **`docker compose up --build` must work with no `.env` file and no keys** on port `3000`, serving the main screen at `http://localhost:3000`.
2. **Missing keys must never crash anything.** Missing or `your-*` keys return HTTP `400 { "error": "key not set", "key": "GEMINI_API_KEY" }`, the UI displays a single friendly Gemini key notice, and **▶ Demo** still runs end-to-end.
3. **Never commit real keys.** `.env.example` must only contain `your-*` placeholders. `.env` must remain in `.gitignore` and `.dockerignore`.
4. **API keys never reach the browser.** Keep `GEMINI_API_KEY` strictly inside `server.js`. Never introduce `VITE_*` secret keys, `process.env` reads in `src/`, or `define` blocks in `vite.config.ts`.
5. **Voice-first UX.** No workflow step may require typing or reading. Keep touch targets large (`min-h-[44px]` / `48px`+) and copy minimal.
6. **Keep the demo honest.** `src/data/demoScript.ts` is scripted for offline showcase and must clearly show filler removal (`[उम्म]`, `[तीन महीने से… नहीं नहीं,]`) and reach `READY TO SIGN`.
7. **Avoid new dependencies.** Only add npm packages when strictly required; keep `test/server.test.js` zero-dependency using `node:test` and `node:assert`.

---

## 3. Repo map

| Area | File | Key symbols / responsibility |
| --- | --- | --- |
| Backend proxy & static server | `server.js` | `isKeySet`, `resolveKey`, `buildSystemInstruction`, `ARZI_THINK_SCHEMA`, `VOICE_EDIT_SCHEMA`, `GET /api/health` (`{ gemini, model }`), `GET /api/assets-manifest`, `GET /api/system-prompt`, `POST /api/gemini` (`transcribe`, `think`, `voice_edit`) |
| App state & orchestration | `src/App.tsx` | `handleToggleMic`, `transcribeRecordedAudio`, `callGeminiTranscribe`, `runGeminiThink`, `applyVoiceEdit`, `handleManualLetterChange`, `handleToggleVoiceEdit`, `handleRunDemo`, `handleNewArzi`, `loadSettings`, `saveSettings`, `resetHealthCache` |
| WAV encoder (shared JS) | `src/utils/wav.js` | `encodePcm16Wav` (16-bit mono PCM RIFF/WAVE; imported by both `audio.ts` and `test/server.test.js`) |
| Audio capture & resampling | `src/utils/audio.ts` | `startMicRecording`, `blobTo16kMonoWavBase64` (`MediaRecorder` → `AudioContext.decodeAudioData` → `OfflineAudioContext` 16 kHz mono) |
| Speech hints, TTS & fallback | `src/utils/speech.ts` | `CORE_DICTIONARY_TERMS`, `buildDictionaryContext`, `speakText`, `stopSpeaking`, `isBrowserSpeechRecognitionSupported`, `runBrowserSpeechRecognition` |
| Offline demo script | `src/data/demoScript.ts` | `DEMO_RAW_SEGMENTS`, `DEMO_CLEAN_TURN_1`, `DEMO_ARZI_QUESTION`, `DEMO_USER_ANSWER`, `DEMO_ARZI_FINAL_REPLY`, `DEMO_CASE_PARTIAL`, `DEMO_CASE_READY` |
| Shared TypeScript types | `src/types.ts` | `DocType`, `DOC_TYPE_LABELS`, `LANGUAGE_OPTIONS`, `LANGUAGE_OPTIONS_BY_CODE`, `CaseState`, `ChatMessage`, `AppSettings`, `HealthStatus`, `LetterSelection` |
| UI components | `src/components/Header.tsx` | Title, tagline, `Speech: Gemini` / `Speech: Browser` pill, `▶ Demo` / `New arzi` / `Settings` buttons, single Gemini key notice |
| | `src/components/ConversationPanel.tsx` | Multi-select language chips, chat bubbles, demo filler strike/fade, big red mic button, auto-growing Flow-ready textarea (`#flow-input`) with auto-focus after Arzi replies |
| | `src/components/CaseCard.tsx` | Document type, `To:` authority, rotated `DRAFT` / `READY TO SIGN` stamp, fields, missing chips, `"Names Arzi will spell right"` strip |
| | `src/components/LetterCard.tsx` | Editable ready letter (for typing or Flow dictation) & Paper view toggle, interactive `[placeholder]` highlights, `🎙 Fix selected text by voice`, `🔊 Read it to me`, `Download PDF`, `Share on WhatsApp`, `Copy text` |
| | `src/components/ShowcaseSections.tsx` | Hero, How it works, Why voice & CSC impact, `"Built by voice with Wispr Flow."` two-column section |
| | `src/components/SettingsModal.tsx` | Speech engine (`Auto`, `Gemini`, `Browser`), letter language, speak replies toggle, Gemini model, optional local Gemini test key |
| | `src/components/SelfTestRunner.tsx` | Hidden 12-check diagnostic suite mounted only at `/?selftest=1` via `src/main.tsx` |
| Automated tests | `test/server.test.js` | `node:test` smoke tests for clean env, `your-*` keys, `/api/health`, `/api/assets-manifest`, 404s, WAV encoder, compose/gitignore checks |

---

## 4. Commands

```bash
# Run full containerized app (no .env needed)
docker compose up --build

# Build frontend and start Express server locally
npm run build && npm start

# Run dev server (Express + Vite middleware on port 3000)
npm run dev

# Build and run Node unit + smoke tests (ensure no .env exists in root)
npm test

# TypeScript check
npm run lint

# Re-render Mermaid diagrams to SVG/PNG if docs/diagrams/*.mmd changes
npx @mermaid-js/mermaid-cli -i docs/diagrams/user-flow.mmd -o docs/diagrams/user-flow.png
```

---

## 5. How the core loop works

1. **Record (or dictate with Flow)**:
   - Tapping the big red mic captures audio via `startMicRecording()` → `blobTo16kMonoWavBase64()` (`16 kHz` mono 16-bit PCM WAV via `encodePcm16Wav()`), or falls back to `runBrowserSpeechRecognition()` when Gemini is unavailable or Browser speech is selected.
   - Helpers with Wispr Flow installed can also dictate directly into the auto-focusing `"Speak with Wispr Flow, or type"` textarea (`Enter` sends, `Shift+Enter` adds a newline).
2. **Transcribe**: `transcribeRecordedAudio()` calls `callGeminiTranscribe()` (`POST /api/gemini`, `mode: "transcribe"`, model `gemini-3.5-transcribe`), passing `vocabularyHints` built from `"Names Arzi will spell right"` (`buildDictionaryContext`).
3. **Think**: `runGeminiThink()` sends conversation turns, current `CaseState`, `letterLanguage`, and `todayDate` to `POST /api/gemini` (`mode: "think"`, default `gemini-4-hydrogen`), which invokes Gemini with `responseMimeType: "application/json"` and `ARZI_THINK_SCHEMA`.
4. **Render & Edit**: `CaseCard` updates authority, collected fields, missing chips, `"Names Arzi will spell right"`, and `DRAFT` / `READY TO SIGN` stamp. When `ready` becomes `true`, `LetterCard` opens in editable mode so the letter can be edited directly by keyboard or Wispr Flow; manual edits are debounced (`1.5 s`), logged as `"✏️ Letter updated"`, and synced into conversation history via `handleManualLetterChange()`.
5. **Speak**: `speakIfEnabled()` calls `speakText(reply_to_user, reply_language)` via `window.speechSynthesis`.
6. **Voice-edit**: Highlighting text (or tapping a `[placeholder]` in Paper view) and tapping **🎙 Fix selected text by voice** triggers `handleToggleVoiceEdit()`, transcribing via Gemini (or browser speech), refining formal tone via `/api/gemini` (`mode: "voice_edit"`), splicing ONLY the selection, and logging `"✏️ old → new"` into chat history.

---

## 6. Speech & Wispr Flow rules

- **No Wispr API integration**: Wispr Flow is a system-wide OS dictation tool, not a backend API. Never add `/api/wispr`, `WISPR_API_KEY`, or `x-wispr-key`.
- **Arzi's built-in mic**: Always send **16 kHz mono 16-bit PCM WAV** base64 plus `vocabularyHints` (11 core civic terms + collected non-date short names/places/IDs) to `POST /api/gemini` (`mode: "transcribe"` → `gemini-3.5-transcribe`), with fallback to browser `SpeechRecognition`.
- **Flow-ready fields**: Keep the `"Speak with Wispr Flow, or type"` textarea auto-growing and auto-focused after Arzi replies, and keep the finished letter directly editable with 1.5 s debounced history sync.

---

## 7. AI behaviour rules (never weaken)

Inside `buildSystemInstruction()` in `server.js`:
- Ask at most **two short questions** per turn, only for essentials.
- Reply in the user's language and script, warm and simple, with **no markdown**.
- **Never** ask for full bank account numbers, card numbers, full Aadhaar numbers, OTPs, or passwords.
- **Never** invent facts; use `[placeholders]`. User corrections always win.
- Draft only, **no legal advice**.
- If the user describes an emergency, instruct them to **call 112 first**.
- Standard Indian petition format (`To`, `Subject`, `Respected Sir/Madam`, numbered facts, prior attempts, relief sought, `Enclosures`, `Place`, `Date`, `Yours faithfully`, `[Mobile number]`, `[Signature / Thumb impression]`).
- RTI petitions: address the Public Information Officer, cite **Section 6(1) of the RTI Act 2005**, list numbered questions, include a fee placeholder, and note the BPL exemption.

If `ARZI_THINK_SCHEMA` changes, update `src/types.ts`, `CaseCard.tsx`, `src/data/demoScript.ts`, `src/components/SelfTestRunner.tsx`, and `test/server.test.js` together.

---

## 8. UI conventions

- Palette: warm paper `#f6f1e7` (with subtle dot grid), crisp card `#fffdf8`, deep indigo ink `#1d2a4d`, rubber-stamp red `#b3261e`, ready-to-sign green `#166534`.
- Typography: `Space Grotesk` headings, `Noto Sans Devanagari` / `Tamil` / `Bengali` / `Telugu` body, `Noto Serif` / `Noto Serif Devanagari` letter.
- Huge touch targets (`min-h-[44px]` / `48px`+, `96px` round mic button); test at `375px` mobile width with zero horizontal scroll.
- Wrap all `localStorage` calls (`loadSettings`, `saveSettings`) in `try/catch`.

---

## 9. Definition of done

- [ ] `npm test` passes cleanly (with no `.env` present).
- [ ] `npm run lint` (`tsc --noEmit`) passes with zero errors.
- [ ] Fresh-clone `docker compose up --build` with no `.env` shows the main screen at `http://localhost:3000` and **▶ Demo** reaches `READY TO SIGN`.
- [ ] No real keys in git (`git grep -nE "AIza|sk-|Bearer [A-Za-z0-9]"` returns nothing).
- [ ] Any new environment variable is added to `.env.example` and the `README.md` env table.
- [ ] Voice-only flow (speak → ask → letter → read aloud → voice-edit → PDF/WhatsApp) works without typing.
- [ ] `docs/` and Mermaid diagrams match actual file and function names.

---

## 10. Don'ts

- Do not add user logins, databases, or third-party analytics.
- Do not add `/api/wispr` or `WISPR_API_KEY`.
- Do not add heavy CSS/UI component frameworks for cosmetic styling.
- Do not change port `3000`, the `docker-compose.yml` service shape, or the `400 { error: "key not set" }` contract.
- Do not log incoming audio payloads, transcripts, or API keys on the server.
- Do not add copyrighted logos or photos of real people.

---

## 11. Hackathon submission checklist

- [ ] GitHub repository is **public** (and remains public through judging / Round 3).
- [ ] Demo video on **YouTube** (public or unlisted), `<= 3:00` runtime (no Vimeo or Google Drive links).
- [ ] Pitch deck PDF `<= 30` pages and `<= 10 MB` covering: problem & solution, target users & population size, key dependencies & fallback/cost plan, and launch plan.
- [ ] Optional live URL added to `README.md` if deployed.
- [ ] Have a teammate run `docker compose up --build` from a fresh clone before submitting.
