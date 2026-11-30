import { useEffect, useRef, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import App from '../App';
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
  { id: 3, name: '3. Key states (missing keys & Browser pill)', status: 'PENDING', message: '' },
  { id: 4, name: '4. Engine fallback (Gemini vs Wispr Flow)', status: 'PENDING', message: '' },
  { id: 5, name: '5. Wispr payload & context limits', status: 'PENDING', message: '' },
  { id: 6, name: '6. Gemini schema, DRAFT → READY TO SIGN & buttons', status: 'PENDING', message: '' },
  { id: 7, name: '7. Bad model output resilience', status: 'PENDING', message: '' },
  { id: 8, name: '8. Voice-edit selection, Wispr textbox & history', status: 'PENDING', message: '' },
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

function setReactInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set;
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
      } catch {
        // ignore
      }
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

      // 3. Key states
      await runCheck(3, async () => {
        window.fetch = async (input) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: false, gemini: false }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (url.includes('/api/gemini')) {
            return new Response(
              JSON.stringify({ error: 'key not set', key: 'GEMINI_API_KEY' }),
              { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          await waitFor(
            () => (sb.el.textContent || '').includes('Gemini key not set'),
            3000,
            'Yellow key not set banner did not appear'
          );
          const pill = sb.el.querySelector('[data-testid="speech-engine-pill"]');
          assert(
            Boolean(pill && (pill.textContent || '').includes('Browser')),
            `Expected speech pill to show Browser, got "${pill?.textContent}"`
          );

          const input = sb.el.querySelector('#type-instead-input') as HTMLInputElement;
          assert(Boolean(input), 'Type instead input not found');
          setReactInputValue(input, 'My pension stopped');
          const form = input.closest('form')!;
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

          await waitFor(
            () => (sb.el.textContent || '').toLowerCase().includes('key not set') &&
              (sb.el.textContent || '').includes('My pension stopped'),
            3000,
            'Expected Key not set reply after sending typed message'
          );
        } finally {
          sb.unmount();
        }
      });

      // 4. Engine fallback
      await runCheck(4, async () => {
        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: false, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response('{}', { status: 200 });
        };
        const sb1 = await mountSandbox();
        try {
          await waitFor(
            () => (sb1.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Gemini'),
            3000,
            'Expected Gemini engine when wispr=false, gemini=true'
          );
        } finally {
          sb1.unmount();
        }

        window.fetch = async (input) => {
          if (String(input).includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: true, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response('{}', { status: 200 });
        };
        const sb2 = await mountSandbox();
        try {
          await waitFor(
            () => (sb2.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Wispr Flow'),
            3000,
            'Expected Wispr Flow engine when wispr=true, gemini=true'
          );
        } finally {
          sb2.unmount();
        }
      });

      // 5. Wispr payload
      await runCheck(5, async () => {
        const restoreMic = installFakeMic();
        const capturedWisprBodies: Array<Record<string, unknown>> = [];
        let turnCount = 0;

        window.fetch = async (input, init) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: true, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (url.includes('/api/wispr')) {
            const parsed = JSON.parse(String(init?.body || '{}'));
            capturedWisprBodies.push(parsed);
            return new Response(
              JSON.stringify({ text: `Turn ${capturedWisprBodies.length} spoken text` }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('/api/gemini')) {
            turnCount += 1;
            return new Response(
              JSON.stringify({
                reply_to_user: `Arzi reply ${turnCount}`,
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
            (sb.el.querySelector('[data-testid="speech-engine-pill"]')?.textContent || '').includes('Wispr Flow')
          );

          // Populate 5 typed turns (10 messages total) so we also verify the 8-message cap
          for (let i = 0; i < 5; i += 1) {
            const input = sb.el.querySelector('#type-instead-input') as HTMLInputElement;
            setReactInputValue(input, `Typed turn ${i + 1}`);
            input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            const expectedCount = i + 1;
            await waitFor(
              () => turnCount === expectedCount && !input.disabled,
              3000,
              `Typed turn ${i + 1} did not complete`
            );
          }

          // Now record fake audio via mic button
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
            () => capturedWisprBodies.length === 1,
            4000,
            'Wispr request was not sent'
          );

          const payload = capturedWisprBodies[0];
          const langs = payload.language as string[];
          assert(
            Array.isArray(langs) && langs.join(',') === 'hi,en',
            `Expected language ['hi','en'], got ${JSON.stringify(langs)}`
          );
          const ctx = payload.context as Record<string, unknown>;
          assert((ctx.app as Record<string, unknown>)?.name === 'Arzi', 'context.app.name must be Arzi');
          const dict = ctx.dictionary_context as string[];
          assert(Array.isArray(dict) && dict.includes('PIO'), 'dictionary_context must include PIO');
          assert(
            dict.some((t) => t.includes('Ramprasad Yadav')),
            `dictionary_context must include collected name, got ${JSON.stringify(dict)}`
          );
          assert(
            !dict.some((t) => t.includes('July 2026')),
            `dictionary_context must not include dates like July 2026, got ${JSON.stringify(dict)}`
          );
          const conv = ctx.conversation as { messages: Array<{ role: string; content: string }> };
          assert(
            Array.isArray(conv?.messages) && conv.messages.length <= 8 && conv.messages.length > 0,
            `Expected 1..8 conversation messages, got ${conv?.messages?.length}`
          );
          assert(
            conv.messages.every((m) => m.role === 'user' || m.role === 'assistant'),
            'Every conversation message role must be user or assistant'
          );
          assert(ctx.user_first_name === 'Ramprasad', `Expected user_first_name Ramprasad, got ${ctx.user_first_name}`);
          assert(
            typeof ctx.content_text === 'string' && ctx.content_text.includes('District Social Welfare Officer'),
            'Expected content_text to contain current letter'
          );
        } finally {
          restoreMic();
          sb.unmount();
        }
      });

      // 6. Gemini schema
      await runCheck(6, async () => {
        let phase = 1;
        window.fetch = async (input) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: false, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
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
                  { label: 'Pension ID', value: 'BH-GPL-48213' },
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
          const input = sb.el.querySelector('#type-instead-input') as HTMLInputElement;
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

          const paper = sb.el.querySelector('[data-testid="letter-paper"]');
          assert(Boolean(paper), 'Letter paper element not rendered');
          const placeholderBtn = Array.from(paper!.querySelectorAll('button')).find((b) =>
            (b.textContent || '').includes('[Mobile number]')
          );
          assert(Boolean(placeholderBtn), 'Highlighted [Mobile number] placeholder not found');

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
            return new Response(JSON.stringify({ wispr: false, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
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
                fields: [{ label: 'Name', value: 'Sita Devi' }],
                missing: [],
                ready: true,
                letter: 'To, The District Collector',
                summary_spoken: 'Summary',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response('{}', { status: 404 });
        };

        const sb = await mountSandbox();
        try {
          const input = sb.el.querySelector('#type-instead-input') as HTMLInputElement;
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
            !(sb.el.textContent || '').includes('Broken second message'),
            'Broken turn must not be added to history'
          );
        } finally {
          sb.unmount();
        }
      });

      // 8. Voice-edit
      await runCheck(8, async () => {
        const restoreMic = installFakeMic();
        const capturedWispr: Array<Record<string, unknown>> = [];
        const capturedGemini: Array<Record<string, unknown>> = [];

        window.fetch = async (input, init) => {
          const url = String(input);
          if (url.includes('/api/health')) {
            return new Response(JSON.stringify({ wispr: true, gemini: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (url.includes('/api/wispr')) {
            capturedWispr.push(JSON.parse(String(init?.body || '{}')));
            return new Response(JSON.stringify({ text: 'पाँच महीने' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (url.includes('/api/gemini')) {
            const body = JSON.parse(String(init?.body || '{}'));
            capturedGemini.push(body);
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
                fields: [{ label: 'Name', value: 'Ramprasad Yadav' }],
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
          const input = sb.el.querySelector('#type-instead-input') as HTMLInputElement;
          setReactInputValue(input, 'Create ready letter');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(
            () => (sb.el.querySelector('[data-testid="letter-paper"]')?.textContent || '').includes('four months'),
            3000,
            'Ready letter did not render'
          );

          // Programmatically select "four months" in the paper element
          const paper = sb.el.querySelector('[data-testid="letter-paper"]') as HTMLElement;
          const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
          let targetNode: Text | null = null;
          let idx = -1;
          while (walker.nextNode()) {
            const node = walker.currentNode as Text;
            const pos = (node.textContent || '').indexOf('four months');
            if (pos !== -1) {
              targetNode = node;
              idx = pos;
              break;
            }
          }
          assert(Boolean(targetNode) && idx !== -1, 'Could not find "four months" text node');

          const range = document.createRange();
          range.setStart(targetNode!, idx);
          range.setEnd(targetNode!, idx + 'four months'.length);
          const sel = window.getSelection()!;
          sel.removeAllRanges();
          sel.addRange(range);
          document.dispatchEvent(new Event('selectionchange'));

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
            () => (sb.el.querySelector('[data-testid="letter-paper"]')?.textContent || '').includes('five months'),
            4000,
            'Letter was not updated with five months'
          );

          assert(capturedWispr.length === 1, 'Expected 1 Wispr request during voice edit');
          const tb = (capturedWispr[0].context as Record<string, unknown>)?.textbox_contents as Record<string, string>;
          assert(tb?.selected_text === 'four months', `Expected selected_text "four months", got ${tb?.selected_text}`);
          assert(typeof tb?.before_text === 'string' && tb.before_text.length > 0, 'Expected non-empty before_text');
          assert(typeof tb?.after_text === 'string' && tb.after_text.length > 0, 'Expected non-empty after_text');

          const updatedPaperText = sb.el.querySelector('[data-testid="letter-paper"]')?.textContent || '';
          const fiveMatches = updatedPaperText.match(/five months/g) || [];
          assert(fiveMatches.length === 1, 'Letter should contain "five months" exactly once');
          assert(!updatedPaperText.includes('four months'), '"four months" must be gone from letter');
          assert(
            (sb.el.textContent || '').includes('✏️ four months → five months'),
            'Chat note "✏️ four months → five months" must appear'
          );

          // Send another turn and verify Gemini history includes the edit
          setReactInputValue(input, 'Check history');
          input.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
          await waitFor(() => capturedGemini.length >= 3, 3000, 'Follow-up turn not sent');
          const lastGemini = capturedGemini[capturedGemini.length - 1];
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
            return new Response(JSON.stringify({ wispr: false, gemini: false }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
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
            return new Response(JSON.stringify({ wispr: false, gemini: false }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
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

          const resetBtn = findButtonByText(sb.el, 'New arzi')!;
          assert(Boolean(resetBtn), 'New arzi button not found');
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
            return new Response(JSON.stringify({ wispr: false, gemini: false }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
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
