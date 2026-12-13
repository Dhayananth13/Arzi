import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePcm16Wav } from '../src/utils/wav.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

if (fs.existsSync(path.join(ROOT_DIR, '.env'))) {
  throw new Error(
    'A .env file exists in the repository root. Remove or move .env before running tests so clean-env key checks are valid.'
  );
}

function startServer(port, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server.js')], {
      cwd: ROOT_DIR,
      env: {
        PATH: process.env.PATH || '',
        NODE_ENV: 'production',
        PORT: String(port),
        ...extraEnv,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGTERM');
        reject(
          new Error(
            `Timed out waiting for server on port ${port} to log "running". stdout=${stdout} stderr=${stderr}`
          )
        );
      }
    }, 10000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (!settled && stdout.toLowerCase().includes('running')) {
        settled = true;
        clearTimeout(timer);
        resolve(child);
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(
          new Error(
            `Server on port ${port} exited early with code ${code}. stdout=${stdout} stderr=${stderr}`
          )
        );
      }
    });
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    if (!child || child.killed) {
      resolve();
      return;
    }
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
    setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
      resolve();
    }, 2000);
  });
}

test('Server smoke tests with no keys (port 3901)', async (t) => {
  const server = await startServer(3901);
  t.after(() => stopServer(server));

  await t.test('GET / returns 200 and contains <title>Arzi', async () => {
    const res = await fetch('http://127.0.0.1:3901/');
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('<title>Arzi'), 'HTML must include <title>Arzi');
  });

  await t.test('GET /api/health returns { gemini: false, model }', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/health');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { gemini: false, model: 'gemini-3.5-flash-lite' });
  });

  await t.test('POST /api/gemini ignores client x-gemini-key and returns 400 key not set when env unset', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'user-supplied-key-must-be-ignored',
      },
      body: '{}',
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.deepEqual(body, { error: 'key not set', key: 'GEMINI_API_KEY' });
  });

  await t.test('GET /api/assets-manifest returns cached asset map', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/assets-manifest');
    assert.equal(res.status, 200);
    assert.ok(
      (res.headers.get('cache-control') || '').includes('max-age='),
      'assets-manifest must include Cache-Control max-age'
    );
    const body = await res.json();
    assert.equal(typeof body.assets, 'object');
    assert.equal(body.assets['/assets/aistudio/hero-loop_afa60754.mp4'], 'video/mp4');
  });

  await t.test('POST /api/tts with {} returns 400 key not set', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'नमस्ते', language: 'hi-IN' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.deepEqual(body, { error: 'key not set', key: 'GEMINI_API_KEY' });
  });

  await t.test('GET /api/system-prompt includes Section 19(1) RTI First Appeal rule', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/system-prompt');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.ok(body.systemPrompt.includes('Section 19(1)'), 'Missing Section 19(1) RTI First Appeal rule');
    assert.ok(body.systemPrompt.includes('First Appellate Authority'), 'Missing First Appellate Authority rule');
  });

  await t.test('PWA manifest, service worker, and icons are served cleanly', async () => {
    const manifestRes = await fetch('http://127.0.0.1:3901/manifest.webmanifest');
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.name, 'Arzi');
    assert.equal(manifest.theme_color, '#F54D34');
    assert.equal(manifest.display, 'standalone');
    assert.ok(
      manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'),
      'Manifest must include 192x192 icon'
    );
    assert.ok(
      manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'),
      'Manifest must include 512x512 maskable icon'
    );

    const swRes = await fetch('http://127.0.0.1:3901/sw.js');
    assert.equal(swRes.status, 200);
    assert.ok((swRes.headers.get('cache-control') || '').includes('no-cache'));
    const swText = await swRes.text();
    assert.ok(swText.includes('arzi-shell-'));

    const iconRes = await fetch('http://127.0.0.1:3901/pwa-192x192.png');
    assert.equal(iconRes.status, 200);
    const iconBytes = new Uint8Array(await iconRes.arrayBuffer());
    assert.equal(iconBytes[0], 137);
    assert.equal(iconBytes[1], 80); // 'P'
    assert.equal(iconBytes[2], 78); // 'N'
    assert.equal(iconBytes[3], 71); // 'G'
  });

  await t.test('Unknown API route returns 404', async () => {
    const res = await fetch('http://127.0.0.1:3901/api/does-not-exist');
    assert.equal(res.status, 404);
  });
});

test('Placeholder "your-" keys count as not set (port 3902)', async (t) => {
  const server = await startServer(3902, {
    GEMINI_API_KEY: 'your-gemini-api-key',
  });
  t.after(() => stopServer(server));

  const healthRes = await fetch('http://127.0.0.1:3902/api/health');
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), {
    gemini: false,
    model: 'gemini-3.5-flash-lite',
  });

  const geminiRes = await fetch('http://127.0.0.1:3902/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(geminiRes.status, 400);
  assert.deepEqual(await geminiRes.json(), {
    error: 'key not set',
    key: 'GEMINI_API_KEY',
  });

  const ttsRes = await fetch('http://127.0.0.1:3902/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Hello', language: 'en-IN' }),
  });
  assert.equal(ttsRes.status, 400);
  assert.deepEqual(await ttsRes.json(), {
    error: 'key not set',
    key: 'GEMINI_API_KEY',
  });
});

test('WAV encoder produces valid 16 kHz mono 16-bit PCM header', () => {
  const sampleRate = 16000;
  const samples = new Float32Array(sampleRate);
  for (let i = 0; i < sampleRate; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }

  const buffer = encodePcm16Wav(samples, sampleRate);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);

  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  assert.equal(view.getUint16(20, true), 1); // PCM format
  assert.equal(view.getUint16(22, true), 1); // Mono
  assert.equal(view.getUint32(24, true), 16000); // Sample rate
  assert.equal(view.getUint16(34, true), 16); // Bits per sample
  assert.equal(buffer.byteLength, 44 + 32000);
});

test('Repository configuration invariants (docker-compose.yml and .gitignore)', () => {
  const compose = fs.readFileSync(
    path.join(ROOT_DIR, 'docker-compose.yml'),
    'utf8'
  );
  assert.ok(compose.includes('3000:3000'), 'docker-compose.yml must map 3000:3000');
  assert.ok(
    compose.includes('GEMINI_API_KEY=${GEMINI_API_KEY:-}'),
    'docker-compose.yml must default GEMINI_API_KEY to empty'
  );

  const gitignore = fs.readFileSync(path.join(ROOT_DIR, '.gitignore'), 'utf8');
  assert.ok(gitignore.includes('.env'), '.gitignore must ignore .env');
});
