# Built by Voice with Wispr Flow

Wispr Flow is designed as a system-wide voice dictation layer across Mac, Windows, iPhone, and Android — not a server-side API. Arzi does not call any Wispr API or require a `WISPR_API_KEY`. Instead, Wispr Flow powers **how Arzi was built** and **how helpers operate Arzi hands-free**.

---

## 1. How we built Arzi by voice

The entire Arzi product was created by speaking to our engineering tools with Wispr Flow instead of typing:

- **Prompts and system instructions:** Arzi's civic safety rules, RTI Act Section 6(1) guidelines, and standard Indian application formatting instructions were dictated in mixed English, Hindi, and Tamil.
- **Code and UI iteration:** Component refactors, accessibility fixes, and copy edits were spoken directly into our coding tools via Flow.
- **Product inspiration:** Flow's signature strengths — removing hesitation fillers, preserving mid-sentence self-corrections, and spelling local names accurately — inspired Arzi's own voice-first petition loop.

---

## 2. Flow-ready experience for helpers

Common Service Centre (CSC) operators, rural volunteers, and family members who already have Wispr Flow installed on **Mac, Windows, iPhone, or Android** can run Arzi end-to-end with Flow dictation:

1. **Auto-focusing Flow-ready input (`ConversationPanel.tsx`):** After every Arzi reply, focus automatically returns to the large, auto-growing **"Speak with Wispr Flow, or type"** textarea. Hold your Flow shortcut, speak naturally, and press `Enter` to send (`Shift+Enter` adds a new line).
2. **Editable finished letters (`LetterCard.tsx`):** As soon as a case reaches `READY TO SIGN`, the formal letter opens as an editable textarea so helpers can click anywhere and dictate edits with Wispr Flow.
3. **Automatic history sync (`App.tsx`):** Edits made by typing or Flow dictation are debounced for `1.5 s`, logged in chat as `"✏️ Letter updated"`, and appended to the conversation history sent to Gemini so subsequent turns keep every manual or dictated change.

---

## 3. Built-in speech for citizens without Flow

Citizens on affordable phones who do not have Wispr Flow installed simply tap Arzi's big red microphone button:

1. **Primary (`Speech: Gemini`):** Browser audio is resampled to 16 kHz mono 16-bit PCM WAV (`src/utils/audio.ts` + `src/utils/wav.js`) and transcribed via `POST /api/gemini` (`mode: "transcribe"`, `gemini-3.5-transcribe`), enriched with the case card's **"Names Arzi will spell right"** vocabulary hints (`buildDictionaryContext` in `src/utils/speech.ts`).
2. **Fallback (`Speech: Browser`):** When `GEMINI_API_KEY` is unset (or when `Browser SpeechRecognition` is selected in Settings), Arzi falls back cleanly to the browser's built-in `SpeechRecognition` API.
