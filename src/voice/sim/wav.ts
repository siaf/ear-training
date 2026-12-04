// Reads a WAV file's samples (16-bit, 24-bit or 32-bit float PCM), first channel only.
// For running recordings through the detector in the bench: see scripts/voice-bench.ts.

export interface Wav {
  sampleRate: number;
  audio: Float32Array;
}

export function parseWav(bytes: Uint8Array): Wav {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file');
  let format = 1, channels = 1, sampleRate = 44100, bits = 16;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ') {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
      // WAVE_FORMAT_EXTENSIBLE keeps the real format in its sub-format field.
      if (format === 0xfffe && size >= 26) format = view.getUint16(body + 24, true);
    } else if (id === 'data') {
      const bytesPer = bits / 8;
      const frames = Math.floor(Math.min(size, bytes.length - body) / (bytesPer * channels));
      const audio = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        const p = body + i * bytesPer * channels;
        if (format === 3) audio[i] = bits === 64 ? view.getFloat64(p, true) : view.getFloat32(p, true);
        else if (bits === 16) audio[i] = view.getInt16(p, true) / 32768;
        else if (bits === 24) audio[i] = ((view.getInt8(p + 2) << 16) | (bytes[p + 1] << 8) | bytes[p]) / 8388608;
        else if (bits === 32) audio[i] = view.getInt32(p, true) / 2147483648;
        else if (bits === 8) audio[i] = (bytes[p] - 128) / 128;
        else throw new Error(`Unsupported WAV: ${bits}-bit`);
      }
      return { sampleRate, audio };
    }
    at = body + size + (size % 2);
  }
  throw new Error('WAV has no data');
}
