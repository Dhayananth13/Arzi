import { useEffect, useRef, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import App, { resetHealthCache } from '../App';
import { blobTo16kMonoWavBase64, encodePcm16Wav } from '../utils/audio';

interface CheckResult {
  id: number;
  name: string;
  status: 'PENDING' | 'RUNNING' | 'PASS' | 'FAIL';
  message: string;
  durationMs?: number;
}

const INITIAL_CHECKS: CheckResult[] = [
  { id: 1, name: '1. WAV encoder (16 kHz mono 16-bit PCM)', status: 'PENDING', message: '' },
  { id: 2, name: '2. Resampling (44.1 kHz stereo → 16 kHz mono)', status: 'PENDING', message: '' },
  { id: 3, name: '3. Offline routing, template fallback, self-correction & Under the hood', status: 'PENDING', message: '' },
  { id: 4, name: '4. Engine fallback (Speech: Gemini vs Speech: Browser)', status: 'PENDING', message: '' },
  { id: 5, name: '5. Gemini transcription vocabulary hints', status: 'PENDING', message: '' },
  { id: 6, name: '6. Strict field validation, DRAFT → READY TO SIGN & editable letter', status: 'PENDING', message: '' },
  { id: 7, name: '7. Bad model output resilience, auto-retry & template fallback', status: 'PENDING', message: '' },
  { id: 8, name: '8. Voice-edit selection & conversation history', status: 'PENDING', message: '' },
  { id: 9, name: '9. Demo mode offline & filler removal', status: 'PENDING', message: '' },
  { id: 10, name: '10. Reset ("New arzi") disables buttons & clears state', status: 'PENDING', message: '' },
  { id: 11, name: '11. Safety rules in system prompt', status: 'PENDING', message: '' },
  { id: 12, name: '12. Settings resilience when localStorage throws', status: 'PENDING', message: '' },
];

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

async function waitFor(
  fn: () => boolean,
  timeoutMs = 5000,
  errorMsg = 'Timed out waiting for condition'
) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (fn()) return;
    await sleep(50);
  }
  throw new Error(errorMsg);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeStereo44100Wav(seconds = 1): Blob {
  const sampleRate = 44100;
  const numChannels = 2;
  const totalFrames = sampleRate * seconds;
  const dataBytes = totalFrames * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < totalFrames; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    view.setInt16(offset, sample, true);
    view.setInt16(offset + 2, sample, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function setReactInputValue(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string
) {
  const proto =
    input instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function installFakeMic(): () => void {
  const origMediaDevices = navigator.mediaDevices;
  const origGetUserMedia = origMediaDevices?.getUserMedia?.bind(origMediaDevices);
  const origMediaRecorder = window.MediaRecorder;

  const wavSample = encodePcm16Wav(new Float32Array(1600), 16000);
  const fakeBlob = new Blob([wavSample], { type: 'audio/wav' });

  class FakeMediaRecorder {
    mimeType = 'audio/wav';
    state: 'inactive' | 'recording' = 'inactive';
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;

    static isTypeSupported() {
      return true;
    }

    start() {
      this.state = 'recording';
    }

    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: fakeBlob });
      window.setTimeout(() => {
        this.onstop?.();
      }, 10);
    }
  }

  const fakeStream = {
    getTracks: () => [{ stop: () => undefined }],
  } as unknown as MediaStream;

  if (!navigator.mediaDevices) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => fakeStream,
      },
    });
  } else {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async () => fakeStream,
    });
  }

  (window as unknown as { MediaRecorder: unknown }).MediaRecorder = FakeMediaRecorder;

  return () => {
    if (origGetUserMedia && origMediaDevices) {
      Object.defineProperty(origMediaDevices, 'getUserMedia', {
        configurable: true,
        value: origGetUserMedia,
      });
    }
    window.MediaRecorder = origMediaRecorder;
  };
}

function findButtonByText(rootEl: HTMLElement, textSnippet: string): HTMLButtonElement | null {
  const buttons = Array.from(rootEl.querySelectorAll('button'));
  return (
    buttons.find((btn) => (btn.textContent || '').includes(textSnippet)) || null
  );
}

export function SelfTestRunner() {
  const [results, setResults] = useState<CheckResult[]>(INITIAL_CHECKS);
  const [isRunning, setIsRunning] = useState(false);
  const sandboxHostRef = useRef<HTMLDivElement | null>(null);
  const hasStartedRef = useRef(false);

  const updateCheck = (id: number, patch: Partial<CheckResult>) => {
    setResults((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const runAllTests = async () => {
    if (isRunning) return;
    setIsRunning(true);
    setResults(INITIAL_CHECKS);

    const realFetch = window.fetch.bind(window);

    const mountSandbox = async (): Promise<{
      el: HTMLDivElement;
      unmount: () => void;
    }> => {
      try {
        window.localStorage.removeItem('arzi_settings_v1');
        window.localStorage.removeItem('arzi_applications_v1');
      } catch {
        // ignore
      }
      resetHealthCache();
      const host = sandboxHostRef.current!;
      host.innerHTML = '';
      const container = document.createElement('div');
      host.appendChild(container);
      let root: Root | null = null;
      await act(async () => {
        root = createRoot(container);
        root.render(<App />);
      });
      await sleep(60);
      return {
        el: container,
        unmount: () => {
          root?.unmount();
          container.remove();
        },
      };
    };

    const runCheck = async (id: number, fn: () => Promise<void>) => {
      updateCheck(id, { status: 'RUNNING', message: '' });
      const t0 = performance.now();
      try {
        await fn();
        updateCheck(id, {
          status: 'PASS',
          message: 'All assertions passed',
          durationMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        updateCheck(id, {
          status: 'FAIL',
          message: err instanceof Error ? err.message : String(err),
          durationMs: Math.round(performance.now() - t0),
        });
      }
    };

    try {
      // 1. WAV encoder
      await runCheck(1, async () => {
        const sampleRate = 16000;
        const samples = new Float32Array(sampleRate);
        for (let i = 0; i < sampleRate; i += 1) {
          samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate);
        }
        const buf = encodePcm16Wav(samples, sampleRate);
        const bytes = new Uint8Array(buf);
        const view = new DataView(buf);
        const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
        const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
        assert(riff === 'RIFF', `Expected RIFF header, got ${riff}`);
        assert(wave === 'WAVE', `Expected WAVE format, got ${wave}`);
        assert(view.getUint16(22, true) === 1, 'Expected 1 channel (mono)');
        assert(view.getUint32(24, true) === 16000, 'Expected 16000 Hz sample rate');
        assert(view.getUint16(34, true) === 16, 'Expected 16-bit PCM');
        assert(buf.byteLength === 44 + 32000, `Expected 32044 bytes, got ${buf.byteLength}`);
      });

      // 2. Resampling
      await runCheck(2, async () => {
        const stereoBlob = encodeStereo44100Wav(1);
        const b64 = await blobTo16kMonoWavBase64(stereoBlob);
        const bytes = base64ToUint8Array(b64);
        const view = new DataView(bytes.buffer);
        const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
        const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
        assert(riff === 'RIFF' && wave === 'WAVE', 'Output must be RIFF/WAVE');
        assert(view.getUint16(22, true) === 1, `Expected 1 channel, got ${view.getUint16(22, true)}`);
        assert(view.getUint32(24, true) === 16000, `Expected 16000 Hz, got ${view.getUint32(24, true)}`);
        assert(view.getUint16(34, true) === 16, `Expected 16-bit, got ${view.getUint16(34, true)}`);
      });

      // 3. Offline routing, template fallback, strict validation, self-correction & Under the hood
      await runCheck(3, async () => {
        window.fetch = async (input) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: false, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const pill = sb.el.querySelector('[data-testid="speech-engine-pill"]');
          assert(
            Boolean(pill && (pill.textContent || '').includes('Speech: Browser')),
            `Expected speech pill to show Speech: Browser, got "${pill?.textContent}"`
          );
          assert(
            !(sb.el.textContent || '').toLowerCase().includes('key not set'),
            'Should not display a raw key-not-set banner on the page'
          );

          // Under the hood should be collapsed by default
          assert(
            !sb.el.querySelector('[data-testid="under-the-hood-panel"]'),
            'Under the hood panel must be collapsed by default'
          );

          const input = sb.el.querySelector('#flow-input') as HTMLTextAreaElement;
          assert(Boolean(input), 'Flow-ready input not found');
          const submit = (val: string) => {
            setReactInputValue(input, val);
            input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          };

          submit('My pension stopped');
          await waitFor(
            () => Boolean(sb.el.querySelector('[data-testid="offline-template-badge"]')),
            3000,
            'Built from offline template label did not appear'
          );
          assert(
            (sb.el.textContent || '').includes('District Social Welfare Officer'),
            'Routing table should pick District Social Welfare Officer for pension'
          );
          assert(
            !(sb.el.textContent || '').includes('READY TO SIGN'),
            'READY TO SIGN must stay hidden while required fields are missing'
          );

          // Expand Under the hood and verify its diagnostic details
          const hoodToggle = sb.el.querySelector(
            '[data-testid="under-the-hood-toggle"]'
          ) as HTMLButtonElement;
          assert(Boolean(hoodToggle), 'Under the hood toggle button missing');
          hoodToggle.click();
          await waitFor(
            () => Boolean(sb.el.querySelector('[data-testid="under-the-hood-panel"]')),
            2000,
            'Under the hood panel did not open'
          );
          const hoodText = sb.el.querySelector('[data-testid="under-the-hood-panel"]')?.textContent || '';
          assert(hoodText.includes('pension_complaint'), 'Under the hood must show detected petition type');
          assert(hoodText.includes('Offline template'), 'Under the hood must show Offline template source');

          // Answer missing required fields one at a time
          submit('Ramprasad Yadav');
          await sleep(80);
          submit('District Gopalganj');
          await sleep(80);
          submit('BH-GPL-48213');
          await sleep(80);
          submit('July 2026');

          await waitFor(
            () => (sb.el.textContent || '').includes('READY TO SIGN'),
            3000,
            'Stamp did not flip to READY TO SIGN once all required fields were filled'
          );

          // Self-correction: "no, not July, it was June" updates in place without duplicating
          submit('no, not July, it was June');
          await waitFor(
            () => (sb.el.textContent || '').includes('June 2026'),
            3000,
            'Self-correction did not update July 2026 to June 2026'
          );
          const editor = sb.el.querySelector('[data-testid="letter-editor"]') as HTMLTextAreaElement;
          assert(
            Boolean(editor && editor.value.includes('June 2026') && !editor.value.includes('July 2026')),
            'Self-correction must replace July 2026 with June 2026 in the letter'
          );
        } finally {
          sb.unmount();
        }
      });

      // 4. Engine fallback
      await runCheck(4, async () => {
        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: true, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 200 });
        };
        const sb1 = await mountSandbox();
        try {
          await waitFor(
            () => (sb1.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Speech: Gemini'),
            3000,
            'Expected Speech: Gemini when gemini=true'
          );
        } finally {
          sb1.unmount();
        }

        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: false, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 200 });
        };
        const sb2 = await mountSandbox();
        try {
          await waitFor(
            () => (sb2.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Speech: Browser'),
            3000,
            'Expected Speech: Browser when gemini=false'
          );
        } finally {
          sb2.unmount();
        }
      });

      // 5. Gemini transcription vocabulary hints
      await runCheck(5, async () => {
        const restoreMic = installFakeMic();
        const capturedTranscribeBodies: Array<Record<string, unknown>> = [];

        window.fetch = async (input, init) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: true, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('/api/gemini')) {
            const parsed = JSON.parse(String(init?.body || '{}'));
            if (parsed.mode === 'transcribe') {
              capturedTranscribeBodies.push(parsed);
              return new Response(
                JSON.stringify({ text: 'Mera pension ID BH-GPL-48213 hai' }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                reply_to_user: 'Please share your Pension ID.',
                reply_language: 'hi-IN',
                doc_type: 'pension_complaint',
                authority: 'District Social Welfare Officer, Gopalganj',
                fields: [
                  { label: 'Name', value: 'Ramprasad Yadav' },
                  { label: 'Last Paid', value: 'July 2026' },
                ],
                missing: ['Pension ID'],
                ready: false,
                letter: 'To, The District Social Welfare Officer, Gopalganj [Mobile number]',
                summary_spoken: 'Summary',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          await waitFor(() =>
            (sb.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Speech: Gemini')
          );

          const input = sb.el.querySelector('#flow-input') as HTMLTextAreaElement;
          setReactInputValue(input, 'My pension stopped');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => (sb.el.textContent || '').includes('Names Arzi will spell right:') &&
              (sb.el.textContent || '').includes('Ramprasad Yadav'),
            3000,
            'Case card did not populate Names Arzi will spell right'
          );

          const micBtn = sb.el.querySelector('button[aria-label="Start speaking"]') as HTMLButtonElement;
          assert(Boolean(micBtn), 'Mic button not found');
          micBtn.click();
          await waitFor(
            () => Boolean(sb.el.querySelector('button[aria-label="Stop recording"]')),
            2000,
            'Mic did not enter recording state'
          );
          const stopBtn = sb.el.querySelector('button[aria-label="Stop recording"]') as HTMLButtonElement;
          stopBtn.click();

          await waitFor(
            () => capturedTranscribeBodies.length === 1,
            4000,
            'Gemini transcribe request was not sent'
          );

          const payload = capturedTranscribeBodies[0];
          const hints = payload.vocabularyHints as string[];
          assert(Array.isArray(hints) && hints.includes('PIO'), 'vocabularyHints must include PIO');
          assert(
            hints.some((t) => t.includes('Ramprasad Yadav')),
            `vocabularyHints must include collected name, got ${JSON.stringify(hints)}`
          );
          assert(
            !hints.some((t) => t.includes('July 2026')),
            `vocabularyHints must not include dates like July 2026, got ${JSON.stringify(hints)}`
          );
        } finally {
          restoreMic();
          sb.unmount();
        }
      });

      // 6. Gemini schema & editable ready letter
      await runCheck(6, async () => {
        let phase = 1;
        window.fetch = async (input) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: true, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('/api/gemini')) {
            if (phase === 1) {
              return new Response(
                JSON.stringify({
                  reply_to_user: 'Please tell me your Pension ID.',
                  reply_language: 'en-IN',
                  doc_type: 'pension_complaint',
                  authority: 'District Social Welfare Officer, Gopalganj',
                  fields: [{ label: 'Name', value: 'Ramprasad Yadav' }],
                  missing: ['Pension ID'],
                  ready: false,
                  letter: 'To, The District Social Welfare Officer [Pension ID]',
                  summary_spoken: 'Draft summary',
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                reply_to_user: 'Your letter is ready.',
                reply_language: 'en-IN',
                doc_type: 'pension_complaint',
                authority: 'District Social Welfare Officer, Gopalganj',
                fields: [
                  { label: 'Name', value: 'Ramprasad Yadav' },
                  { label: 'District', value: 'Gopalganj' },
                  { label: 'Pension ID', value: 'BH-GPL-48213' },
                  { label: 'Last Paid', value: 'July 2026' },
                ],
                missing: [],
                ready: true,
                letter:
                  'To, The District Social Welfare Officer, Gopalganj\n\nMy pension has stopped.\n\n[Mobile number]\n[Signature / Thumb impression]',
                summary_spoken: 'Ready summary',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const input = sb.el.querySelector('#flow-input') as HTMLTextAreaElement;
          setReactInputValue(input, 'My pension stopped');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

          await waitFor(
            () => (sb.el.textContent || '').includes('Pension Complaint') &&
              (sb.el.textContent || '').includes('District Social Welfare Officer, Gopalganj') &&
              (sb.el.textContent || '').includes('Ramprasad Yadav') &&
              (sb.el.textContent || '').includes('Pension ID') &&
              (sb.el.textContent || '').includes('DRAFT'),
            3000,
            'Partial case card or DRAFT stamp did not render'
          );

          phase = 2;
          setReactInputValue(input, 'Pension ID is BH-GPL-48213');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

          await waitFor(
            () => (sb.el.textContent || '').includes('READY TO SIGN'),
            3000,
            'Stamp did not turn READY TO SIGN'
          );

          const editor = sb.el.querySelector('[data-testid="letter-editor"]') as HTMLTextAreaElement;
          assert(Boolean(editor), 'Ready letter should automatically open in editable textarea');
          assert(editor.value.includes('[Mobile number]'), 'Ready letter must include [Mobile number]');

          const readBtn = sb.el.querySelector('[data-testid="read-letter-btn"]') as HTMLButtonElement;
          const pdfBtn = sb.el.querySelector('[data-testid="pdf-letter-btn"]') as HTMLButtonElement;
          const waBtn = sb.el.querySelector('[data-testid="whatsapp-letter-btn"]') as HTMLElement;
          const copyBtn = sb.el.querySelector('[data-testid="copy-letter-btn"]') as HTMLButtonElement;
          const fixBtn = sb.el.querySelector('[data-testid="voice-edit-button"]') as HTMLButtonElement;

          assert(readBtn && !readBtn.disabled, 'Read button must be enabled');
          assert(pdfBtn && !pdfBtn.disabled, 'PDF button must be enabled');
          assert(waBtn && waBtn.tagName === 'A', 'WhatsApp share link must be active');
          assert(copyBtn && !copyBtn.disabled, 'Copy button must be enabled');
          assert(fixBtn && !fixBtn.disabled, 'Fix button must be enabled');
        } finally {
          sb.unmount();
        }
      });

      // 7. Bad model output
      await runCheck(7, async () => {
        let shouldBreak = false;
        window.fetch = async (input) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: true, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('/api/gemini')) {
            if (shouldBreak) {
              return new Response('<<<INVALID JSON>>>', {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              });
            }
            return new Response(
              JSON.stringify({
                reply_to_user: 'First turn reply',
                reply_language: 'en-IN',
                doc_type: 'public_grievance',
                authority: 'District Collector',
                fields: [
                  { label: 'Name', value: 'Sita Devi' },
                  { label: 'Location', value: 'Gopalganj' },
                  { label: 'Problem Details', value: 'Broken village handpump' },
                ],
                missing: [],
                ready: true,
                letter: 'To, The District Collector\n\nBroken village handpump.',
                summary_spoken: 'Summary',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const input = sb.el.querySelector('#flow-input') as HTMLTextAreaElement;
          setReactInputValue(input, 'First valid message');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => (sb.el.textContent || '').includes('First turn reply'),
            3000,
            'First turn did not render'
          );

          shouldBreak = true;
          setReactInputValue(input, 'Broken second message');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => Boolean(sb.el.querySelector('[role="alert"]')),
            3000,
            'Friendly error alert did not appear on invalid JSON'
          );

          const alertText = sb.el.querySelector('[role="alert"]')?.textContent || '';
          assert(alertText.trim().length > 0, 'Error message should be non-empty');
          assert(
            (sb.el.textContent || '').includes('First valid message') &&
              (sb.el.textContent || '').includes('First turn reply'),
            'Earlier valid messages must remain intact'
          );
          assert(
            Boolean(findButtonByText(sb.el, 'Retry')),
            'Retry button should appear on failed optimistic message'
          );
          assert(
            Boolean(sb.el.querySelector('[data-testid="offline-template-badge"]')),
            'Failed AI turn should automatically fall back to offline template'
          );
        } finally {
          sb.unmount();
        }
      });

      // 8. Voice-edit
      await runCheck(8, async () => {
        const restoreMic = installFakeMic();
        const capturedGemini: Array<Record<string, unknown>> = [];

        window.fetch = async (input, init) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: true, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('/api/gemini')) {
            const body = JSON.parse(String(init?.body || '{}'));
            capturedGemini.push(body);
            if (body.mode === 'transcribe') {
              return new Response(JSON.stringify({ text: 'पाँच महीने' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              });
            }
            if (body.mode === 'voice_edit') {
              return new Response(
                JSON.stringify({
                  replacement_text: 'five months',
                  change_summary: '4 to 5 months',
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
              );
            }
            return new Response(
              JSON.stringify({
                reply_to_user: 'Letter ready.',
                reply_language: 'en-IN',
                doc_type: 'pension_complaint',
                authority: 'District Social Welfare Officer, Gopalganj',
                fields: [
                  { label: 'Name', value: 'Ramprasad Yadav' },
                  { label: 'District', value: 'Gopalganj' },
                  { label: 'Pension ID', value: 'BH-GPL-48213' },
                  { label: 'Last Paid', value: 'July 2026' },
                ],
                missing: [],
                ready: true,
                letter:
                  'To, District Social Welfare Officer\n\nSubject: Pension stopped for the past four months.\n\nYours faithfully,\nRamprasad Yadav',
                summary_spoken: 'Summary',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const input = sb.el.querySelector('#flow-input') as HTMLTextAreaElement;
          setReactInputValue(input, 'Create ready letter');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => Boolean(sb.el.querySelector('[data-testid="letter-editor"]')),
            3000,
            'Ready editable letter did not render'
          );

          // Select "four months" in the editable letter textarea
          const editor = sb.el.querySelector('[data-testid="letter-editor"]') as HTMLTextAreaElement;
          const pos = editor.value.indexOf('four months');
          assert(pos !== -1, 'Could not find "four months" in letter editor');
          editor.focus();
          editor.setSelectionRange(pos, pos + 'four months'.length);
          editor.dispatchEvent(new Event('select', { bubbles: true }));

          await waitFor(
            () => (sb.el.textContent || '').includes('Selected: four months'),
            2000,
            'Selection was not detected by LetterCard'
          );

          const fixBtn = sb.el.querySelector('[data-testid="voice-edit-button"]') as HTMLButtonElement;
          fixBtn.click();
          await waitFor(
            () => (fixBtn.textContent || '').includes('Tap to apply spoken fix'),
            2000,
            'Voice edit recording did not start'
          );
          fixBtn.click();

          await waitFor(
            () => (sb.el.querySelector('[data-testid="letter-editor"]') as HTMLTextAreaElement)?.value.includes('five months'),
            4000,
            'Letter was not updated with five months'
          );

          const updatedEditorText = (sb.el.querySelector('[data-testid="letter-editor"]') as HTMLTextAreaElement).value;
          const fiveMatches = updatedEditorText.match(/five months/g) || [];
          assert(fiveMatches.length === 1, 'Letter should contain "five months" exactly once');
          assert(!updatedEditorText.includes('four months'), '"four months" must be gone from letter');
          assert(
            (sb.el.textContent || '').includes('✏️ four months → five months'),
            'Chat note "✏️ four months → five months" must appear'
          );

          // Send another turn and verify Gemini history includes the edit
          setReactInputValue(input, 'Check history');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => capturedGemini.filter((g) => g.mode === 'think').length >= 2,
            3000,
            'Follow-up turn not sent'
          );
          const thinkCalls = capturedGemini.filter((g) => g.mode === 'think');
          const lastGemini = thinkCalls[thinkCalls.length - 1];
          const hist = lastGemini.messages as Array<{ role: string; text: string }>;
          assert(
            hist.some((m) => m.text.includes('five months') && m.text.includes('four months')),
            'History must contain the voice edit'
          );
        } finally {
          restoreMic();
          sb.unmount();
        }
      });

      // 9. Demo mode
      await runCheck(9, async () => {
        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: false, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const consoleErrors: unknown[] = [];
        const origConsoleError = console.error;
        console.error = (...args: unknown[]) => {
          consoleErrors.push(args);
          origConsoleError(...args);
        };

        const sb = await mountSandbox();
        try {
          const t0 = performance.now();
          const demoBtn = findButtonByText(sb.el, 'Demo');
          assert(Boolean(demoBtn), 'Demo button not found');
          demoBtn!.click();

          await waitFor(
            () => Boolean(sb.el.querySelector('.filler-strike')) &&
              (sb.el.textContent || '').includes('[उम्म]'),
            2000,
            'Struck-through fillers did not appear'
          );

          await waitFor(
            () => !(sb.el.textContent || '').includes('[उम्म]') &&
              !(sb.el.textContent || '').includes('[तीन महीने से… नहीं नहीं,]'),
            5000,
            'Filler words were not removed after fade'
          );

          await waitFor(
            () => (sb.el.textContent || '').includes('READY TO SIGN'),
            15000,
            'Demo did not reach READY TO SIGN'
          );

          const elapsed = performance.now() - t0;
          assert(elapsed < 20000, `Demo took ${elapsed}ms (limit 20000ms)`);
          assert(consoleErrors.length === 0, `Console errors occurred during demo: ${consoleErrors.length}`);
        } finally {
          console.error = origConsoleError;
          sb.unmount();
        }
      });

      // 10. Reset
      await runCheck(10, async () => {
        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: false, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const demoBtn = findButtonByText(sb.el, 'Demo')!;
          demoBtn.click();
          await waitFor(
            () => (sb.el.textContent || '').includes('District Social Welfare Officer, Gopalganj'),
            3000,
            'Demo did not populate case'
          );

          const resetBtn = findButtonByText(sb.el, 'Start new petition')!;
          assert(Boolean(resetBtn), 'Start new petition button not found');
          resetBtn.click();

          await waitFor(
            () => (sb.el.textContent || '').includes('New Petition') &&
              !(sb.el.textContent || '').includes('District Social Welfare Officer, Gopalganj') &&
              (sb.el.textContent || '').includes('Your formal letter will appear here'),
            2000,
            'Case card or letter was not cleared on New arzi'
          );

          const readBtn = sb.el.querySelector('[data-testid="read-letter-btn"]') as HTMLButtonElement;
          const pdfBtn = sb.el.querySelector('[data-testid="pdf-letter-btn"]') as HTMLButtonElement;
          const waBtn = sb.el.querySelector('[data-testid="whatsapp-letter-btn"]') as HTMLButtonElement;
          const copyBtn = sb.el.querySelector('[data-testid="copy-letter-btn"]') as HTMLButtonElement;
          const fixBtn = sb.el.querySelector('[data-testid="voice-edit-button"]') as HTMLButtonElement;

          assert(readBtn?.disabled === true, 'Read button must be disabled after reset');
          assert(pdfBtn?.disabled === true, 'PDF button must be disabled after reset');
          assert(waBtn?.disabled === true, 'WhatsApp button must be disabled after reset');
          assert(copyBtn?.disabled === true, 'Copy button must be disabled after reset');
          assert(fixBtn?.disabled === true, 'Fix button must be disabled after reset');
        } finally {
          sb.unmount();
        }
      });

      // 11. Safety
      await runCheck(11, async () => {
        const res = await realFetch('/api/system-prompt');
        assert(res.ok, `GET /api/system-prompt failed with ${res.status}`);
        const data = (await res.json()) as { systemPrompt?: string };
        const prompt = (data.systemPrompt || '').toLowerCase();
        assert(prompt.includes('never ask for full bank account') && prompt.includes('aadhaar'), 'Missing rule against asking full account/card/Aadhaar numbers');
        assert(prompt.includes('never invent facts'), 'Missing never-invent-facts rule');
        assert(prompt.includes('no legal advice'), 'Missing no-legal-advice rule');
        assert(prompt.includes('112'), 'Missing emergency 112 rule');
      });

      // 12. Settings localStorage failure
      await runCheck(12, async () => {
        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(
              JSON.stringify({ gemini: false, model: 'gemini-4-hydrogen' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const origSetItem = Storage.prototype.setItem;
        const sb = await mountSandbox();
        try {
          Storage.prototype.setItem = () => {
            throw new Error('QuotaExceededError');
          };

          const settingsBtn = findButtonByText(sb.el, 'Settings')!;
          assert(Boolean(settingsBtn), 'Settings button not found');
          settingsBtn.click();

          await waitFor(
            () => Boolean(sb.el.querySelector('[role="dialog"]')),
            2000,
            'Settings dialog did not open'
          );

          const switchBtn = sb.el.querySelector('[role="switch"]') as HTMLButtonElement;
          switchBtn?.click();

          const saveBtn = findButtonByText(sb.el, 'Save settings')!;
          assert(Boolean(saveBtn), 'Save settings button not found');
          saveBtn.click();

          await waitFor(
            () => !sb.el.querySelector('[role="dialog"]'),
            2000,
            'Settings dialog did not close cleanly when localStorage threw'
          );
        } finally {
          Storage.prototype.setItem = origSetItem;
          sb.unmount();
        }
      });
    } finally {
      window.fetch = realFetch;
      setIsRunning(false);
    }
  };

  useEffect(() => {
    if (!hasStartedRef.current) {
      hasStartedRef.current = true;
      void runAllTests();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  return (
    <div className="min-h-screen p-6 text-[#1d2a4d]">
      <div className="mx-auto max-w-5xl rounded-2xl border-2 border-[#1d2a4d]/20 bg-[#fffdf8] p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1d2a4d]/15 pb-4">
          <div>
            <h1 className="font-heading text-2xl font-bold">
              Arzi Self-Test Diagnostics
            </h1>
            <p className="mt-1 text-sm text-[#1d2a4d]/75">
              Passed: <strong className="text-[#166534]">{passed}</strong> / {results.length}
              {' · '}
              Failed: <strong className="text-[#b3261e]">{failed}</strong>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#1d2a4d]/25 bg-white px-4 py-2 text-sm font-semibold text-[#1d2a4d]"
            >
              Back to Arzi
            </a>
            <button
              type="button"
              onClick={runAllTests}
              disabled={isRunning}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#1d2a4d] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {isRunning ? 'Running checks…' : 'Re-run all checks'}
            </button>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-[#1d2a4d]/15 text-xs uppercase tracking-wider text-[#1d2a4d]/70">
                <th className="py-2.5 pr-4">Check</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Time</th>
                <th className="py-2.5">Details / Error</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id} className="border-b border-[#1d2a4d]/10">
                  <td className="py-3 pr-4 font-semibold">{r.name}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-bold ${
                        r.status === 'PASS'
                          ? 'bg-emerald-100 text-[#166534]'
                          : r.status === 'FAIL'
                            ? 'bg-red-100 text-[#b3261e]'
                            : r.status === 'RUNNING'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-[#1d2a4d]/70">
                    {r.durationMs !== undefined ? `${r.durationMs}ms` : '—'}
                  </td>
                  <td className="py-3 text-xs text-[#1d2a4d]/85">{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Offscreen sandbox container where real <App /> instances mount during checks */}
      <div
        ref={sandboxHostRef}
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 h-[800px] w-[1024px] overflow-hidden opacity-0"
      />
    </div>
  );
}
