# Architecture

## Contents

1. [User flow](#1-user-flow)
2. [System architecture](#2-system-architecture)
3. [Conversation sequence](#3-conversation-sequence)
4. [Voice-edit sequence](#4-voice-edit-sequence)
5. [Engine fallback](#5-engine-fallback)
6. [Components](#6-components)
7. [Design decisions](#7-design-decisions)

---

## 1. User flow

```mermaid
flowchart TD
    A(["Citizen has a problem<br/>pension stopped · ration card wrong · RTI"]) --> B["Taps the big mic<br/>speaks in their own language"]
    B --> C["Wispr Flow<br/>removes fillers · keeps self-corrections<br/>spells names and places right"]
    C --> D["Gemini reads the conversation<br/>picks document type and authority"]
    D --> E{"All essentials known?"}
    E -- No --> F["Arzi asks 1–2 short questions<br/>spoken in the user's language"]
    F --> B
    E -- Yes --> G["Formal application drafted<br/>standard Indian format"]
    G --> H["Summary read aloud<br/>in the user's language"]
    H --> I{"Anything wrong?"}
    I -- Yes --> J["Select words · speak the fix<br/>Wispr writes it into that exact spot"]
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

<p align="center"><img src="diagrams/architecture.svg" width="900" alt="Arzi system architecture: React browser app, Node server holding API keys, Wispr Flow and Gemini APIs" /></p>

```mermaid
flowchart LR
    subgraph Browser["Browser · React app (src/App.tsx)"]
        UI["ConversationPanel · CaseCard · LetterCard"]
        REC["startMicRecording + encodePcm16Wav<br/>MediaRecorder → 16 kHz mono WAV"]
        TTS["speakText<br/>speechSynthesis in reply_language"]
        DEMO["▶ Demo mode<br/>src/data/demoScript.ts · no keys"]
    end
    subgraph Server["Node server · server.js · port 3000"]
        H["GET /api/health"]
        W["POST /api/wispr"]
        G["POST /api/gemini"]
        ENV[(".env keys<br/>never sent to the browser")]
    end
    WISPR["Wispr Flow API<br/>speech → clean text"]
    GEM["Gemini API<br/>JSON case + letter"]
    REC --> W --> WISPR
    WISPR -. text .-> UI
    UI --> G --> GEM
    GEM -. case JSON .-> UI
    UI --> H
    ENV -.-> W
    ENV -.-> G
    UI --> TTS
```

---

## 3. Conversation sequence

```mermaid
sequenceDiagram
    autonumber
    actor U as Citizen
    participant A as Arzi (browser)
    participant S as server.js
    participant W as Wispr Flow
    participant G as Gemini
    U->>A: Taps mic and speaks
    A->>A: Encode 16 kHz mono WAV
    A->>S: POST /api/wispr {audio, language, context}
    S->>W: Authorization: Bearer WISPR_API_KEY
    W-->>S: {text, detected_language}
    S-->>A: Clean text
    A->>S: POST /api/gemini {conversation, responseSchema}
    S->>G: x-goog-api-key
    G-->>S: {reply_to_user, doc_type, fields, missing, ready, letter}
    S-->>A: Case JSON
    A->>A: Update case card and letter
    A-->>U: Speaks the reply in the user's language
```

---

## 4. Voice-edit sequence

```mermaid
sequenceDiagram
    actor U as Citizen
    participant L as Letter
    participant W as Wispr Flow
    participant G as Gemini
    U->>L: Selects "[Mobile number]"
    U->>W: Speaks the number
    Note over W: context.textbox_contents =<br/>before_text · selected_text · after_text
    W-->>L: Text formatted for that spot
    L->>G: Fit to the letter's language and tone
    G-->>L: Replacement text
    L->>L: Replace only the selection
    L-->>U: ✏️ old → new
```

---

## 5. Engine fallback

```mermaid
flowchart TD
    S["User taps the mic"] --> Q1{"WISPR_API_KEY set?"}
    Q1 -- Yes --> W["Wispr Flow"]
    Q1 -- No --> Q2{"GEMINI_API_KEY set?"}
    Q2 -- Yes --> G["Gemini audio transcription"]
    Q2 -- No --> B["Browser speech recognition"]
    W --> T["Clean text"]
    G --> T
    B --> T
    T --> Q3{"GEMINI_API_KEY set?"}
    Q3 -- Yes --> C["Live conversation and letter"]
    Q3 -- No --> K["Shows 'key not set'<br/>▶ Demo still works"]
```

---

## 6. Components

| Component | File | Responsibility |
| --- | --- | --- |
| Express API & static server | `server.js` | Serves `/dist` (or Vite middleware in dev), proxies `/api/wispr` and `/api/gemini`, exposes `/api/health` and `/api/system-prompt`. |
| App controller | `src/App.tsx` | Manages conversation state, fallback transcription, Gemini calls, voice-editing, TTS playback, Settings, and `▶ Demo`. |
| Audio capture & resampling | `src/utils/audio.ts` | Records via `MediaRecorder`, decodes audio, and resamples to 16 kHz mono via `OfflineAudioContext`. |
| PCM WAV encoder | `src/utils/wav.js` | Encodes mono Float32 samples into 16-bit PCM RIFF/WAVE bytes; shared with `test/server.test.js`. |
| Speech & context helpers | `src/utils/speech.ts` | Builds `dictionary_context`, extracts `user_first_name`/`last_name`, wraps `speechSynthesis` and `SpeechRecognition`. |
| Header & key banner | `src/components/Header.tsx` | Brand wordmark, tagline, active engine pill, `▶ Demo`, `New arzi`, `Settings`, and missing-key warning banner. |
| Conversation panel | `src/components/ConversationPanel.tsx` | Multi-select language chips, chat thread with demo filler fade, big red mic button, and `type instead` fallback. |
| Case summary card | `src/components/CaseCard.tsx` | Displays document type, authority, collected fields, missing red chips, rotated `DRAFT`/`READY TO SIGN` stamp, and `Wispr context` strip. |
| Letter paper & voice-edit | `src/components/LetterCard.tsx` | Archival paper view with clickable `[placeholders]`, direct edit mode, voice-edit button, TTS summary reader, PDF print, WhatsApp share, and copy. |
| Settings dialog | `src/components/SettingsModal.tsx` | Configures speech engine, letter language, TTS toggle, Gemini model, and optional local keys in `localStorage`. |
| Offline demo script | `src/data/demoScript.ts` | Scripted Hindi old-age pension grievance (Ramprasad Yadav, Gopalganj) with struck-through fillers and final letter. |
| Browser self-test runner | `src/components/SelfTestRunner.tsx` | Hidden 12-check diagnostic table rendered at `/?selftest=1`. |

---

## 7. Design decisions

| Decision | Rationale |
| --- | --- |
| **Small codebase, minimal dependencies** | Keeps Docker builds fast and the full system easy for judges and contributors to audit. |
| **Keys only on the server** | Browser never sees `GEMINI_API_KEY` or `WISPR_API_KEY`; `/api/health` returns only booleans. |
| **Strict JSON `responseSchema`** | Guarantees `doc_type`, `authority`, `fields`, `missing`, `ready`, `letter`, and `summary_spoken` match UI expectations every turn. |
| **Read-back before download** | Citizens with low literacy can verify the drafted letter by ear before signing or sending it on WhatsApp. |
| **Visible `[placeholders]`, no invented facts** | Missing mobile numbers, IDs, or dates appear as highlighted `[brackets]` that can be tapped and filled by voice. |
| **Swappable speech engine** | `transcribeRecordedAudio()` isolates speech-to-text behind a 3-tier chain (`Wispr Flow` → `Gemini` → `Browser`). |
| **Demo mode built into the product** | Judges and CSC trainers can see the full voice-to-letter experience immediately with zero `.env` setup. |
