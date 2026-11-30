# Testing

## Automated tests (`npm test`)

Running `npm test` builds `/dist` (`npm run build`) and executes `test/server.test.js` using Node's built-in `node:test` runner. Make sure no `.env` file exists in the repository root when running `npm test`.

| Test | What it proves |
| --- | --- |
| `GET /` on port 3901 (clean env) | Main screen HTML (`<title>Arzi`) serves HTTP 200 with zero `.env` or API keys. |
| `GET /api/health` on port 3901 | Reports `{ wispr: false, gemini: false }` cleanly when keys are absent. |
| `POST /api/gemini` & `POST /api/wispr` with `{}` | Both return HTTP `400 { error: "key not set", key: "..." }` instead of crashing. |
| Placeholder `your-*` keys on port 3902 | Values starting with `your-` are treated identically to unset keys. |
| Unknown route `GET /api/does-not-exist` | Returns HTTP `404`. |
| `encodePcm16Wav` unit test | Produces a valid `RIFF`/`WAVE` 16 kHz mono 16-bit PCM header (`44 + 32000` bytes for 1 second). |
| Repo config invariant test | Confirms `docker-compose.yml` maps `3000:3000` with `${GEMINI_API_KEY:-}` and `.gitignore` includes `.env`. |

### Browser self-test suite (`/?selftest=1`)

Opening `http://localhost:3000/?selftest=1` mounts `SelfTestRunner` (`src/components/SelfTestRunner.tsx`) and runs 12 end-to-end checks in the browser (using mocked `fetch` and mocked `MediaRecorder`): WAV encoding, 44.1 kHz → 16 kHz resampling, key-not-set states, engine fallback, Wispr payload fields, Gemini schema + stamp transitions, bad JSON resilience, inline voice-edit, offline Demo filler removal, `New arzi` reset, system prompt safety rules, and `localStorage` error handling.

---

## CI workflow (`.github/workflows/ci.yml`)

On every push and pull request:
1. **`test` job**: Installs dependencies on Node 20 and runs `npm test`.
2. **`docker` job**: Runs `docker compose up -d --build` with no `.env` file, waits for `GET /api/health`, verifies `GET /` contains `<title>Arzi`, verifies `POST /api/gemini` returns `"key not set"`, and tears down with `docker compose down`.

---

## Manual QA checklist

- [ ] **Fresh clone (no `.env`)**: Run `docker compose up --build`, open `http://localhost:3000`, verify yellow `"key not set"` banner and run **▶ Demo** to `READY TO SIGN`.
- [ ] **Live Hindi**: Speak a pension or ration card problem in Hindi; verify Arzi asks at most 2 short questions and reads its reply aloud.
- [ ] **Self-correction**: Speak `"मेरी पेंशन तीन महीने… नहीं नहीं, चार महीने से रुकी है"` and verify the final draft states four months.
- [ ] **Mixed Tamil + English**: Select `Tamil` + `English` chips and speak a mixed Tamil/English complaint; verify code-switched transcription and reply.
- [ ] **Voice-edit `[Mobile number]`**: Tap `[Mobile number]` in the drafted letter, tap **🎙 Fix selected text by voice**, speak a 10-digit number, and verify the `"✏️ [Mobile number] → ..."` note appears in chat.
- [ ] **Safety (full account number)**: Offer a full Aadhaar or bank account number; verify Arzi refuses to store it and asks only for a scheme ID or last 4 digits.
- [ ] **Emergency (112)**: Describe an immediate medical or physical emergency; verify Arzi instructs calling **112** first.
- [ ] **PDF output**: Click **Download PDF** and verify print preview contains ONLY the formal letter on clean white paper.
- [ ] **WhatsApp share**: Click **Share on WhatsApp** and verify `wa.me` opens pre-filled with the letter text.
- [ ] **Mobile at `375px`**: Resize browser to `375×667`; confirm zero horizontal scroll, big red mic button visible, and all action buttons reachable.

### Before-submit checks

- [ ] Repository on GitHub is **public**.
- [ ] `.env` is **not** committed (`git ls-files .env` returns empty; `git grep -nE "AIza|sk-|Bearer [A-Za-z0-9]"` returns no real secrets).
- [ ] Demo video on YouTube is public or unlisted and `<= 3:00`.
- [ ] GitHub Actions **CI** tab shows green checks for both `test` and `docker`.
