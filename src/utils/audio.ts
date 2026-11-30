/**
 * Audio capture, 16 kHz mono resampling via OfflineAudioContext,
 * 16-bit PCM WAV encoding, and base64 serialization for Wispr Flow & Gemini.
 */

import { encodePcm16Wav } from './wav.js';

export { encodePcm16Wav };

export interface ActiveRecording {
  stop: () => Promise<string>;
  cancel: () => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function blobTo16kMonoWavBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();

  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const targetSampleRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offlineCtx = new OfflineAudioContext(1, frameCount, targetSampleRate);

    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const channelData = rendered.getChannelData(0);
    const wavBuffer = encodePcm16Wav(channelData, targetSampleRate);
    return arrayBufferToBase64(wavBuffer);
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

export async function startMicRecording(): Promise<ActiveRecording> {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    throw new Error(
      'Microphone requires a secure context (HTTPS or localhost). Open via HTTPS/localhost, or type below.'
    );
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Microphone capture (getUserMedia) is unavailable in this browser or context. Please use HTTPS/localhost or type below.'
    );
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
  } catch (err) {
    const domErr = err as { name?: string; message?: string };
    if (
      domErr?.name === 'NotAllowedError' ||
      domErr?.name === 'PermissionDeniedError'
    ) {
      throw new Error(
        'Microphone permission denied. Please allow microphone access in your browser settings and tap again.'
      );
    }
    if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
      throw new Error('No microphone was found on this device.');
    }
    throw new Error(
      domErr?.message || 'Could not access microphone. Please check permissions.'
    );
  }

  const mimeTypes = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  const supportedMimeType = mimeTypes.find((type) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
  );

  const recorder = supportedMimeType
    ? new MediaRecorder(stream, { mimeType: supportedMimeType })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  recorder.start(200);

  const cleanupStream = () => {
    stream.getTracks().forEach((track) => track.stop());
  };

  return {
    stop: () =>
      new Promise<string>((resolve, reject) => {
        recorder.onerror = () => {
          cleanupStream();
          reject(new Error('Recording failed.'));
        };

        recorder.onstop = async () => {
          cleanupStream();
          try {
            const audioBlob = new Blob(chunks, {
              type: recorder.mimeType || 'audio/webm',
            });
            const wavBase64 = await blobTo16kMonoWavBase64(audioBlob);
            resolve(wavBase64);
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Failed to encode WAV audio.'));
          }
        };

        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          cleanupStream();
          reject(new Error('Recorder already stopped.'));
        }
      }),
    cancel: () => {
      if (recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
      cleanupStream();
    },
  };
}
