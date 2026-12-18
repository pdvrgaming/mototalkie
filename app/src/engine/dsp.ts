import type { DspPreset, DspState } from "../types/radio";

export interface VoiceEffectSpec {
  label: string;
  semitones: number; // -12..+12 true dual-tap OLA pitch shift
  hpf: number;
  lpf: number;
  formant1Freq: number;
  formant1Gain: number;
  formant1Q: number;
  formant2Freq: number;
  formant2Gain: number;
  formant2Q: number;
  ringHz: number;
  ringDepth: number;
  ringWave: OscillatorType;
  reverbMs: number;
  reverbMs2: number;
  reverbFeedback: number;
  reverbMix: number;
  noise: number;
  comp: boolean;
  squelch: boolean;
}

export const VOICE_PRESETS: Record<DspPreset, VoiceEffectSpec> = {
  BYPASS: {
    label: "CLEAN",
    semitones: 0,
    hpf: 80,
    lpf: 8500,
    formant1Freq: 1000,
    formant1Gain: 0,
    formant1Q: 1.0,
    formant2Freq: 2500,
    formant2Gain: 0,
    formant2Q: 1.0,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 12,
    reverbMs2: 24,
    reverbFeedback: 0,
    reverbMix: 0,
    noise: 0,
    comp: false,
    squelch: false
  },
  ROBOT: {
    label: "ROBOT",
    semitones: 0,
    hpf: 260,
    lpf: 3400,
    formant1Freq: 950,
    formant1Gain: 9,
    formant1Q: 2.4,
    formant2Freq: 2150,
    formant2Gain: 8,
    formant2Q: 2.1,
    ringHz: 64,
    ringDepth: 0.78,
    ringWave: "square",
    reverbMs: 9,
    reverbMs2: 19,
    reverbFeedback: 0.58,
    reverbMix: 0.45,
    noise: 0,
    comp: true,
    squelch: false
  },
  CHIPMUNK: {
    label: "CHIPMUNK",
    semitones: 8.5,
    hpf: 420,
    lpf: 8200,
    formant1Freq: 2150,
    formant1Gain: 10,
    formant1Q: 1.8,
    formant2Freq: 3400,
    formant2Gain: 11,
    formant2Q: 1.6,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 14,
    reverbMs2: 28,
    reverbFeedback: 0.1,
    reverbMix: 0.06,
    noise: 0,
    comp: true,
    squelch: false
  },
  MONSTER: {
    label: "MONSTER",
    semitones: -7.5,
    hpf: 65,
    lpf: 1850,
    formant1Freq: 165,
    formant1Gain: 13,
    formant1Q: 1.3,
    formant2Freq: 680,
    formant2Gain: 6,
    formant2Q: 1.4,
    ringHz: 24,
    ringDepth: 0.28,
    ringWave: "sawtooth",
    reverbMs: 42,
    reverbMs2: 78,
    reverbFeedback: 0.42,
    reverbMix: 0.36,
    noise: 0,
    comp: true,
    squelch: false
  },
  ALIEN: {
    label: "ALIEN",
    semitones: 4.0,
    hpf: 240,
    lpf: 6500,
    formant1Freq: 1450,
    formant1Gain: 10,
    formant1Q: 3.0,
    formant2Freq: 2850,
    formant2Gain: 11,
    formant2Q: 2.8,
    ringHz: 96,
    ringDepth: 0.56,
    ringWave: "sine",
    reverbMs: 26,
    reverbMs2: 53,
    reverbFeedback: 0.52,
    reverbMix: 0.48,
    noise: 0,
    comp: true,
    squelch: false
  },
  WALKIE: {
    label: "WALKIE",
    semitones: 0,
    hpf: 500,
    lpf: 2450,
    formant1Freq: 1550,
    formant1Gain: 9,
    formant1Q: 1.7,
    formant2Freq: 2250,
    formant2Gain: 5,
    formant2Q: 2.0,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 10,
    reverbMs2: 18,
    reverbFeedback: 0.14,
    reverbMix: 0.12,
    noise: 12,
    comp: true,
    squelch: true
  },
  GHOST: {
    label: "GHOST",
    semitones: -2.8,
    hpf: 260,
    lpf: 3600,
    formant1Freq: 680,
    formant1Gain: 7,
    formant1Q: 2.2,
    formant2Freq: 1950,
    formant2Gain: 6,
    formant2Q: 2.0,
    ringHz: 7,
    ringDepth: 0.24,
    ringWave: "sine",
    reverbMs: 135,
    reverbMs2: 225,
    reverbFeedback: 0.58,
    reverbMix: 0.65,
    noise: 2,
    comp: true,
    squelch: false
  },
  BABY: {
    label: "BABY",
    semitones: 6.2,
    hpf: 380,
    lpf: 7800,
    formant1Freq: 1950,
    formant1Gain: 8,
    formant1Q: 1.5,
    formant2Freq: 3100,
    formant2Gain: 10,
    formant2Q: 1.4,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 12,
    reverbMs2: 22,
    reverbFeedback: 0.08,
    reverbMix: 0.05,
    noise: 0,
    comp: true,
    squelch: false
  },
  MEGAPHONE: {
    label: "MEGAPHONE",
    semitones: 0,
    hpf: 620,
    lpf: 2700,
    formant1Freq: 1350,
    formant1Gain: 14,
    formant1Q: 2.4,
    formant2Freq: 2400,
    formant2Gain: 7,
    formant2Q: 2.0,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 24,
    reverbMs2: 46,
    reverbFeedback: 0.3,
    reverbMix: 0.32,
    noise: 4,
    comp: true,
    squelch: true
  },
  CYBORG: {
    label: "CYBORG",
    semitones: -4.2,
    hpf: 160,
    lpf: 3200,
    formant1Freq: 720,
    formant1Gain: 9,
    formant1Q: 2.5,
    formant2Freq: 1850,
    formant2Gain: 9,
    formant2Q: 2.4,
    ringHz: 78,
    ringDepth: 0.65,
    ringWave: "sawtooth",
    reverbMs: 13,
    reverbMs2: 27,
    reverbFeedback: 0.56,
    reverbMix: 0.44,
    noise: 0,
    comp: true,
    squelch: false
  },
  HELIUM: {
    label: "HELIUM",
    semitones: 10.5,
    hpf: 520,
    lpf: 8500,
    formant1Freq: 2400,
    formant1Gain: 9,
    formant1Q: 1.7,
    formant2Freq: 3650,
    formant2Gain: 12,
    formant2Q: 1.6,
    ringHz: 0,
    ringDepth: 0,
    ringWave: "sine",
    reverbMs: 10,
    reverbMs2: 20,
    reverbFeedback: 0.08,
    reverbMix: 0.05,
    noise: 0,
    comp: true,
    squelch: false
  },
  DARTH: {
    label: "DARTH",
    semitones: -8.6,
    hpf: 75,
    lpf: 1950,
    formant1Freq: 240,
    formant1Gain: 12,
    formant1Q: 1.6,
    formant2Freq: 1320,
    formant2Gain: 8,
    formant2Q: 2.2,
    ringHz: 34,
    ringDepth: 0.34,
    ringWave: "triangle",
    reverbMs: 19,
    reverbMs2: 41,
    reverbFeedback: 0.4,
    reverbMix: 0.38,
    noise: 5,
    comp: true,
    squelch: false
  }
};

export const RIDE_VOICE_KEYS: Array<Exclude<DspPreset, "BYPASS">> = [
  "ROBOT",
  "CHIPMUNK",
  "MONSTER",
  "ALIEN",
  "WALKIE",
  "GHOST"
];

export const ALL_11_VOICE_KEYS: Array<Exclude<DspPreset, "BYPASS">> = [
  "ROBOT",
  "CHIPMUNK",
  "MONSTER",
  "ALIEN",
  "WALKIE",
  "GHOST",
  "BABY",
  "MEGAPHONE",
  "CYBORG",
  "HELIUM",
  "DARTH"
];

export const PITCH_WINDOW_SEC = 0.068;
export const PITCH_MIN_DELAY_SEC = 0.005;
export const PITCH_BUFFER_SAMPLES = 4096;

export function computePitchClockSpec(
  semitones: number,
  sampleRate = 48000
): { direction: "up" | "down" | "flat"; playbackRate: number; ratio: number } {
  if (Math.abs(semitones) < 0.05) {
    return { direction: "flat", playbackRate: 0, ratio: 1 };
  }
  const ratio = Math.pow(2, semitones / 12);
  const deltaSlope = Math.abs(1 - ratio);
  const cycleHz = deltaSlope / PITCH_WINDOW_SEC;
  const bufDurationSec = PITCH_BUFFER_SAMPLES / Math.max(8000, sampleRate);
  return {
    direction: semitones > 0 ? "up" : "down",
    playbackRate: Math.max(0.05, Math.min(4.0, cycleHz * bufDurationSec)),
    ratio
  };
}

export const DSP_CURVES = (() => {
  const linear = new Float32Array(256);
  const walkie = new Float32Array(256);
  const crunch = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 256 - 1;
    linear[i] = x;
    walkie[i] = ((3 + 16) * x * 20 * (Math.PI / 180)) / (Math.PI + 16 * Math.abs(x));
    crunch[i] = Math.tanh(x * 3.8) * 0.86 + Math.round(x * 6) / 6 * 0.18;
  }
  return { linear, walkie, crunch };
})();

let sharedStaticBuffer: AudioBuffer | null = null;
const pitchQuadCache = new Map<string, AudioBuffer>();

export function getSharedRadioNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedStaticBuffer && sharedStaticBuffer.sampleRate === ctx.sampleRate) {
    return sharedStaticBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 2.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.12 * white) / 1.12;
    const crackle = Math.random() < 0.004 ? (Math.random() * 2 - 1) * 1.9 : 0;
    ch[i] = Math.max(-1, Math.min(1, last * 1.45 + white * 0.45 + crackle));
  }
  sharedStaticBuffer = buf;
  return buf;
}

/**
 * 4-channel sample-locked OLA buffer for dual-head crossfaded pitch shifting:
 * ch0 = head A delayTime, ch1 = head B delayTime (180 deg out of phase),
 * ch2 = sin^2(pi*phaseA), ch3 = sin^2(pi*phaseB) -> constant powersum = 1.0, zero clicks.
 */
export function buildPitchQuadSamples(direction: "up" | "down"): {
  delayA: Float32Array;
  delayB: Float32Array;
  envA: Float32Array;
  envB: Float32Array;
} {
  const N = PITCH_BUFFER_SAMPLES;
  const delayA = new Float32Array(N);
  const delayB = new Float32Array(N);
  const envA = new Float32Array(N);
  const envB = new Float32Array(N);
  const half = N >> 1;

  for (let i = 0; i < N; i++) {
    const pA = i / N;
    const pB = ((i + half) % N) / N;
    const rampA = direction === "up" ? 1 - pA : pA;
    const rampB = direction === "up" ? 1 - pB : pB;
    delayA[i] = PITCH_MIN_DELAY_SEC + PITCH_WINDOW_SEC * rampA;
    delayB[i] = PITCH_MIN_DELAY_SEC + PITCH_WINDOW_SEC * rampB;
    const sA = Math.sin(Math.PI * pA);
    const sB = Math.sin(Math.PI * pB);
    envA[i] = sA * sA;
    envB[i] = sB * sB;
  }
  return { delayA, delayB, envA, envB };
}

function getPitchQuadBuffer(ctx: AudioContext, direction: "up" | "down"): AudioBuffer {
  const key = `${ctx.sampleRate}:${direction}`;
  const cached = pitchQuadCache.get(key);
  if (cached) return cached;

  const { delayA, delayB, envA, envB } = buildPitchQuadSamples(direction);
  const buf = ctx.createBuffer(4, PITCH_BUFFER_SAMPLES, ctx.sampleRate);
  buf.getChannelData(0).set(delayA);
  buf.getChannelData(1).set(delayB);
  buf.getChannelData(2).set(envA);
  buf.getChannelData(3).set(envB);
  pitchQuadCache.set(key, buf);
  return buf;
}

export function isDspGraphActive(dsp: DspState): boolean {
  return dsp.preset !== "BYPASS";
}

export function shouldApplyDspTo(dsp: DspState, direction: "TX" | "RX"): boolean {
  return isDspGraphActive(dsp) && (dsp.scope === "BOTH" || dsp.scope === direction);
}

export function pickCurveForPreset(preset: DspPreset): Float32Array<ArrayBuffer> {
  if (preset === "WALKIE" || preset === "MEGAPHONE") return DSP_CURVES.walkie as Float32Array<ArrayBuffer>;
  if (preset === "ROBOT" || preset === "CYBORG") return DSP_CURVES.crunch as Float32Array<ArrayBuffer>;
  return DSP_CURVES.linear as Float32Array<ArrayBuffer>;
}

export interface DspNodes {
  direction: "TX" | "RX";
  src: MediaStreamAudioSourceNode;
  hp: BiquadFilterNode;
  formant1: BiquadFilterNode;
  formant2: BiquadFilterNode;
  lp: BiquadFilterNode;
  dryGain: GainNode;
  upClock: AudioBufferSourceNode;
  dnClock: AudioBufferSourceNode;
  upMix: GainNode;
  dnMix: GainNode;
  shaper: WaveShaperNode;
  modGain: GainNode;
  modOsc: OscillatorNode;
  modDepth: GainNode;
  reverbDelay1: DelayNode;
  reverbFeedback1: GainNode;
  reverbDelay2: DelayNode;
  reverbMixGain: GainNode;
  comp: DynamicsCompressorNode;
  gateGain: GainNode;
  noiseSrc: AudioBufferSourceNode;
  noiseBp: BiquadFilterNode;
  noiseGain: GainNode;
  monitorGain: GainNode;
  dest: MediaStreamAudioDestinationNode;
}

export function applyDspParamsToGraph(
  ctx: AudioContext | null,
  nodes: DspNodes | null,
  dsp: DspState,
  isCarrierOpen = true,
  selfMonitor = false
): void {
  if (!nodes || !ctx) return;
  const spec = VOICE_PRESETS[dsp.preset] || VOICE_PRESETS.BYPASS;
  const now = ctx.currentTime;

  nodes.hp.frequency.setTargetAtTime(spec.hpf, now, 0.015);
  nodes.lp.frequency.setTargetAtTime(spec.lpf, now, 0.015);
  nodes.formant1.frequency.setTargetAtTime(spec.formant1Freq, now, 0.015);
  nodes.formant1.gain.setTargetAtTime(spec.formant1Gain, now, 0.015);
  nodes.formant1.Q.setTargetAtTime(spec.formant1Q, now, 0.015);
  nodes.formant2.frequency.setTargetAtTime(spec.formant2Freq, now, 0.015);
  nodes.formant2.gain.setTargetAtTime(spec.formant2Gain, now, 0.015);
  nodes.formant2.Q.setTargetAtTime(spec.formant2Q, now, 0.015);

  const pitchClock = computePitchClockSpec(spec.semitones, ctx.sampleRate);
  if (pitchClock.direction === "up") {
    nodes.upClock.playbackRate.setValueAtTime(pitchClock.playbackRate, now);
    nodes.dryGain.gain.setTargetAtTime(0.0, now, 0.012);
    nodes.upMix.gain.setTargetAtTime(1.18, now, 0.012);
    nodes.dnMix.gain.setTargetAtTime(0.0, now, 0.012);
  } else if (pitchClock.direction === "down") {
    nodes.dnClock.playbackRate.setValueAtTime(pitchClock.playbackRate, now);
    nodes.dryGain.gain.setTargetAtTime(0.0, now, 0.012);
    nodes.upMix.gain.setTargetAtTime(0.0, now, 0.012);
    nodes.dnMix.gain.setTargetAtTime(1.22, now, 0.012);
  } else {
    nodes.dryGain.gain.setTargetAtTime(1.0, now, 0.012);
    nodes.upMix.gain.setTargetAtTime(0.0, now, 0.012);
    nodes.dnMix.gain.setTargetAtTime(0.0, now, 0.012);
  }

  nodes.shaper.curve = pickCurveForPreset(dsp.preset);
  if (nodes.modOsc.type !== spec.ringWave) {
    nodes.modOsc.type = spec.ringWave;
  }
  nodes.modOsc.frequency.setTargetAtTime(Math.max(5, spec.ringHz), now, 0.015);
  nodes.modDepth.gain.setTargetAtTime(spec.ringDepth, now, 0.015);

  nodes.reverbDelay1.delayTime.setTargetAtTime(Math.max(0.005, spec.reverbMs / 1000), now, 0.02);
  nodes.reverbDelay2.delayTime.setTargetAtTime(Math.max(0.008, spec.reverbMs2 / 1000), now, 0.02);
  nodes.reverbFeedback1.gain.setTargetAtTime(spec.reverbFeedback, now, 0.02);
  nodes.reverbMixGain.gain.setTargetAtTime(spec.reverbMix, now, 0.02);

  nodes.comp.threshold.setTargetAtTime(spec.comp ? -26 : -6, now, 0.02);
  nodes.comp.ratio.setTargetAtTime(spec.comp ? 9 : 1.5, now, 0.02);

  const effectiveNoise = isCarrierOpen ? (spec.noise / 100) * 0.25 : 0.0;
  nodes.noiseGain.gain.setTargetAtTime(effectiveNoise, now, 0.03);
  nodes.gateGain.gain.setTargetAtTime(1.0, now, 0.015);

  const monTarget = nodes.direction === "TX" && selfMonitor ? 0.92 : 0.0;
  nodes.monitorGain.gain.setTargetAtTime(monTarget, now, 0.02);
}

function wireDualPitchHead(
  ctx: AudioContext,
  input: AudioNode,
  direction: "up" | "down"
): { clock: AudioBufferSourceNode; mixGain: GainNode } {
  const clock = ctx.createBufferSource();
  clock.buffer = getPitchQuadBuffer(ctx, direction);
  clock.loop = true;

  const splitter = ctx.createChannelSplitter(4);
  clock.connect(splitter);

  const delayA = ctx.createDelay(0.25);
  delayA.delayTime.value = 0;
  const delayB = ctx.createDelay(0.25);
  delayB.delayTime.value = 0;

  const winA = ctx.createGain();
  winA.gain.value = 0;
  const winB = ctx.createGain();
  winB.gain.value = 0;

  splitter.connect(delayA.delayTime, 0);
  splitter.connect(delayB.delayTime, 1);
  splitter.connect(winA.gain, 2);
  splitter.connect(winB.gain, 3);

  const mixGain = ctx.createGain();
  mixGain.gain.value = 0;

  input.connect(delayA);
  input.connect(delayB);
  delayA.connect(winA);
  delayB.connect(winB);
  winA.connect(mixGain);
  winB.connect(mixGain);

  clock.start();
  return { clock, mixGain };
}

export function createRadioDspGraph(
  ctx: AudioContext,
  sourceStream: MediaStream,
  direction: "TX" | "RX",
  dsp: DspState,
  isCarrierOpen: boolean,
  selfMonitor = false
): DspNodes {
  const src = ctx.createMediaStreamSource(sourceStream);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.Q.value = 0.85;

  const formant1 = ctx.createBiquadFilter();
  formant1.type = "peaking";

  const formant2 = ctx.createBiquadFilter();
  formant2.type = "peaking";

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.9;

  src.connect(hp);
  hp.connect(formant1);
  formant1.connect(formant2);
  formant2.connect(lp);

  // Parallel Dry / Dual-Tap OLA Pitch-Up / Dual-Tap OLA Pitch-Down
  const dryGain = ctx.createGain();
  dryGain.gain.value = 1.0;
  lp.connect(dryGain);

  const upHead = wireDualPitchHead(ctx, lp, "up");
  const dnHead = wireDualPitchHead(ctx, lp, "down");

  const shaper = ctx.createWaveShaper();
  dryGain.connect(shaper);
  upHead.mixGain.connect(shaper);
  dnHead.mixGain.connect(shaper);

  const modGain = ctx.createGain();
  modGain.gain.value = 1.0;
  const modOsc = ctx.createOscillator();
  modOsc.type = "sine";
  modOsc.frequency.value = 64;
  const modDepth = ctx.createGain();
  modDepth.gain.value = 0.0;
  modOsc.connect(modDepth);
  modDepth.connect(modGain.gain);
  modOsc.start();

  shaper.connect(modGain);

  // Cascaded Comb + Multi-Tap Cave Reverb
  const reverbDelay1 = ctx.createDelay(0.5);
  const reverbFeedback1 = ctx.createGain();
  reverbDelay1.connect(reverbFeedback1);
  reverbFeedback1.connect(reverbDelay1);

  const reverbDelay2 = ctx.createDelay(0.5);
  const reverbMixGain = ctx.createGain();

  modGain.connect(reverbDelay1);
  reverbDelay1.connect(reverbDelay2);
  reverbDelay1.connect(reverbMixGain);
  reverbDelay2.connect(reverbMixGain);

  const comp = ctx.createDynamicsCompressor();
  comp.attack.value = 0.004;
  comp.release.value = 0.14;
  modGain.connect(comp);
  reverbMixGain.connect(comp);

  const gateGain = ctx.createGain();
  gateGain.gain.value = 1.0;

  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = getSharedRadioNoiseBuffer(ctx);
  noiseSrc.loop = true;
  const noiseBp = ctx.createBiquadFilter();
  noiseBp.type = "bandpass";
  noiseBp.frequency.value = 1550;
  noiseBp.Q.value = 0.9;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.0;
  noiseSrc.connect(noiseBp);
  noiseBp.connect(noiseGain);
  noiseGain.connect(comp);
  noiseSrc.start();

  comp.connect(gateGain);

  const dest = ctx.createMediaStreamDestination();
  gateGain.connect(dest);

  const monitorGain = ctx.createGain();
  monitorGain.gain.value = 0;
  gateGain.connect(monitorGain);
  monitorGain.connect(ctx.destination);

  const nodes: DspNodes = {
    direction,
    src,
    hp,
    formant1,
    formant2,
    lp,
    dryGain,
    upClock: upHead.clock,
    dnClock: dnHead.clock,
    upMix: upHead.mixGain,
    dnMix: dnHead.mixGain,
    shaper,
    modGain,
    modOsc,
    modDepth,
    reverbDelay1,
    reverbFeedback1,
    reverbDelay2,
    reverbMixGain,
    comp,
    gateGain,
    noiseSrc,
    noiseBp,
    noiseGain,
    monitorGain,
    dest
  };
  applyDspParamsToGraph(ctx, nodes, dsp, isCarrierOpen, selfMonitor);
  return nodes;
}

export function destroyDspGraph(nodes: DspNodes | null): void {
  if (!nodes) return;
  try { nodes.modOsc.stop(); } catch {}
  try { nodes.upClock.stop(); } catch {}
  try { nodes.dnClock.stop(); } catch {}
  try { nodes.noiseSrc.stop(); } catch {}
  try { nodes.monitorGain.disconnect(); } catch {}
  try { nodes.gateGain.disconnect(); } catch {}
  try { nodes.src.disconnect(); } catch {}
  try { nodes.noiseSrc.disconnect(); } catch {}
}

export function playRadioBeep(ctx: AudioContext | null, freq = 1200, duration = 0.06): void {
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {}
}

export function playKeyUpTone(ctx: AudioContext | null, dsp: DspState): void {
  if (dsp.preset === "BYPASS") return;
  if (dsp.preset === "ROBOT" || dsp.preset === "CYBORG") {
    playRadioBeep(ctx, 920, 0.035);
    setTimeout(() => playRadioBeep(ctx, 1480, 0.04), 38);
  } else {
    playRadioBeep(ctx, 1450, 0.04);
  }
}

export function playSquelchTail(
  ctx: AudioContext | null,
  preset: DspPreset,
  isRx: boolean
): void {
  if (!ctx || preset === "BYPASS") return;
  try {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const dur = isRx ? 0.08 : 0.065;
    const src = ctx.createBufferSource();
    src.buffer = getSharedRadioNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = isRx ? 1500 : 1900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.055, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + dur);
  } catch {}
}
