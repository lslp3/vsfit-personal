/**
 * Gera tons PCM (WAV) em tempo de execução e grava no cache — zero assets externos.
 * Cada som está amarrado a um evento visível na tela.
 */
import * as FileSystem from 'expo-file-system';
import { Audio } from 'expo-av';
import { Platform } from 'react-native';

export type ToneName = 'tick' | 'go' | 'rest' | 'drop' | 'done' | 'rep';

const SR = 22050;

function synth(spec: { f: number; d: number; type?: 'sine' | 'square'; g?: number; at?: number }[]): Float32Array {
  const total = spec.reduce((m, s) => Math.max(m, (s.at ?? 0) + s.d), 0);
  const len = Math.ceil(total * SR);
  const out = new Float32Array(len);
  for (const s of spec) {
    const start = Math.floor((s.at ?? 0) * SR);
    const n = Math.floor(s.d * SR);
    const g = s.g ?? 0.28;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.min(1, i / (SR * 0.008)) * Math.exp(-t * (3.2 / s.d));
      const ph = 2 * Math.PI * s.f * t;
      const v = s.type === 'square' ? (Math.sin(ph) >= 0 ? 1 : -1) * 0.6 : Math.sin(ph);
      const idx = start + i;
      if (idx < len) out[idx] += v * env * g;
    }
  }
  return out;
}

function wavBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const dv = new DataView(bytes.buffer);
  const str = (off: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CH)));
  return globalThis.btoa(bin);
}

const SPECS: Record<ToneName, { f: number; d: number; type?: 'sine' | 'square'; g?: number; at?: number }[]> = {
  tick: [{ f: 1250, d: 0.07, g: 0.22 }],
  rep: [{ f: 980, d: 0.05, g: 0.16 }],
  go: [{ f: 880, d: 0.1 }, { f: 1320, d: 0.16, at: 0.1 }],
  rest: [{ f: 540, d: 0.13 }, { f: 400, d: 0.2, at: 0.13 }],
  drop: [{ f: 240, d: 0.13, type: 'square', g: 0.2 }, { f: 190, d: 0.18, type: 'square', g: 0.18, at: 0.09 }],
  done: [523, 659, 784, 1047].map((f, i) => ({ f, d: 0.2, at: i * 0.11, g: 0.26 })),
};

const cache = new Map<ToneName, Audio.Sound>();
let ready = false;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
  if (!v) cache.forEach((s) => { s.stopAsync().catch(() => {}); });
}

export async function initAudio(): Promise<void> {
  if (ready) return;
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    const dir = `${FileSystem.cacheDirectory}forja-tones/`;
    if (Platform.OS !== 'web') {
      const info = await FileSystem.getInfoAsync(dir);
      if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    }
    for (const name of Object.keys(SPECS) as ToneName[]) {
      const b64 = wavBase64(synth(SPECS[name]));
      let uri: string;
      if (Platform.OS === 'web') uri = `data:audio/wav;base64,${b64}`;
      else {
        uri = `${dir}${name}.wav`;
        await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
      }
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false, volume: 0.9 });
      cache.set(name, sound);
    }
    ready = true;
  } catch {
    ready = false; // degrada silenciosamente: haptics + visual continuam
  }
}

export function playTone(name: ToneName) {
  if (!enabled || !ready) return;
  const s = cache.get(name);
  if (!s) return;
  s.setPositionAsync(0).then(() => s.playAsync()).catch(() => {});
}

export async function disposeAudio() {
  for (const s of cache.values()) { try { await s.unloadAsync(); } catch {} }
  cache.clear();
  ready = false;
}