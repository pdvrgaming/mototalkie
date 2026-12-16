import type { DspPreset, DspState } from "../types/radio";

export const DSP_PRESETS: Record<
  Exclude<DspPreset, "CUSTOM">,
  {
    label: string;
    hpf: number;
    lpf: number;
    noise: number;
    gate: number;
    nc: boolean;
    comp: boolean;
    squelch: boolean;
  }
> = {
  BYPASS:    { label: "CLEAN",     hpf: 80,  lpf: 8000, noise: 0,  gate: 0,  nc: false, comp: false, squelch: false },
  WALKIE:    { label: "WALKIE",    hpf: 420, lpf: 2600, noise: 14, gate: 8,  nc: false, comp: true,  squelch: true  },
  TELEPHONY: { label: "TELEPHONY", hpf: 320, lpf: 3300, noise: 7,  gate: 6,  nc: false, comp: true,  squelch: true  },
  DEFENCE:   { label: "DEFENCE",   hpf: 380, lpf: 2900, noise: 11, gate: 10, nc: true,  comp: true,  squelch: true  },
  VOICE_NC:  { label: "VOICE NC",  hpf: 220, lpf: 5600, noise: 0,  gate: 11, nc: true,  comp: true,  squelch: false },
  WIND:      { label: "WIND NC",   hpf: 360, lpf: 5000, noise: 0,  gate: 15, nc: true,  comp: true,  squelch: false }
};

export const DSP_CURVES = (() => {
  const linear = new Float32Array(256);
  const walkie = new Float32Array(256);
  const telephony = new Float32Array(256);
  const defence = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i * 2) / 256 - 1;
    linear[i] = x;
    walkie[i] = ((3 + 14) * x * 20 * (Math.PI / 180)) / (Math.PI + 14 * Math.abs(x));
    const q = Math.round(x * 18) / 18;
    telephony[i] = Math.tanh(q * 2.1);
    defence[i] = Math.tanh(x * 3.4) * 0.86 + x * x * x * 0.14;
  }
  return { linear, walkie, telephony, defence };
})();

let sharedStaticBuffer: AudioBuffer | null = null;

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

export function isDspGraphActive(dsp: DspState): boolean {
  return (
    dsp.preset !== "BYPASS" ||
    dsp.voiceNc ||
    dsp.hpf > 80 ||
    dsp.lpf < 8000 ||
    dsp.noise > 0 ||
    dsp.gate > 0 ||
    dsp.comp
  );
}

export function shouldApplyDspTo(dsp: DspState, direction: "TX" | "RX"): boolean {
  return isDspGraphActive(dsp) && (dsp.scope === "BOTH" || dsp.scope === direction);
}

export function pickCurveForPreset(preset: DspPreset): Float32Array<ArrayBuffer> {
  if (preset === "WALKIE") return DSP_CURVES.walkie as Float32Array<ArrayBuffer>;
  if (preset === "TELEPHONY") return DSP_CURVES.telephony as Float32Array<ArrayBuffer>;
  if (preset === "DEFENCE") return DSP_CURVES.defence as Float32Array<ArrayBuffer>;
  return DSP_CURVES.linear as Float32Array<ArrayBuffer>;
}

export interface DspNodes {
  direction: "TX" | "RX";
  src: MediaStreamAudioSourceNode;
  hp: BiquadFilterNode;
  hp2: BiquadFilterNode;
  presence: BiquadFilterNode;
  lp: BiquadFilterNode;
  shaper: WaveShaperNode;
  modGain: GainNode;
  modOsc: OscillatorNode;
  modDepth: GainNode;
  comp: DynamicsCompressorNode;
  gateGain: GainNode;
  noiseSrc: AudioBufferSourceNode;
  noiseBp: BiquadFilterNode;
  noiseGain: GainNode;
  dest: MediaStreamAudioDestinationNode;
}

export function applyDspParamsToGraph(
  ctx: AudioContext | null,
  nodes: DspNodes | null,
  dsp: DspState,
  isCarrierOpen = true
): void {
  if (!nodes || !ctx) return;
  const now = ctx.currentTime;
  const ncHpf = dsp.voiceNc ? Math.max(dsp.hpf, 210) : dsp.hpf;
  nodes.hp.frequency.setTargetAtTime(ncHpf, now, 0.02);
  nodes.hp2.frequency.setTargetAtTime(dsp.voiceNc ? ncHpf : 25, now, 0.02);
  nodes.lp.frequency.setTargetAtTime(dsp.lpf, now, 0.02);
  nodes.presence.gain.setTargetAtTime(dsp.voiceNc || dsp.preset !== "BYPASS" ? 4.2 : 0, now, 0.02);
  nodes.comp.threshold.setTargetAtTime(dsp.comp || dsp.voiceNc ? -24 : 0, now, 0.02);
  nodes.comp.ratio.setTargetAtTime(dsp.comp || dsp.voiceNc ? 8 : 1, now, 0.02);
  nodes.shaper.curve = pickCurveForPreset(dsp.preset);
  nodes.modDepth.gain.setTargetAtTime(dsp.preset === "DEFENCE" ? 0.24 : 0.0, now, 0.02);
  const effectiveNoise = isCarrierOpen ? (dsp.noise / 100) * 0.28 : 0.0;
  nodes.noiseGain.gain.setTargetAtTime(effectiveNoise, now, 0.03);
  const effGate = Math.max(dsp.gate, dsp.voiceNc ? 9 : 0);
  if (effGate <= 0) nodes.gateGain.gain.setTargetAtTime(1.0, now, 0.02);
}

export function createRadioDspGraph(
  ctx: AudioContext,
  sourceStream: MediaStream,
  direction: "TX" | "RX",
  dsp: DspState,
  isCarrierOpen: boolean
): DspNodes {
  const src = ctx.createMediaStreamSource(sourceStream);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.Q.value = 0.85;

  const hp2 = ctx.createBiquadFilter();
  hp2.type = "highpass";
  hp2.Q.value = 0.9;

  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 1850;
  presence.Q.value = 1.25;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.9;

  const shaper = ctx.createWaveShaper();
  const modGain = ctx.createGain();
  modGain.gain.value = 1.0;

  const modOsc = ctx.createOscillator();
  modOsc.type = "sine";
  modOsc.frequency.value = 46;
  const modDepth = ctx.createGain();
  modDepth.gain.value = 0.0;
  modOsc.connect(modDepth);
  modDepth.connect(modGain.gain);
  modOsc.start();

  const comp = ctx.createDynamicsCompressor();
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

  const dest = ctx.createMediaStreamDestination();
  src.connect(hp);
  hp.connect(hp2);
  hp2.connect(presence);
  presence.connect(lp);
  lp.connect(shaper);
  shaper.connect(modGain);
  modGain.connect(comp);
  comp.connect(gateGain);
  gateGain.connect(dest);

  const nodes: DspNodes = {
    direction,
    src,
    hp,
    hp2,
    presence,
    lp,
    shaper,
    modGain,
    modOsc,
    modDepth,
    comp,
    gateGain,
    noiseSrc,
    noiseBp,
    noiseGain,
    dest
  };
  applyDspParamsToGraph(ctx, nodes, dsp, isCarrierOpen);
  return nodes;
}

export function destroyDspGraph(nodes: DspNodes | null): void {
  if (!nodes) return;
  try { nodes.modOsc.stop(); } catch {}
  try { nodes.noiseSrc.stop(); } catch {}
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
  if (!dsp.squelchTail && dsp.preset === "BYPASS") return;
  if (dsp.preset === "DEFENCE") {
    playRadioBeep(ctx, 1420, 0.035);
    setTimeout(() => playRadioBeep(ctx, 1860, 0.04), 38);
  } else if (dsp.preset === "TELEPHONY") {
    playRadioBeep(ctx, 980, 0.035);
  } else {
    playRadioBeep(ctx, 1550, 0.04);
  }
}

export function playSquelchTail(ctx: AudioContext | null, preset: DspPreset, quiet = false): void {
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const dur = quiet ? 0.065 : 0.1;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const pop = Math.random() < 0.015 ? 1.8 : 1.0;
      data[i] = Math.max(-1, Math.min(1, (Math.random() * 2 - 1) * pop)) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = preset === "TELEPHONY" ? 1300 : 1850;
    bp.Q.value = 1.3;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(quiet ? 0.045 : 0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    if (preset === "DEFENCE") {
      setTimeout(() => playRadioBeep(ctx, 1680, 0.035), 45);
      setTimeout(() => playRadioBeep(ctx, 1120, 0.05), 85);
    } else if (preset === "TELEPHONY") {
      setTimeout(() => playRadioBeep(ctx, 1320, 0.04), 60);
    } else {
      setTimeout(() => playRadioBeep(ctx, 1150, quiet ? 0.04 : 0.055), 75);
    }
  } catch {}
}
