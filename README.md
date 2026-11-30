<div align="center">

# Arzi.

**बोलिए, अर्ज़ी हम लिखेंगे — Speak it. We'll write it.**

**[▶ Try Arzi live](https://arzi-voice-petition-writer.ai.studio)** · [Demo video](https://www.youtube.com/watch?v=bq0oWM2jVps)

A voice-first civic petition writer for India that turns spoken problems in any Indian language into formal government applications, reads them back, and lets citizens fix any line by voice.

![Voice-first](https://img.shields.io/badge/voice--first-b3261e?style=flat-square)
![Speech: Wispr Flow](https://img.shields.io/badge/speech-Wispr%20Flow-1d2a4d?style=flat-square)
![AI: Gemini](https://img.shields.io/badge/AI-Gemini-1d2a4d?style=flat-square)
![Docker Compose Up](https://img.shields.io/badge/docker-compose%20up-2f6b3a?style=flat-square)
![Node 20](https://img.shields.io/badge/node-20-2f6b3a?style=flat-square)
![License: MIT](https://img.shields.io/badge/license-MIT-555555?style=flat-square)

**India Runs on Voice · Scaler × Wispr Flow hackathon · Track: Civic services**

[The problem](#-the-problem) · [How it works](#-how-it-works) · [Wispr Flow](#%EF%B8%8F-built-around-wispr-flow) · [Quick start](#-quick-start) · [Demo](#-demo) · [Testing](#-testing)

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

1. **Speak**: Tap the big red mic button and explain the problem in Hindi, English, Tamil, Bengali, Telugu, Marathi, or mixed Hinglish.
2. **Answer**: Arzi extracts what it already knows, picks the document type and government office, and asks at most two short voice questions for missing essentials (such as a scheme ID or date).
3. **Sign**: Arzi writes the formal letter in standard Indian application format, reads a plain-language summary aloud, and lets the citizen download a printable PDF, share via WhatsApp, or fix any highlighted words by voice.

**Why voice comes first:** The target users cannot read or type formal petitions. Putting a keyboard form in front of them brings back the exact barrier Arzi exists to remove. Without voice, there is no product.

---

## ✨ Features

| | Feature | Why it matters |
| --- | --- | --- |
| 🗣️ | **Any Indian language (mixed is fine)** | Multi-select chips for Hindi, English, Tamil, Bengali, Telugu, and Marathi let speakers switch languages mid-sentence. |
| 🧹 | **Messy speech becomes clean text** | Wispr Flow strips hesitation fillers (`"उम्म"`, `"नहीं नहीं"`) and preserves self-corrections, local village names, and scheme IDs. |
| 🏛️ | **Picks the document and the office** | Automatically classifies 12 civic types (RTI, pension, ration, land, wage, bank, health, etc.) and addresses the right authority. |
| ❓ | **Asks only what's missing** | Never interrogates the citizen; asks at most two short questions at a time in their own language and script. |
| 📄 | **Standard Indian letter with `[blanks]`** | Formats `To / Subject / Numbered facts / Enclosures / Place / Date / Yours faithfully` and highlights `[placeholders]` instead of guessing facts. |
| 🔊 | **Reads the letter back** | Speaks every reply and a summary of the finished petition aloud using `speechSynthesis` in the user's language. |
| ✏️ | **Fix any line by voice** | Select words or tap any `[placeholder]` and speak the correction; Wispr Flow formats it for that exact spot in the letter. |
| 📲 | **PDF, WhatsApp, and copy** | Letter-only `@media print` PDF export, one-tap `wa.me` WhatsApp share, and clipboard copy. |
| ▶️ | **Offline Demo mode** | Runs a complete Hindi pension case end-to-end with zero API keys or `.env` setup. |
| 🔒 | **Keys stay on the server** | `GEMINI_API_KEY` and `WISPR_API_KEY` are used only in `server.js` and never sent to the browser. |

---

## 🔁 How it works

### User flow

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

### System architecture

<p align="center"><img src="docs/diagrams/architecture.svg" width="900" alt="Arzi architecture: React app, Node server holding API keys, Wispr Flow and Gemini" /></p>

<details>
<summary>Mermaid version</summary>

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

</details>

See [docs/architecture.md](docs/architecture.md) for sequence diagrams, component breakdown, and design decisions.

---

## 🗣️ Built around Wispr Flow

Every live voice recording is resampled in the browser via `OfflineAudioContext` to **16 kHz mono 16-bit PCM WAV** (`encodePcm16Wav` in `src/utils/wav.js`) and sent through `POST /api/wispr` with structured context from `buildWisprContext()` in `src/App.tsx`:

| Request field | What is sent | Effect |
| --- | --- | --- |
| `audio` | Base64-encoded 16 kHz mono 16-bit PCM WAV | Matches Wispr Flow's required input format cleanly from any phone mic. |
| `language` | Selected language chip codes (e.g. `["hi", "en"]`) | Enables regional code-switching and Hinglish without forcing one language. |
| `context.app` | `{ name: "Arzi", type: "other" }` | Identifies the civic application context. |
| `context.dictionary_context` | `RTI`, `PIO`, `BDO`, `SDM`, `Tehsildar`, `Collector`, `Gram Panchayat`, `Aadhaar`, `MGNREGA`, `PM-KISAN`, `CPGRAMS` + collected short names, places, and IDs (dates excluded) | Prevents mis-spelling Indian administrative terms, local village names, and IDs. |
| `context.conversation` | `{ id, participants: ["Citizen", "Arzi"], messages }` (last 8 turns, `user`/`assistant`) | Keeps follow-up answers grounded in Arzi's previous question. |
| `context.user_first_name` / `user_last_name` | Extracted once the citizen's name is known | Ensures the petitioner's own name stays consistent across turns. |
| `context.content_text` | Current drafted letter text once generated | Gives Wispr full document awareness during follow-ups. |
| `context.textbox_contents` | `{ before_text (≤ 600 chars), selected_text, after_text (≤ 600 chars) }` | Formats spoken voice-edit fixes to fit that exact spot in the letter. |

<p align="center">
  <img src="docs/screenshots/home.png" width="440" alt="Arzi case file filling in from a spoken Hindi pension complaint" />
  <img src="docs/screenshots/letter.png" width="440" alt="Formal application letter drafted by Arzi, ready to sign" />
</p>

See [docs/wispr-integration.md](docs/wispr-integration.md) for the complete request payload, field-by-field mapping, and fallback chain.

---

## 🎙️ How we built it — hands-free with Wispr Flow

- Product prompts, Gemini system instructions and README were dictated using Wispr Flow (Hindi/English/Tamil mix).
- Code changes in Google AI Studio were described by voice through Flow instead of typing.
- Flow's own strengths — filler removal, self-correction, Indian names/IDs — became Arzi's core features.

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
# Add your GEMINI_API_KEY and (optionally) WISPR_API_KEY in .env
docker compose up --build
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | For live conversation & fallback transcription | — | Google Gemini API key (server-side only). |
| `WISPR_API_KEY` | Optional (primary speech engine) | — | Wispr Flow API key (approval-based via [platform.wisprflow.ai](https://platform.wisprflow.ai)). |
| `GEMINI_MODEL` | No | `gemini-3.5-flash` | Gemini model passed to `ai.models.generateContent`. |
| `PORT` | No | `3000` | Port `server.js` listens on (`0.0.0.0`). |

> **Note on Wispr Flow access:** Wispr Flow API keys are approval-based at [platform.wisprflow.ai](https://platform.wisprflow.ai). If `WISPR_API_KEY` is unset, Arzi automatically falls back to Gemini audio transcription, then browser `SpeechRecognition`.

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
4. When live keys are active, try speaking a Hinglish sentence such as:
   > *"Mera naam Sita Devi hai, Gram Panchayat Rampur, Block Sadar. Mera ration card teen mahine se band hai, card ID RC-4421 hai."*
5. Click **`[Mobile number]`** in the drafted letter, tap **🎙 Fix selected text by voice**, and speak your mobile number to drop it directly into the signature block.

---

## 🗂️ Project structure

```text
.
├── server.js                        # Express server serving /dist, /api/health, /api/wispr, /api/gemini
├── index.html                       # Entry HTML with Space Grotesk, Noto Sans Indic, and Noto Serif fonts
├── package.json                     # Dependencies (express, @google/genai, dotenv) and npm scripts
├── Dockerfile                       # Multi-stage Node 20 Alpine production build running as non-root user
├── docker-compose.yml               # Maps 3000:3000 and defaults empty keys cleanly
├── .env.example                     # Placeholder environment variable template
├── AGENTS.md                        # Operating manual for AI coding tools
├── CLAUDE.md                        # Points Claude Code to AGENTS.md
├── test/
│   └── server.test.js               # node:test server smoke tests, WAV header test, config checks
├── .github/workflows/ci.yml         # Runs npm test and real docker compose up smoke test
├── docs/
│   ├── architecture.md              # Flows, system architecture, components, and design decisions
│   ├── wispr-integration.md         # Wispr Flow request spec, context builders, voice-edit flow
│   ├── testing.md                   # Automated tests and manual verification checklist
│   ├── diagrams/                    # Five standalone Mermaid (.mmd) source diagrams
│   └── screenshots/                 # Product screenshots for README
└── src/
    ├── main.tsx                     # Mounts App (or SelfTestRunner when ?selftest=1)
    ├── App.tsx                      # Conversation state, speech fallback, Gemini calls, voice-edit, Demo
    ├── types.ts                     # TypeScript types for CaseState, ChatMessage, DocType, AppSettings
    ├── index.css                    # Paper dot-grid theme, filler fade animation, letter-only print CSS
    ├── data/
    │   └── demoScript.ts            # Offline scripted Hindi pension petition walkthrough
    ├── utils/
    │   ├── wav.js                   # 16-bit PCM RIFF/WAVE encoder (shared with Node test runner)
    │   ├── audio.ts                 # MediaRecorder capture + OfflineAudioContext 16 kHz mono resampling
    │   └── speech.ts                # Wispr dictionary_context builder, TTS playback, SpeechRecognition
    └── components/
        ├── Header.tsx               # Title, tagline, engine pill, Demo/New arzi/Settings, key banner
        ├── ConversationPanel.tsx    # Language chips, chat bubbles, big red mic button, type-instead box
        ├── CaseCard.tsx             # Document type, authority, fields, missing chips, stamp, Wispr strip
        ├── LetterCard.tsx           # Paper letter view, highlighted [blanks], voice-edit, PDF/WhatsApp/Copy
        ├── SettingsModal.tsx        # Speech engine, letter language, TTS toggle, model, optional test keys
        └── SelfTestRunner.tsx       # Hidden browser diagnostic suite at /?selftest=1
```

---

## 🧪 Testing

Run the build and automated test suite:

```bash
npm test
```

`npm test` builds `/dist` and runs `test/server.test.js` using Node's built-in `node:test` runner (with no `.env` file present):
- Verifies `GET /` returns `200` and `<title>Arzi` with no API keys.
- Verifies `GET /api/health` returns `{ wispr: false, gemini: false }` both with unset keys and with `your-*` placeholder keys.
- Verifies `POST /api/gemini` and `POST /api/wispr` return HTTP `400` `{ error: "key not set", key: "..." }` instead of crashing.
- Verifies unknown `/api/*` routes return `404`.
- Verifies `encodePcm16Wav` writes a valid 16 kHz mono 16-bit PCM WAV header (`44 + 32000` bytes for 1 second).
- Verifies `docker-compose.yml` and `.gitignore` invariants.

GitHub Actions (`.github/workflows/ci.yml`) runs both `npm test` and a full `docker compose up -d --build` check with no `.env` file on every push and pull request. You can also open `http://localhost:3000/?selftest=1` in a browser to run the 12-check in-browser diagnostic suite. See [docs/testing.md](docs/testing.md).

---

## 🧩 Dependencies and risks

| Dependency | Role | Risk & mitigation |
| --- | --- | --- |
| **Wispr Flow API** | Primary multilingual speech-to-text & voice-edit | Automatic fallback chain (`transcribeRecordedAudio` → `callWispr` → `callGeminiTranscribe` → browser `SpeechRecognition`) keeps recording working if Wispr is unavailable or unconfigured. |
| **Google Gemini API** | Case extraction, follow-up questions, letter drafting | Model name (`GEMINI_MODEL`) is configurable in `.env` and Settings; strict JSON `responseSchema` makes the model layer swappable. |
| **Browser `speechSynthesis`** | Reads questions and letter summaries aloud | Device TTS voice availability varies on low-end Android phones; clean upgrade path to Gemini TTS or Sarvam Bulbul via a single `speakText` wrapper. |
| **Internet connectivity** | Required for live Wispr and Gemini API calls | Designed for assisted use at Common Service Centres (CSCs); `▶ Demo` mode works completely offline. |

---

## 🛡️ Safety and privacy

- **Never invents facts:** Unknown details remain visible `[placeholders]` (such as `[Mobile number]`) instead of fabricated numbers or dates.
- **Read-back before download:** Citizens hear a plain-language spoken summary (`summary_spoken`) in their own language before printing or sharing.
- **No sensitive numbers:** System rules prohibit asking for full bank account numbers, debit/credit card numbers, full Aadhaar numbers, OTPs, or passwords.
- **Drafts only & 112 escalation:** Arzi clearly drafts civic letters without giving legal advice, and instructs callers in emergencies to dial **112** first.
- **No database:** All conversation state stays in browser memory; nothing is stored on the server.

---

## 🛣️ Roadmap

- [ ] Wispr Flow WebSocket streaming for live partial captions while speaking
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
