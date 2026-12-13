<div align="center">

# Arzi.

**बोलिए, अर्ज़ी हम लिखेंगे — Speak it. We'll write it.**

**[▶ Try Arzi live](https://arzi-voice-petition-writer.ai.studio)** · [Demo video](https://www.youtube.com/watch?v=bq0oWM2jVps)

A voice-first civic petition writer for India that turns spoken problems in any Indian language into formal government applications, reads them back, and lets citizens and helpers fix any line by voice.

![Voice-first](https://img.shields.io/badge/voice--first-b3261e?style=flat-square)
![Built with Wispr Flow](https://img.shields.io/badge/built%20with-Wispr%20Flow-1d2a4d?style=flat-square)
![AI: Gemini](https://img.shields.io/badge/AI-Gemini-1d2a4d?style=flat-square)
![Docker Compose Up](https://img.shields.io/badge/docker-compose%20up-2f6b3a?style=flat-square)
![Node 20](https://img.shields.io/badge/node-20-2f6b3a?style=flat-square)
![License: MIT](https://img.shields.io/badge/license-MIT-555555?style=flat-square)

**India Runs on Voice · Scaler × Wispr Flow hackathon · Track: Civic services**

[The problem](#-the-problem) · [How it works](#-how-it-works) · [Wispr Flow](#%EF%B8%8F-built-by-voice-with-wispr-flow) · [Quick start](#-quick-start) · [Demo](#-demo) · [Testing](#-testing)

<br />

![Arzi demo](docs/screenshots/demo.gif)

</div>

---

## 🧭 The problem

In India, citizens claim basic public rights in writing: stopped old-age pensions, missing ration cards, land record corrections, unpaid MGNREGA wages, and Right to Information (RTI) requests. Millions of elderly pensioners, daily-wage workers, farmers, and widows can explain their problem clearly out loud, but cannot draft a formal letter in official format.

As a result, people pay outside petition writers, rely on middlemen, or give up before their complaint reaches the office.

| Indicator | Scale | Source |
| --- | --- | --- |
| Non-literate adults in India | ~18 crore | Government of India estimate |
| Central + state social pension beneficiaries | ~9 crore | Economic Survey |
| Grievances handled on CPGRAMS (2024) | ~27 lakh | Press Information Bureau (PIB) |
| RTI applications to central authorities (2022–23) | 16.4 lakh | Lok Sabha reply |

These numbers only count citizens who managed to file. They leave out everyone stopped at the blank sheet of paper.

---

## 💡 The solution

Arzi removes the blank page in three steps:

1. **Speak**: Tap the big red mic button (or dictate directly with Wispr Flow) and explain the problem in Hindi, English, Tamil, Bengali, Telugu, Marathi, or mixed Hinglish.
2. **Answer**: Arzi extracts what it already knows, picks the document type and government office, and asks at most two short voice questions for missing essentials (such as a scheme ID or date).
3. **Sign**: Arzi writes the formal letter in standard Indian application format, opens it for direct editing or Flow dictation, reads a plain-language summary aloud, and lets the citizen download a printable PDF, share via WhatsApp, or fix any highlighted words by voice.

**Why voice comes first:** The target users cannot read or type formal petitions. Putting a keyboard form in front of them brings back the exact barrier Arzi exists to remove. Without voice, there is no product.

---

## ✨ Features

| | Feature | Why it matters |
| --- | --- | --- |
| 🗣️ | **Any Indian language (mixed is fine)** | Multi-select chips for Hindi, English, Tamil, Bengali, Telugu, and Marathi let speakers switch languages mid-sentence. |
| 🎙️ | **Gemini transcription + Browser fallback** | Arzi's built-in mic transcribes 16 kHz WAV audio with `gemini-3.5-transcribe` using live local name/scheme hints (`Names Arzi will spell right`), falling back cleanly to browser `SpeechRecognition`. |
| ⚡ | **Flow-ready input & editable letter** | Auto-growing `"Speak with Wispr Flow, or type"` box auto-focuses after every reply, and finished letters become directly editable with 1.5 s debounced history sync (`✏️ Letter updated`). |
| 🏛️ | **Picks the document and the office** | Automatically classifies 12 civic types (RTI, pension, ration, land, wage, bank, health, etc.) and addresses the right authority. |
| ❓ | **Asks only what's missing** | Never interrogates the citizen; asks at most two short questions at a time in their own language and script. |
| 📄 | **Standard Indian letter with `[blanks]`** | Formats `To / Subject / Numbered facts / Enclosures / Place / Date / Yours faithfully` and highlights `[placeholders]` instead of guessing facts. |
| 🔊 | **Reads the letter back** | Speaks every reply and a summary of the finished petition aloud using `speechSynthesis` in the user's language. |
| ✏️ | **Fix any line by voice** | Select words or tap any `[placeholder]` and speak the correction; Gemini refines it to fit that exact spot in the letter's language and formal tone. |
| 📲 | **PDF, WhatsApp, and copy** | Letter-only `@media print` PDF export, one-tap `wa.me` WhatsApp share, and clipboard copy. |
| ▶️ | **Offline Demo mode** | Runs a complete Hindi pension case end-to-end with zero API keys or `.env` setup. |
| 🔒 | **Key stays on the server** | `GEMINI_API_KEY` is used only in `server.js` and never sent to the browser. |

---

## 🔁 How it works

### User flow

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

### System architecture

<p align="center"><img src="docs/diagrams/architecture.svg" width="900" alt="Arzi architecture: React app with Flow-ready fields, Node server holding GEMINI_API_KEY, and Gemini transcription plus letter drafting" /></p>

<details>
<summary>Mermaid version</summary>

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

</details>

See [docs/architecture.md](docs/architecture.md) for sequence diagrams, component breakdown, and design decisions.

---

## 🎙️ Built by voice with Wispr Flow

Wispr Flow is a system-wide voice dictation tool rather than a backend API — and it shaped Arzi in two direct ways:

- **How we built it:** The entire product — product prompts, Gemini system instructions, code changes, and documentation — was built by speaking to our tools with Wispr Flow (mixing Hindi, English, and Tamil) instead of typing.
- **Flow-ready for helpers:** CSC operators, volunteers, and family members with Wispr Flow installed on Mac, Windows, iPhone, or Android can hold their Flow shortcut to dictate straight into Arzi's auto-focusing `"Speak with Wispr Flow, or type"` box and edit the ready letter by voice. Direct edits are debounced (`1.5 s`), logged as `"✏️ Letter updated"`, and synced into conversation history so later turns preserve them.

<p align="center">
  <img src="docs/screenshots/home.png" width="440" alt="Arzi case file filling in from a spoken Hindi pension complaint" />
  <img src="docs/screenshots/letter.png" width="440" alt="Formal application letter drafted by Arzi, ready to sign" />
</p>

See [docs/wispr-integration.md](docs/wispr-integration.md) for our voice-built workflow and helper dictation guide.

---

## 🚀 Quick start

### Run with Docker (recommended)

```bash
git clone https://github.com/Dhayananth13/Arzi.git
cd Arzi
docker compose up --build
```

Open **http://localhost:3000**. Arzi starts cleanly with **no `.env` file and no API keys** — tap **▶ Demo** to run the full pension case offline.

### Turn on live voice

```bash
cp .env.example .env
# Add your GEMINI_API_KEY in .env
docker compose up --build
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | For live transcription & petition drafting | — | Google Gemini API key (server-side only). |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Gemini model passed to `ai.models.generateContent` (transcription uses `gemini-3.5-transcribe`). |
| `PORT` | No | `3000` | Port `server.js` listens on (`0.0.0.0`). |

> **Built-in speech fallback:** Arzi's own mic uses Gemini audio transcription (`gemini-3.5-transcribe`) enriched with the case's **"Names Arzi will spell right"** vocabulary hints, and falls back to browser `SpeechRecognition` when `GEMINI_API_KEY` is unset or when `Browser` is chosen in Settings.

### Run without Docker

Requires Node.js 20+:

```bash
npm install
npm run build
npm start
```

For hot development with Vite middleware on port 3000, run `npm run dev`.

---

## 🎬 Demo

🔴 **Live app:** https://arzi-voice-petition-writer.ai.studio  
🎬 **Demo video:** https://www.youtube.com/watch?v=bq0oWM2jVps

### Try it in 60 seconds

1. Open `http://localhost:3000` and click **▶ Demo** in the header.
2. Watch Ramprasad Yadav's raw Hindi speech appear with hesitation fillers struck through in red (`[उम्म]`, `[तीन महीने से… नहीं नहीं,]`) and fade away.
3. Watch Arzi ask only for his missing Pension ID and last payment month, update the Case Card (`District Social Welfare Officer, Gopalganj`), and flip the rubber stamp from **DRAFT** to **READY TO SIGN**.
4. When your Gemini key is active, tap the red mic (or hold your Wispr Flow shortcut in the box below) and speak a Hinglish sentence such as:
   > *"Mera naam Sita Devi hai, Gram Panchayat Rampur, Block Sadar. Mera ration card teen mahine se band hai, card ID RC-4421 hai."*
5. Edit the finished letter directly by typing or dictating with Wispr Flow (synced after 1.5 s with `✏️ Letter updated`), or highlight `[Mobile number]` and tap **🎙 Fix selected text by voice**.

---

## 🗂️ Project structure

```text
.
├── server.js                        # Express server serving /dist, /api/health, /api/assets-manifest, /api/system-prompt, /api/gemini
├── index.html                       # Entry HTML with Space Grotesk, Noto Sans Indic, and Noto Serif fonts
├── package.json                     # Dependencies (express, @google/genai, dotenv) and npm scripts
├── Dockerfile                       # Multi-stage Node 20 Alpine production build running as non-root user
├── docker-compose.yml               # Maps 3000:3000 and defaults GEMINI_MODEL to gemini-4-hydrogen
├── .env.example                     # Placeholder environment variable template
├── AGENTS.md                        # Operating manual for AI coding tools
├── CLAUDE.md                        # Points Claude Code to AGENTS.md
├── test/
│   └── server.test.js               # node:test server smoke tests, WAV header test, config checks
├── .github/workflows/ci.yml         # Runs npm test and real docker compose up smoke test
├── docs/
│   ├── architecture.md              # Flows, system architecture, components, and design decisions
│   ├── wispr-integration.md         # Built-by-voice workflow & Flow-ready helper dictation guide
│   ├── testing.md                   # Automated tests and manual verification checklist
│   ├── diagrams/                    # Five standalone Mermaid (.mmd) diagrams + architecture.svg
│   └── screenshots/                 # Product screenshots for README
└── src/
    ├── main.tsx                     # Mounts App (or SelfTestRunner when ?selftest=1)
    ├── App.tsx                      # Conversation state, Gemini transcription/fallback, voice-edit, manual edit sync, Demo
    ├── types.ts                     # TypeScript types for CaseState, ChatMessage, DocType, AppSettings
    ├── assets.ts                    # Centralized media asset paths
    ├── index.css                    # Paper dot-grid theme, filler fade animation, letter-only print CSS
    ├── data/
    │   └── demoScript.ts            # Offline scripted Hindi pension petition walkthrough
    ├── utils/
    │   ├── wav.js                   # 16-bit PCM RIFF/WAVE encoder (shared with Node test runner)
    │   ├── audio.ts                 # MediaRecorder capture + OfflineAudioContext 16 kHz mono resampling
    │   └── speech.ts                # Vocabulary hints builder, TTS playback, browser SpeechRecognition fallback
    └── components/
        ├── Header.tsx               # Title, tagline, Speech: Gemini/Browser pill, Demo/New arzi/Settings, Gemini key banner
        ├── ConversationPanel.tsx    # Language chips, chat bubbles, big red mic, auto-growing Flow-ready textarea
        ├── CaseCard.tsx             # Document type, authority, fields, missing chips, stamp, "Names Arzi will spell right"
        ├── LetterCard.tsx           # Editable ready letter & paper view, [blanks], voice-edit, PDF/WhatsApp/Copy
        ├── ShowcaseSections.tsx     # Hero, How it works, Why voice & CSC impact, "Built by voice with Wispr Flow."
        ├── SettingsModal.tsx        # Speech engine, letter language, TTS toggle, Gemini model, optional local key
        └── SelfTestRunner.tsx       # Hidden 12-check browser diagnostic suite at /?selftest=1
```

---

## 🧪 Testing

Run the build and automated test suite:

```bash
npm test
```

`npm test` builds `/dist` and runs `test/server.test.js` using Node's built-in `node:test` runner (with no `.env` file present):
- Verifies `GET /` returns `200` and `<title>Arzi` with no API keys.
- Verifies `GET /api/health` returns `{ gemini: false, model: "gemini-4-hydrogen" }` both with unset keys and with `your-*` placeholder keys.
- Verifies `POST /api/gemini` returns HTTP `400` `{ error: "key not set", key: "GEMINI_API_KEY" }` instead of crashing.
- Verifies `GET /api/assets-manifest` returns a cached media manifest.
- Verifies unknown `/api/*` routes return `404`.
- Verifies `encodePcm16Wav` writes a valid 16 kHz mono 16-bit PCM WAV header (`44 + 32000` bytes for 1 second).
- Verifies `docker-compose.yml` and `.gitignore` invariants.

GitHub Actions (`.github/workflows/ci.yml`) runs both `npm test` and a full `docker compose up -d --build` check with no `.env` file on every push and pull request. You can also open `http://localhost:3000/?selftest=1` in a browser to run the 12-check in-browser diagnostic suite. See [docs/testing.md](docs/testing.md).

---

## 🧩 Dependencies and risks

| Dependency | Role | Risk & mitigation |
| --- | --- | --- |
| **Google Gemini API** | Audio transcription (`gemini-3.5-transcribe`), case extraction, follow-up questions, letter drafting (`gemini-4-hydrogen`) | Model name (`GEMINI_MODEL`) is configurable in `.env` and Settings; automatic transient 503 retry to `gemini-3.1-flash-lite`; built-in mic falls back to browser `SpeechRecognition`; strict JSON `responseSchema` makes the model layer swappable. |
| **Wispr Flow (optional on helper devices)** | System-wide voice dictation for CSC operators, volunteers, and family helpers | Zero API dependency — Arzi works on any phone or browser without Flow installed, while auto-focusing text fields and editable letters make Flow dictation effortless when installed. |
| **Browser `speechSynthesis`** | Reads questions and letter summaries aloud | Device TTS voice availability varies on low-end Android phones; clean upgrade path to Gemini TTS or Sarvam Bulbul via a single `speakText` wrapper. |
| **Internet connectivity** | Required for live Gemini API calls | Designed for assisted use at Common Service Centres (CSCs); `▶ Demo` mode works completely offline. |

---

## 🛡️ Safety and privacy

- **Never invents facts:** Unknown details remain visible `[placeholders]` (such as `[Mobile number]`) instead of fabricated numbers or dates.
- **Read-back before download:** Citizens hear a plain-language spoken summary (`summary_spoken`) in their own language before printing or sharing.
- **No sensitive numbers:** System rules prohibit asking for full bank account numbers, debit/credit card numbers, full Aadhaar numbers, OTPs, or passwords.
- **Drafts only & 112 escalation:** Arzi clearly drafts civic letters without giving legal advice, and instructs callers in emergencies to dial **112** first.
- **No database:** All conversation state stays in browser memory; nothing is stored on the server.

---

## 🛣️ Roadmap

- [ ] Live streaming captions via Gemini Live audio transcription
- [ ] Pre-bundled Indian-language TTS voices (Gemini TTS / Sarvam Bulbul) for consistent rural device playback
- [ ] Direct pre-fill bridges for CPGRAMS and RTI Online portals
- [ ] 30-day follow-up reminder and First Appeal letter drafting under RTI Act Section 19(1)
- [ ] Common Service Centre (CSC) operator batch mode
- [ ] Offline-first PWA caching for the shell and regional templates

---

## 🙌 Built by Team Protocol Pioneers

Built for **India Runs on Voice** (Scaler × Wispr Flow · Track: Civic services).

| Name | Role | GitHub |
| --- | --- | --- |
| Nagarajan R | Team management and build | [@Nagaraj1399](https://github.com/Nagaraj1399) |
| Dhayananth G B | Site designing and build | [@Dhayananth13](https://github.com/Dhayananth13) |
| Basil Ahamed | Build and testing | — |

## 📄 License

[MIT](LICENSE)
