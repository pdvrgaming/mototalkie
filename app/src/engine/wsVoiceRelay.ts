export const WS_VOICE_SAMPLE_RATE = 16000;

/**
 * Downsamples a Float32 audio buffer to 16 kHz mono Int16 PCM and base64-encodes it
 * for ultra-low-overhead TCP WebSocket / DataChannel fallback transport.
 */
export function encodePcm16Base64(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = WS_VOICE_SAMPLE_RATE
): string {
  if (!samples || samples.length === 0 || inputSampleRate <= 0 || targetSampleRate <= 0) {
    return "";
  }
  const ratio = inputSampleRate / targetSampleRate;
  const outLength = ratio <= 1.01 ? samples.length : Math.max(1, Math.floor(samples.length / ratio));
  const pcm = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    let val: number;
    if (ratio <= 1.01) {
      val = samples[i];
    } else {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(samples.length - 1, idx0 + 1);
      const frac = srcIdx - idx0;
      val = samples[idx0] * (1 - frac) + samples[idx1] * frac;
    }
    const clipped = val < -1 ? -1 : val > 1 ? 1 : val;
    pcm[i] = clipped < 0 ? Math.round(clipped * 0x8000) : Math.round(clipped * 0x7fff);
  }

  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes a base64 Int16 PCM payload back into normalized Float32 samples [-1, 1].
 */
export function decodePcm16Base64(base64: string): Float32Array {
  if (!base64) return new Float32Array(0);
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const alignedLen = len - (len % 2);
  const view = new DataView(bytes.buffer, 0, alignedLen);
  const sampleCount = alignedLen / 2;
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Elects the deterministic next host from active roster entries when the current host drops.
 */
export function electNextHostPeer(
  roster: Array<{ peerId: string; role: "HOST" | "UNIT"; joinedAt?: number }>,
  droppedHostId: string | null
): { peerId: string; role: "HOST" | "UNIT"; joinedAt?: number } | null {
  const candidates = roster.filter((r) => r.peerId !== droppedHostId);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const ja = typeof a.joinedAt === "number" ? a.joinedAt : Number.MAX_SAFE_INTEGER;
    const jb = typeof b.joinedAt === "number" ? b.joinedAt : Number.MAX_SAFE_INTEGER;
    if (ja !== jb) return ja - jb;
    return a.peerId.localeCompare(b.peerId);
  });
  return candidates[0];
}
