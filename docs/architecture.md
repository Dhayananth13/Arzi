# Architecture

## Contents

1. [User flow](#1-user-flow)
2. [System architecture](#2-system-architecture)
3. [Conversation sequence](#3-conversation-sequence)
4. [Voice-edit & manual edit sequence](#4-voice-edit--manual-edit-sequence)
5. [Engine fallback](#5-engine-fallback)
6. [Components](#6-components)
7. [Design decisions](#7-design-decisions)

---

## 1. User flow

```mermaid
flowchart TD
    A(["Citizen has a problem<br/>pension stopped · ration card wrong · RTI"]) --> B["Taps the big mic or dictates<br/>with Wispr Flow in their language"]
    B --> C["Gemini transcription (or browser speech)<br/>cleans fillers · keeps self-corrections<br/>uses local name & scheme hints"]
    C --> D["Gemini reads the conversation<br/>picks document type and authority"]
    D --> E{"All essentials known?"}
    E -- No --> F["Arzi asks 1–2 short questions<br/>spoken in the user's language"]
    F --> B
    E -- Yes --> G["Formal application drafted<br/>editable standard Indian format"]
    G --> H["Summary read aloud<br/>in the user's language"]
    H --> I{"Anything wrong?"}
    I -- Yes --> J["Fix selected text by voice<br/>or edit directly with Wispr Flow"]
    J --> H
    I -- No --> K(["Download PDF to sign<br/>or share on WhatsApp"])
    classDef voice fill:#b3261e,color:#fff,stroke:#7d1a15
    classDef ai fill:#1d2a4d,color:#fff,stroke:#1d2a4d
    classDef out fill:#2f6b3a,color:#fff,stroke:#2f6b3a
    class B,F,J voice
    class C,D,G ai
    class K out
```

---

## 2. System architecture

<p align="center"><img src="diagrams/architecture.svg" width="900" alt="Arzi architecture: React app with Flow-ready fields, Node server holding GEMINI_API_KEY, and Gemini transcription plus letter drafting" /></p>

```mermaid
flowchart LR
    subgraph Browser["Browser · React app (src/App.tsx)"]
        UI["ConversationPanel · CaseCard · LetterCard<br/>Flow-ready textarea + editable ready letter"]
        FLOW["Optional: Wispr Flow<br/>system-wide dictation by helpers"]
        REC["startMicRecording + encodePcm16Wav<br/>MediaRecorder → 16 kHz mono WAV"]
        TTS["speakText<br/>speechSynthesis in reply_language"]
        DEMO["▶ Demo mode<br/>src/data/demoScript.ts · no keys"]
    end
    subgraph Server["Node server · server.js · port 3000"]
        H["GET /api/health<br/>{ gemini, model }"]
        G["POST /api/gemini<br/>transcribe · think · voice_edit"]
        ENV[(".env GEMINI_API_KEY<br/>never sent to the browser")]
    end
    GEM["Gemini API<br/>gemini-3.5-transcribe +<br/>gemini-4-hydrogen JSON case & letter"]
    FLOW -. dictates into fields .-> UI
    REC --> G --> GEM
    UI --> G
    GEM -. transcript / case JSON .-> UI
    UI --> H
    ENV -.-> G
    UI --> TTS
```

---

## 3. Conversation sequence

```mermaid
sequenceDiagram
    autonumber
    actor U as Citizen / Helper
    participant A as Arzi (browser)
    participant S as server.js
    participant G as Gemini
    U->>A: Taps mic and speaks (or dictates with Wispr Flow)
    A->>A: Encode 16 kHz mono WAV + collect vocabularyHints
    A->>S: POST /api/gemini {mode: "transcribe", audio, languages, vocabularyHints}
    S->>G: gemini-3.5-transcribe (x-goog-api-key)
    G-->>S: {text}
    S-->>A: Clean transcript
    A->>S: POST /api/gemini {mode: "think", messages, currentCase}
    S->>G: gemini-4-hydrogen (responseSchema)
    G-->>S: {reply_to_user, doc_type, fields, missing, ready, letter}
    S-->>A: Case JSON
    A->>A: Update CaseCard, editable LetterCard, auto-focus Flow box
    A-->>U: Speaks reply in the user's language
```

---

## 4. Voice-edit & manual edit sequence

```mermaid
sequenceDiagram
    actor U as Citizen / Helper
    participant L as LetterCard
    participant S as server.js
    participant G as Gemini
    alt Fix selected text by voice
        U->>L: Highlights "[Mobile number]" & speaks fix
        L->>S: POST /api/gemini {mode: "transcribe", audio, vocabularyHints}
        S->>G: gemini-3.5-transcribe
        G-->>L: Spoken correction text
        L->>S: POST /api/gemini {mode: "voice_edit", beforeText, selectedText, afterText, spokenFix}
        S->>G: Fit to the letter's language and formal tone
        G-->>L: Replacement text
        L->>L: Replace only the selection
        L-->>U: ✏️ old → new
    else Direct edit or Wispr Flow dictation
        U->>L: Edits ready letter directly (keyboard or Wispr Flow)
        Note over L: Debounce 1.5 s
        L->>L: Sync updated letter text into conversation history
        L-->>U: ✏️ Letter updated
    end
```

---

## 5. Engine fallback

```mermaid
flowchart TD
    S["User taps Arzi's mic"] --> Q1{"GEMINI_API_KEY set?"}
    Q1 -- Yes --> G["Gemini audio transcription<br/>(gemini-3.5-transcribe + vocabularyHints)"]
    Q1 -- No --> B["Browser SpeechRecognition"]
    G --> T["Clean text"]
    B --> T
    F["Helper with Wispr Flow<br/>(Mac · Windows · iPhone · Android)"] -. dictates directly .-> T
    T --> Q2{"GEMINI_API_KEY set?"}
    Q2 -- Yes --> C["Live conversation and letter<br/>(gemini-4-hydrogen)"]
    Q2 -- No --> K["Shows 'Gemini key not set'<br/>▶ Demo still works offline"]
```

---

## 6. Components

| Component | File | Responsibility |
| --- | --- | --- |
| Express API & static server | `server.js` | Serves `/dist` (or Vite middleware in dev), proxies `/api/gemini` (`transcribe`, `think`, `voice_edit`), exposes `/api/health` (`{ gemini, model }`), `/api/assets-manifest`, and `/api/system-prompt`. |
| App controller | `src/App.tsx` | Manages conversation state, Gemini transcription + browser fallback, structured petition drafting, voice-editing, 1.5 s debounced manual letter sync, TTS playback, Settings, and `▶ Demo`. |
| Audio capture & resampling | `src/utils/audio.ts` | Records via `MediaRecorder`, decodes audio, and resamples to 16 kHz mono via `OfflineAudioContext`. |
| PCM WAV encoder | `src/utils/wav.js` | Encodes mono Float32 samples into 16-bit PCM RIFF/WAVE bytes; shared with `test/server.test.js`. |
| Speech hints & fallback | `src/utils/speech.ts` | Builds `vocabularyHints` (`buildDictionaryContext`), wraps indexed `speechSynthesis`, and runs browser `SpeechRecognition`. |
| Header & key banner | `src/components/Header.tsx` | Brand wordmark, tagline, `Speech: Gemini` / `Speech: Browser` pill, `▶ Demo`, `New arzi`, `Settings`, and single Gemini key notice. |
| Conversation panel | `src/components/ConversationPanel.tsx` | Multi-select language chips, chat thread with demo filler fade and optimistic UI, big red mic button, and auto-growing Flow-ready textarea that auto-focuses after Arzi replies. |
| Case summary card | `src/components/CaseCard.tsx` | Displays document type, authority, collected fields, missing red chips, rotated `DRAFT`/`READY TO SIGN` stamp, and `"Names Arzi will spell right"` strip. |
| Letter paper & editor | `src/components/LetterCard.tsx` | Opens ready letters in editable mode (for typing or Flow dictation) with a Paper view toggle, clickable `[placeholders]`, inline voice-edit button, TTS reader, PDF print, WhatsApp share, and copy. |
| Settings dialog | `src/components/SettingsModal.tsx` | Configures speech engine (`Auto`, `Gemini`, `Browser`), letter language, TTS toggle, Gemini model, and optional local Gemini test key in `localStorage`. |
| Offline demo script | `src/data/demoScript.ts` | Scripted Hindi old-age pension grievance (Ramprasad Yadav, Gopalganj) with struck-through fillers and final letter. |
| Browser self-test runner | `src/components/SelfTestRunner.tsx` | Hidden 12-check diagnostic table rendered at `/?selftest=1`. |

---

## 7. Design decisions

| Decision | Rationale |
| --- | --- |
| **Small codebase, minimal dependencies** | Keeps Docker builds fast and the full system easy for judges and contributors to audit. |
| **Key only on the server** | Browser never sees `GEMINI_API_KEY`; `/api/health` returns only `{ gemini: boolean, model }`. |
| **Strict JSON `responseSchema`** | Guarantees `doc_type`, `authority`, `fields`, `missing`, `ready`, `letter`, and `summary_spoken` match UI expectations every turn. |
| **Read-back before download** | Citizens with low literacy can verify the drafted letter by ear before signing or sending it on WhatsApp. |
| **Visible `[placeholders]`, no invented facts** | Missing mobile numbers, IDs, or dates appear as highlighted `[brackets]` that can be filled by voice or edited directly. |
| **Two-tier built-in speech + OS-level Flow** | Arzi's mic runs on Gemini (`gemini-3.5-transcribe` with local spelling hints) with browser `SpeechRecognition` fallback; helpers with Wispr Flow installed dictate straight into Arzi's auto-focusing fields and editable letter. |
| **Demo mode built into the product** | Judges and CSC trainers can see the full voice-to-letter experience immediately with zero `.env` setup. |
