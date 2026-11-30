# Wispr Flow Integration

## Why Wispr Flow fits Arzi

Indian citizens speaking about civic grievances rarely speak in clean, single-language prose. A pensioner or farmer in Bihar or Tamil Nadu naturally pauses (`"उम्म"`), corrects themselves mid-sentence (`"तीन महीने से… नहीं नहीं, चार महीने से"`), and mixes English administrative abbreviations (`BDO`, `SDM`, `PIO`, `RTI`, `MGNREGA`) with local village and block names.

Wispr Flow turns that messy, multilingual audio into clean, punctuated text that preserves the speaker's final correction while stripping hesitation fillers—and formats inline edits to match the surrounding letter.

---

## The request

The browser sends recorded 16 kHz mono 16-bit PCM WAV audio to `POST /api/wispr`. `server.js` attaches `Authorization: Bearer ${WISPR_API_KEY}` and forwards the payload to:

```text
POST https://platform-api.wisprflow.ai/api/v1/dash/api
Authorization: Bearer <WISPR_API_KEY>
Content-Type: application/json
```

### Example JSON body (voice-edit turn)

```json
{
  "audio": "<base64-encoded 16kHz mono 16-bit PCM WAV>",
  "language": ["hi", "en"],
  "context": {
    "app": {
      "name": "Arzi",
      "type": "other"
    },
    "dictionary_context": [
      "RTI",
      "PIO",
      "BDO",
      "SDM",
      "Tehsildar",
      "Collector",
      "Gram Panchayat",
      "Aadhaar",
      "MGNREGA",
      "PM-KISAN",
      "CPGRAMS",
      "Ramprasad Yadav",
      "Lachhwar",
      "Thawe",
      "Gopalganj",
      "BH-GPL-48213",
      "District Social Welfare Officer"
    ],
    "conversation": {
      "id": "conv-1796020140000-k8f2a",
      "participants": ["Citizen", "Arzi"],
      "messages": [
        {
          "role": "user",
          "content": "मेरा नाम रामप्रसाद यादव है। गोपालगंज के थावे ब्लॉक के लछवार गाँव से हूँ।"
        },
        {
          "role": "assistant",
          "content": "आपका पेंशन आईडी क्या है और पिछली बार पेंशन किस महीने में आई थी?"
        }
      ]
    },
    "user_first_name": "Ramprasad",
    "user_last_name": "Yadav",
    "content_text": "To,\nThe District Social Welfare Officer,\nGopalganj, Bihar...",
    "textbox_contents": {
      "before_text": "Subject: Complaint regarding non-receipt of Old-Age Pension for the past ",
      "selected_text": "four months",
      "after_text": ".\n\nRespected Sir/Madam..."
    }
  }
}
```

---

## Field-by-field mapping

| Field | When sent | Built by | Why |
| --- | --- | --- | --- |
| `audio` | Every Wispr transcription call | `startMicRecording()` + `blobTo16kMonoWavBase64()` (`src/utils/audio.ts`) + `encodePcm16Wav()` (`src/utils/wav.js`) | Wispr Flow requires 16 kHz mono 16-bit PCM WAV audio. |
| `language` | Every Wispr call | `selectedLanguages` state (`src/App.tsx`) | Passes the user's active multi-select chips (e.g. `["hi", "en"]`). |
| `context.app` | Every Wispr call | `buildWisprContext()` (`src/App.tsx`) | Identifies `{ name: "Arzi", type: "other" }`. |
| `context.dictionary_context` | Every Wispr call | `buildDictionaryContext()` (`src/utils/speech.ts`) | Seeds 11 Indian civic terms (`CORE_DICTIONARY_TERMS`) plus short names, places, and IDs collected so far, skipping dates and sentences. |
| `context.conversation` | Every Wispr call | `buildWisprContext()` (`src/App.tsx`) | Sends `{ id, participants: ["Citizen", "Arzi"], messages }` capped at the last 8 `user`/`assistant` turns. |
| `context.user_first_name` / `user_last_name` | Once citizen's name is known | `extractUserName()` (`src/utils/speech.ts`) | Keeps the applicant's name accurately spelled across follow-up turns. |
| `context.content_text` | Once a draft letter exists | `buildWisprContext()` (`src/App.tsx`) | Shares the full current petition text for context. |
| `context.textbox_contents` | During **Fix selected text by voice** | `LetterCard.tsx` selection + `buildWisprContext()` (`src/App.tsx`) | Sends up to 600 chars `before_text`, `selected_text`, and up to 600 chars `after_text`. |

---

## Voice-edit flow (4 steps)

1. **Select**: The user highlights words in `LetterCard.tsx` (or taps any `[placeholder]` chip), which computes `{ start, end, selectedText, beforeText, afterText }`.
2. **Transcribe in place**: Tapping **🎙 Fix selected text by voice** records audio and calls `POST /api/wispr` with `context.textbox_contents`, returning text formatted for that exact cursor slot.
3. **Match letter tone**: `applyVoiceEdit()` calls `POST /api/gemini` (`mode: "voice_edit"`) to match the letter's language (`English`, `Hindi`, or speaker's language) and formal style.
4. **Splice and remember**: Only `[start..end]` is replaced; a `"✏️ old → new"` note and edit turn are appended to `messages` so future Gemini turns keep the user's correction.

---

## Fallbacks

Handled in `transcribeRecordedAudio()` (`src/App.tsx`):
1. **Wispr Flow** (`POST /api/wispr`) when `WISPR_API_KEY` is configured.
2. **Gemini Audio Transcription** (`POST /api/gemini`, `mode: "transcribe"`) if Wispr is unset or errors.
3. **Browser `SpeechRecognition`** (`runBrowserSpeechRecognition()` in `src/utils/speech.ts`) when selected in Settings or when no API keys are present.

---

## How to get access

Wispr Flow API access is approval-based at [platform.wisprflow.ai](https://platform.wisprflow.ai). Once approved, place your key in `.env`:

```bash
WISPR_API_KEY=your-real-key
```

---

## Next steps

- Upgrade turn-based WAV upload to **Wispr WebSocket streaming** for live word-by-word feedback on screen.
- Load **per-district dictionaries** (block names, gram panchayats, and local welfare office designations) dynamically based on the citizen's district.
