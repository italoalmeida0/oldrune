/**
 * Retro 2007 Fantasy MIDI-SoundFont Procedural WebAudio Voice Bank ("Open OldRune").
 * Zero external dependencies — pure WebAudio API synthesis modeled after classic
 * General MIDI / Roland SC-55 baroque timbres used in retro 2007 fantasy RPGs.
 */

export type InstrumentVoice =
  | 'harp'
  | 'lute'
  | 'harpsichord'
  | 'flute'
  | 'woodwind'
  | 'pizzicato'
  | 'strings'
  | 'fiddle'
  | 'accordion'
  | 'bass'
  | 'brass'
  | 'organ'
  | 'oud'
  | 'chime'
  | 'choir'
  | 'marimba'
  | 'celesta'
  | 'bagpipe'
  | 'percussion';

export type MelodicVoice = Exclude<InstrumentVoice, 'percussion'>;

export type PercussionKind =
  | 'frame_low'
  | 'frame_high'
  | 'war_drum'
  | 'timpani'
  | 'snare'
  | 'shaker'
  | 'tambourine'
  | 'rim'
  | 'darbuka_doum'
  | 'darbuka_tek'
  | 'triangle_bell';

export interface VoicePlayParams {
  ctx: BaseAudioContext;
  destination: AudioNode;
  reverbSend?: AudioNode | null;
  time: number;
  freq: number;
  durationSec: number;
  velocity: number;
  pan?: number;
}

export interface PercussionPlayParams {
  ctx: BaseAudioContext;
  destination: AudioNode;
  reverbSend?: AudioNode | null;
  time: number;
  kind: PercussionKind;
  velocity: number;
  freq?: number;
  pan?: number;
}

const NOTE_SEMITONES: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const noteFreqCache = new Map<string, number>();

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return value < min ? min : value > max ? max : value;
}

/**
 * Convert a MIDI note number (e.g. 69 -> 440Hz) or note name (e.g. 'C4', 'F#5', 'Bb3') to frequency in Hz.
 */
export function noteToFreq(note: string | number): number {
  if (typeof note === 'number') {
    return 440 * Math.pow(2, (note - 69) / 12);
  }
  const cached = noteFreqCache.get(note);
  if (cached !== undefined) return cached;

  const match = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(note.trim());
  if (!match) {
    return 440;
  }
  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = parseInt(match[3], 10);

  let semitone = NOTE_SEMITONES[letter] ?? 0;
  if (accidental === '#') semitone += 1;
  else if (accidental === 'b') semitone -= 1;

  const midi = (octave + 1) * 12 + semitone;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  noteFreqCache.set(note, freq);
  return freq;
}

/** Deterministic fast PRNG (Mulberry32) for noise & reverb buffers */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const whiteNoiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const pinkNoiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

/**
 * Cached 2-second white noise buffer per AudioContext (zero per-sound allocation).
 */
export function getWhiteNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = whiteNoiseCache.get(ctx);
  if (existing) return existing;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rand = createRng(0x20070810);
  for (let i = 0; i < length; i++) {
    data[i] = rand() * 2 - 1;
  }
  whiteNoiseCache.set(ctx, buffer);
  return buffer;
}

/**
 * Cached 2-second warm pink noise buffer per AudioContext (Paul Kellet's filter).
 */
export function getPinkNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = pinkNoiseCache.get(ctx);
  if (existing) return existing;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 2.0));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rand = createRng(0x08102007);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = clamp(pink, -1, 1);
  }

  pinkNoiseCache.set(ctx, buffer);
  return buffer;
}

/**
 * Generate a clean 2007 OSRS baroque stone-hall / concert-chamber stereo impulse response
 * with natural early reflections and progressive warm air-absorbed tail so intricate
 * harpsichord & harp counterpoint stays crisp and spacious.
 */
export function createHallReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 1.9,
  decay = 2.65,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const rand = createRng(0x4749454c); // 'GIEL'

  const earlyTaps: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
    [
      [0.015, 0.33],
      [0.029, 0.24],
      [0.046, 0.17],
      [0.068, 0.11],
    ],
    [
      [0.019, 0.31],
      [0.034, 0.23],
      [0.053, 0.16],
      [0.074, 0.1],
    ],
  ];

  const preDelaySamples = Math.floor(sampleRate * 0.014);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let lpState = 0;

    for (let i = preDelaySamples; i < length; i++) {
      const progress = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
      const env = Math.pow(1 - progress, decay);
      const raw = (rand() * 2 - 1) * env;
      // Progressive stone-hall high-frequency air absorption
      const alpha = 0.28 * (1 - progress * 0.62);
      lpState += alpha * (raw - lpState);
      channelData[i] = lpState * 0.86;
    }

    for (const [tapSec, amp] of earlyTaps[ch]) {
      const idx = Math.floor(tapSec * sampleRate);
      if (idx > 0 && idx < length - 2) {
        channelData[idx] = clamp(channelData[idx] + amp * 0.44, -1, 1);
        channelData[idx + 1] = clamp(channelData[idx + 1] + amp * 0.2, -1, 1);
      }
    }
  }
  return impulse;
}

/**
 * Route an audio voice to destination (with optional stereo panning and reverb send).
 * Returns the entry GainNode and a safe disconnect cleanup callback.
 */
export function createVoiceOutput(
  ctx: BaseAudioContext,
  destination: AudioNode,
  pan = 0,
  reverbSend?: AudioNode | null,
  reverbLevel = 0,
): { input: GainNode; cleanup: () => void } {
  const input = ctx.createGain();
  const nodesToDisconnect: AudioNode[] = [input];

  let outNode: AudioNode = input;
  if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    input.connect(panner);
    outNode = panner;
    nodesToDisconnect.push(panner);
  }

  outNode.connect(destination);

  if (reverbSend && reverbLevel > 0.001) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = reverbLevel;
    outNode.connect(sendGain);
    sendGain.connect(reverbSend);
    nodesToDisconnect.push(sendGain);
  }

  const cleanup = () => {
    for (const node of nodesToDisconnect) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected
      }
    }
  };

  return { input, cleanup };
}

// ===========================================================================
// 2007 General MIDI / SoundFont Baroque Melodic Voices
// ===========================================================================

/**
 * GM 46 — Orchestral / Celtic Plucked Harp:
 * Silvery luminous plucked nylon/gut harp with pure fundamental + gentle 2nd/3rd overtone bloom
 * and graceful natural harp ring — signature sound of Harmony, Newbie Melody & Yesteryear!
 */
export function playHarpNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);

  const ringTime = Math.max(durationSec, 0.34);
  const releaseTail = Math.min(0.85, ringTime * 0.9 + 0.28);
  const stopTime = time + ringTime + releaseTail;

  // Fundamental (warm triangle) + crystalline 2nd harmonic (sine) + airy 3rd shimmer
  const oscFund = ctx.createOscillator();
  oscFund.type = 'triangle';
  oscFund.frequency.setValueAtTime(freq, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, time);

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, time);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.32, time);
  g2.gain.exponentialRampToValueAtTime(0.03, time + Math.min(0.45, ringTime + 0.12));

  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.11, time);
  g3.gain.exponentialRampToValueAtTime(0.005, time + Math.min(0.22, ringTime));

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(0.9, time);
  lp.frequency.setValueAtTime(Math.min(6400, freq * 8.5), time);
  lp.frequency.exponentialRampToValueAtTime(
    Math.max(540, freq * 2.4),
    time + Math.min(0.55, ringTime + 0.2),
  );

  const env = ctx.createGain();
  const peak = vel * 0.24;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.005);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0006, peak * 0.28), time + ringTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  // Subtle fingertip harp-string brush transient
  const brush = ctx.createBufferSource();
  brush.buffer = getPinkNoiseBuffer(ctx);
  const bf = ctx.createBiquadFilter();
  bf.type = 'bandpass';
  bf.frequency.setValueAtTime(Math.min(3600, freq * 4.2), time);
  bf.Q.setValueAtTime(2.0, time);
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(vel * 0.04, time);
  bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.016);

  oscFund.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  osc3.connect(g3);
  g3.connect(lp);
  lp.connect(env);
  env.connect(input);

  brush.connect(bf);
  bf.connect(bg);
  bg.connect(input);

  oscFund.start(time);
  osc2.start(time);
  osc3.start(time);
  brush.start(time);

  oscFund.stop(stopTime + 0.02);
  osc2.stop(stopTime + 0.02);
  osc3.stop(stopTime + 0.02);
  brush.stop(time + 0.024);

  oscFund.onended = cleanup;
}

/**
 * GM 24 — Plucked Medieval Lute / Acoustic Nylon Guitar:
 * Warm woody soundbox attack + subtle string overtone decay & crisp finger pluck.
 */
export function playLuteNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);

  const ringTime = Math.max(durationSec, 0.22);
  const releaseTail = Math.min(0.45, ringTime * 0.72 + 0.14);
  const stopTime = time + ringTime + releaseTail;

  const oscBody = ctx.createOscillator();
  oscBody.type = 'triangle';
  oscBody.frequency.setValueAtTime(freq, time);

  const oscPluck = ctx.createOscillator();
  oscPluck.type = 'sawtooth';
  oscPluck.frequency.setValueAtTime(freq * 2, time);

  const pluckMix = ctx.createGain();
  pluckMix.gain.setValueAtTime(0.24, time);
  pluckMix.gain.exponentialRampToValueAtTime(0.02, time + Math.min(0.22, ringTime));

  // Woody lute cavity warmth
  const bodyPeak = ctx.createBiquadFilter();
  bodyPeak.type = 'peaking';
  bodyPeak.frequency.setValueAtTime(clamp(freq * 1.5, 220, 640), time);
  bodyPeak.Q.setValueAtTime(1.5, time);
  bodyPeak.gain.setValueAtTime(3.2, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.2, time);
  filter.frequency.setValueAtTime(Math.min(5400, freq * 7.5), time);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(420, freq * 2.0),
    time + Math.min(0.32, ringTime + 0.1),
  );

  const env = ctx.createGain();
  const peak = vel * 0.26;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.005);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.22), time + ringTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscBody.connect(bodyPeak);
  oscPluck.connect(pluckMix);
  pluckMix.connect(bodyPeak);
  bodyPeak.connect(filter);
  filter.connect(env);
  env.connect(input);

  // Subtle finger/pick woody transient
  const pickNoise = ctx.createBufferSource();
  pickNoise.buffer = getWhiteNoiseBuffer(ctx);
  const pickFilter = ctx.createBiquadFilter();
  pickFilter.type = 'bandpass';
  pickFilter.frequency.setValueAtTime(Math.min(3200, freq * 4.5), time);
  pickFilter.Q.setValueAtTime(2.5, time);
  const pickGain = ctx.createGain();
  pickGain.gain.setValueAtTime(vel * 0.055, time);
  pickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.018);

  pickNoise.connect(pickFilter);
  pickFilter.connect(pickGain);
  pickGain.connect(input);

  oscBody.start(time);
  oscPluck.start(time);
  pickNoise.start(time);

  oscBody.stop(stopTime + 0.02);
  oscPluck.stop(stopTime + 0.02);
  pickNoise.stop(time + 0.025);

  oscBody.onended = cleanup;
}

/**
 * GM 6 — Crisp Baroque Harpsichord:
 * Bright quill-plucked twin-course timbre iconic to 2007 OSRS MIDI (Spooky, Flute Salad, Grand Exchange)!
 */
export function playHarpsichordNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);

  const holdTime = Math.max(0.08, durationSec);
  const stopTime = time + holdTime + 0.12;

  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(freq * 2, time);
  osc2.detune.setValueAtTime(4.5, time);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.2, time);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(190, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.9, time);
  lp.frequency.setValueAtTime(Math.min(7600, freq * 10.5), time);
  lp.frequency.exponentialRampToValueAtTime(Math.max(920, freq * 3.2), time + holdTime + 0.05);

  const env = ctx.createGain();
  const peak = vel * 0.155;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.003);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.34), time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  // Subtle quill-pluck snap
  const quill = ctx.createBufferSource();
  quill.buffer = getWhiteNoiseBuffer(ctx);
  const qf = ctx.createBiquadFilter();
  qf.type = 'bandpass';
  qf.frequency.setValueAtTime(Math.min(5400, freq * 6), time);
  qf.Q.setValueAtTime(3.0, time);
  const qg = ctx.createGain();
  qg.gain.setValueAtTime(vel * 0.04, time);
  qg.gain.exponentialRampToValueAtTime(0.0001, time + 0.012);

  osc1.connect(hp);
  osc2.connect(osc2Gain);
  osc2Gain.connect(hp);
  hp.connect(lp);
  lp.connect(env);
  env.connect(input);

  quill.connect(qf);
  qf.connect(qg);
  qg.connect(input);

  osc1.start(time);
  osc2.start(time);
  quill.start(time);
  osc1.stop(stopTime + 0.02);
  osc2.stop(stopTime + 0.02);
  quill.stop(time + 0.02);

  osc1.onended = cleanup;
}

/**
 * GM 73/74 — Medieval Wooden Flute / Recorder:
 * Sweet pure breathy tone with wooden onset chiff and delayed expressive baroque vibrato.
 */
export function playFluteNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);

  const holdTime = Math.max(0.1, durationSec);
  const attack = Math.min(0.052, holdTime * 0.35);
  const release = 0.14;
  const stopTime = time + holdTime + release;

  const oscMain = ctx.createOscillator();
  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(freq, time);

  const oscHarm = ctx.createOscillator();
  oscHarm.type = 'triangle';
  oscHarm.frequency.setValueAtTime(freq * 2, time);

  const harmGain = ctx.createGain();
  harmGain.gain.setValueAtTime(0.14, time);

  // Subtle delayed vibrato
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.3, time);

  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0072, time + Math.min(0.28, holdTime * 0.7));
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscMain.frequency);

  // Breathy wooden recorder chiff
  const breath = ctx.createBufferSource();
  breath.buffer = getPinkNoiseBuffer(ctx);
  const breathFilter = ctx.createBiquadFilter();
  breathFilter.type = 'bandpass';
  breathFilter.frequency.setValueAtTime(Math.min(4800, freq * 2.4), time);
  breathFilter.Q.setValueAtTime(3.2, time);
  const breathGain = ctx.createGain();
  breathGain.gain.setValueAtTime(0.0001, time);
  breathGain.gain.linearRampToValueAtTime(vel * 0.052, time + attack * 0.8);
  breathGain.gain.exponentialRampToValueAtTime(vel * 0.011, time + attack + 0.09);
  breathGain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.setValueAtTime(Math.min(5200, freq * 5.2), time);

  const env = ctx.createGain();
  const peak = vel * 0.22;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.9, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscMain.connect(toneFilter);
  oscHarm.connect(harmGain);
  harmGain.connect(toneFilter);
  toneFilter.connect(env);
  env.connect(input);

  breath.connect(breathFilter);
  breathFilter.connect(breathGain);
  breathGain.connect(input);

  oscMain.start(time);
  oscHarm.start(time);
  lfo.start(time);
  breath.start(time);

  oscMain.stop(stopTime + 0.02);
  oscHarm.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);
  breath.stop(stopTime + 0.02);

  oscMain.onended = cleanup;
}

/**
 * GM 68 — Baroque Oboe / Medieval Shawm (Double-Reed Woodwind):
 * Nasal hollow double-reed resonance with expressive vibrato — iconic in Autumn Voyage,
 * Swamp Song, and Spooky!
 */
export function playWoodwindNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.35);

  const holdTime = Math.max(0.1, durationSec);
  const attack = Math.min(0.052, holdTime * 0.35);
  const release = 0.16;
  const stopTime = time + holdTime + release;

  const oscReed = ctx.createOscillator();
  oscReed.type = 'square';
  oscReed.frequency.setValueAtTime(freq, time);

  const oscBody = ctx.createOscillator();
  oscBody.type = 'sawtooth';
  oscBody.frequency.setValueAtTime(freq, time);
  oscBody.detune.setValueAtTime(3.2, time);

  const bodyMix = ctx.createGain();
  bodyMix.gain.setValueAtTime(0.46, time);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.0, time);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0068, time + Math.min(0.3, holdTime * 0.7));
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscReed.frequency);
  lfoDepth.connect(oscBody.frequency);

  // Signature oboe/shawm nasal double-reed formant around 1.1–1.8 kHz
  const formant = ctx.createBiquadFilter();
  formant.type = 'peaking';
  formant.frequency.setValueAtTime(clamp(freq * 2.6, 540, 1850), time);
  formant.Q.setValueAtTime(2.5, time);
  formant.gain.setValueAtTime(5.8, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.1, time);
  lp.frequency.setValueAtTime(Math.min(2800, freq * 3.9), time);

  const env = ctx.createGain();
  const peak = vel * 0.145;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.88, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscReed.connect(formant);
  oscBody.connect(bodyMix);
  bodyMix.connect(formant);
  formant.connect(lp);
  lp.connect(env);
  env.connect(input);

  oscReed.start(time);
  oscBody.start(time);
  lfo.start(time);
  oscReed.stop(stopTime + 0.02);
  oscBody.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);

  oscReed.onended = cleanup;
}

/**
 * GM 45 — Pizzicato Strings:
 * Taut finger-plucked orchestral violin/cello snap with crisp woody bounce —
 * quintessential 2007 OSRS sound for Flute Salad, Swamp Song, Spooky & Newbie Melody!
 */
export function playPizzicatoNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.26);

  const decayTime = clamp(Math.min(0.28, durationSec * 0.8 + 0.14), 0.14, 0.34);
  const stopTime = time + decayTime + 0.06;

  // Taut string pitch-snap: starts ~1.5% sharp on finger release and settles immediately
  const oscA = ctx.createOscillator();
  oscA.type = 'triangle';
  oscA.frequency.setValueAtTime(freq * 1.014, time);
  oscA.frequency.exponentialRampToValueAtTime(freq, time + 0.018);

  const oscB = ctx.createOscillator();
  oscB.type = 'sawtooth';
  oscB.frequency.setValueAtTime(freq * 1.014, time);
  oscB.frequency.exponentialRampToValueAtTime(freq, time + 0.018);

  const bGain = ctx.createGain();
  bGain.gain.setValueAtTime(0.28, time);
  bGain.gain.exponentialRampToValueAtTime(0.02, time + 0.09);

  // Wooden violin-body resonance
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.setValueAtTime(clamp(freq * 1.4, 260, 760), time);
  body.Q.setValueAtTime(1.8, time);
  body.gain.setValueAtTime(4.0, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.1, time);
  lp.frequency.setValueAtTime(Math.min(3600, freq * 6.0), time);
  lp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.6), time + decayTime);

  const env = ctx.createGain();
  const peak = vel * 0.28;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  // Soft finger pluck thump
  const thump = ctx.createBufferSource();
  thump.buffer = getPinkNoiseBuffer(ctx);
  const tf = ctx.createBiquadFilter();
  tf.type = 'bandpass';
  tf.frequency.setValueAtTime(Math.min(1800, freq * 3.0), time);
  tf.Q.setValueAtTime(1.6, time);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(vel * 0.075, time);
  tg.gain.exponentialRampToValueAtTime(0.0001, time + 0.02);

  oscA.connect(body);
  oscB.connect(bGain);
  bGain.connect(body);
  body.connect(lp);
  lp.connect(env);
  env.connect(input);

  thump.connect(tf);
  tf.connect(tg);
  tg.connect(input);

  oscA.start(time);
  oscB.start(time);
  thump.start(time);
  oscA.stop(stopTime + 0.02);
  oscB.stop(stopTime + 0.02);
  thump.stop(time + 0.026);

  oscA.onended = cleanup;
}

/**
 * GM 48 — Baroque Bowed String Ensemble:
 * Warm detuned dual-sawtooth ensemble + silky upper octave sheen, bow-swell filter & gentle vibrato.
 */
export function playStringPadNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.42);

  const holdTime = Math.max(0.18, durationSec);
  const attack = Math.min(0.17, holdTime * 0.4);
  const release = 0.32;
  const stopTime = time + holdTime + release;

  const oscA = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.setValueAtTime(freq, time);
  oscA.detune.setValueAtTime(-8.5, time);

  const oscB = ctx.createOscillator();
  oscB.type = 'sawtooth';
  oscB.frequency.setValueAtTime(freq, time);
  oscB.detune.setValueAtTime(8.5, time);

  const oscAir = ctx.createOscillator();
  oscAir.type = 'triangle';
  oscAir.frequency.setValueAtTime(freq * 2, time);
  oscAir.detune.setValueAtTime(3, time);

  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(0.15, time);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(4.7, time);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0045, time + Math.min(0.34, holdTime * 0.7));
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscA.frequency);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.85, time);
  filter.frequency.setValueAtTime(Math.min(1800, freq * 2.4), time);
  filter.frequency.linearRampToValueAtTime(Math.min(3100, freq * 4.8), time + attack * 1.4);
  filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.7), stopTime);

  const env = ctx.createGain();
  const peak = vel * 0.12;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.9, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscA.connect(filter);
  oscB.connect(filter);
  oscAir.connect(airGain);
  airGain.connect(filter);
  filter.connect(env);
  env.connect(input);

  oscA.start(time);
  oscB.start(time);
  oscAir.start(time);
  lfo.start(time);
  oscA.stop(stopTime + 0.02);
  oscB.stop(stopTime + 0.02);
  oscAir.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);

  oscA.onended = cleanup;
}

/**
 * GM 40 — Solo Folk Fiddle / Baroque Violin:
 * Crisp rosined bow articulation, wooden violin formant, and expressive lively vibrato —
 * brings Barbarianism and Sea Shanty to life!
 */
export function playFiddleNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.3);

  const holdTime = Math.max(0.09, durationSec);
  const attack = Math.min(0.032, holdTime * 0.3);
  const release = 0.12;
  const stopTime = time + holdTime + release;

  const oscMain = ctx.createOscillator();
  oscMain.type = 'sawtooth';
  oscMain.frequency.setValueAtTime(freq * 0.994, time);
  oscMain.frequency.linearRampToValueAtTime(freq, time + 0.018);

  const oscDet = ctx.createOscillator();
  oscDet.type = 'sawtooth';
  oscDet.frequency.setValueAtTime(freq, time);
  oscDet.detune.setValueAtTime(4.2, time);
  const detGain = ctx.createGain();
  detGain.gain.setValueAtTime(0.35, time);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.8, time);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0085, time + Math.min(0.24, holdTime * 0.65));
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscMain.frequency);
  lfoDepth.connect(oscDet.frequency);

  // Violin spruce-wood resonance formants
  const bodyFormant = ctx.createBiquadFilter();
  bodyFormant.type = 'peaking';
  bodyFormant.frequency.setValueAtTime(clamp(freq * 2.1, 460, 2600), time);
  bodyFormant.Q.setValueAtTime(2.0, time);
  bodyFormant.gain.setValueAtTime(4.8, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.2, time);
  lp.frequency.setValueAtTime(Math.min(4400, freq * 5.6), time);

  const env = ctx.createGain();
  const peak = vel * 0.145;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.88, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  // Brief rosined bow-hair bite at onset
  const rosin = ctx.createBufferSource();
  rosin.buffer = getPinkNoiseBuffer(ctx);
  const rf = ctx.createBiquadFilter();
  rf.type = 'bandpass';
  rf.frequency.setValueAtTime(2900, time);
  rf.Q.setValueAtTime(2.4, time);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(vel * 0.04, time);
  rg.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);

  oscMain.connect(bodyFormant);
  oscDet.connect(detGain);
  detGain.connect(bodyFormant);
  bodyFormant.connect(lp);
  lp.connect(env);
  env.connect(input);

  rosin.connect(rf);
  rf.connect(rg);
  rg.connect(input);

  oscMain.start(time);
  oscDet.start(time);
  lfo.start(time);
  rosin.start(time);
  oscMain.stop(stopTime + 0.02);
  oscDet.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);
  rosin.stop(time + 0.03);

  oscMain.onended = cleanup;
}

/**
 * GM 21 — Tavern Accordion / Concertina:
 * Authentic detuned twin-reed musette timbre with bouncy bellows swell —
 * unmistakable joyful Port Sarim / River Lum Sea Shanty character!
 */
export function playAccordionNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);

  const holdTime = Math.max(0.08, durationSec);
  const attack = Math.min(0.028, holdTime * 0.3);
  const release = 0.09;
  const stopTime = time + holdTime + release;

  // Classic musette: 2 free reeds detuned ±11 cents + lower reed warmth
  const reedL = ctx.createOscillator();
  reedL.type = 'sawtooth';
  reedL.frequency.setValueAtTime(freq, time);
  reedL.detune.setValueAtTime(-11, time);

  const reedR = ctx.createOscillator();
  reedR.type = 'sawtooth';
  reedR.frequency.setValueAtTime(freq, time);
  reedR.detune.setValueAtTime(11, time);

  const reedSq = ctx.createOscillator();
  reedSq.type = 'square';
  reedSq.frequency.setValueAtTime(freq, time);
  const sqGain = ctx.createGain();
  sqGain.gain.setValueAtTime(0.28, time);

  // Reed chamber nasal resonance + warm lowpass
  const chamber = ctx.createBiquadFilter();
  chamber.type = 'peaking';
  chamber.frequency.setValueAtTime(clamp(freq * 2.2, 600, 2100), time);
  chamber.Q.setValueAtTime(1.8, time);
  chamber.gain.setValueAtTime(4.5, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.0, time);
  lp.frequency.setValueAtTime(Math.min(3400, freq * 4.8), time);

  const env = ctx.createGain();
  const peak = vel * 0.135;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.92, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  reedL.connect(chamber);
  reedR.connect(chamber);
  reedSq.connect(sqGain);
  sqGain.connect(chamber);
  chamber.connect(lp);
  lp.connect(env);
  env.connect(input);

  reedL.start(time);
  reedR.start(time);
  reedSq.start(time);
  reedL.stop(stopTime + 0.02);
  reedR.stop(stopTime + 0.02);
  reedSq.stop(stopTime + 0.02);

  reedL.onended = cleanup;
}

/**
 * GM 42/43 — Baroque Cello / Bass Lute:
 * Solid, warm low-end harmonic foundation.
 */
export function playBassNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.12);

  const holdTime = Math.max(0.12, durationSec);
  const release = 0.14;
  const stopTime = time + holdTime + release;

  const oscSub = ctx.createOscillator();
  oscSub.type = 'triangle';
  oscSub.frequency.setValueAtTime(freq, time);

  const oscBody = ctx.createOscillator();
  oscBody.type = 'sawtooth';
  oscBody.frequency.setValueAtTime(freq, time);

  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(0.45, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.1, time);
  filter.frequency.setValueAtTime(Math.min(1100, freq * 5.5), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 2.4), time + holdTime);

  const env = ctx.createGain();
  const peak = vel * 0.28;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.015);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.56), time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscSub.connect(filter);
  oscBody.connect(bodyGain);
  bodyGain.connect(filter);
  filter.connect(env);
  env.connect(input);

  oscSub.start(time);
  oscBody.start(time);
  oscSub.stop(stopTime + 0.02);
  oscBody.stop(stopTime + 0.02);

  oscSub.onended = cleanup;
}

/**
 * GM 60/61 — Noble Medieval French Horn / Brass Section:
 * Golden resonant filter bloom, warm sub-octave horn body, and heroic vibrato —
 * iconic in Scape Main, Medieval (Varrock Gates), Battle Fanfare, and Level-Up!
 */
export function playBrassNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);

  const holdTime = Math.max(0.1, durationSec);
  const attack = Math.min(0.052, holdTime * 0.32);
  const release = 0.2;
  const stopTime = time + holdTime + release;

  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);
  osc1.detune.setValueAtTime(-4.5, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq, time);
  osc2.detune.setValueAtTime(4.5, time);

  const oscHorn = ctx.createOscillator();
  oscHorn.type = 'triangle';
  oscHorn.frequency.setValueAtTime(Math.max(55, freq * 0.5), time);
  const hornGain = ctx.createGain();
  hornGain.gain.setValueAtTime(0.22, time);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(4.8, time);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.0055, time + Math.min(0.32, holdTime * 0.75));
  lfo.connect(lfoDepth);
  lfoDepth.connect(osc1.frequency);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(1.85, time);
  filter.frequency.setValueAtTime(Math.max(300, freq * 1.25), time);
  filter.frequency.linearRampToValueAtTime(Math.min(4600, freq * 7.6), time + attack * 1.45);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(580, freq * 3.6),
    time + Math.min(0.38, holdTime + 0.06),
  );

  const env = ctx.createGain();
  const peak = vel * 0.185;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.85, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc1.connect(filter);
  osc2.connect(filter);
  oscHorn.connect(hornGain);
  hornGain.connect(filter);
  filter.connect(env);
  env.connect(input);

  osc1.start(time);
  osc2.start(time);
  oscHorn.start(time);
  lfo.start(time);
  osc1.stop(stopTime + 0.02);
  osc2.stop(stopTime + 0.02);
  oscHorn.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);

  osc1.onended = cleanup;
}

/**
 * GM 19 — Gothic Church Pipe Organ:
 * Authentic multi-rank organ pipes (16' sub-principal + 8' diapason + 4' octave + 2' fifteenth)
 * with subtle pneumatic wind-chest chiff and cathedral sustain — iconic for Lumbridge Chapel,
 * Prayer Altars, and Spooky (Draynor Manor)!
 */
export function playOrganNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.5);

  const holdTime = Math.max(0.16, durationSec);
  const attack = 0.036;
  const release = 0.24;
  const stopTime = time + holdTime + release;

  // Classic Baroque church organ stops: [ratio, wave, gain, detuneCents]
  const ranks: ReadonlyArray<readonly [number, OscillatorType, number, number]> = [
    [0.5, 'sine', 0.34, 0], // 16' Subbass
    [1.0, 'triangle', 0.55, -2.5], // 8' Principal
    [1.0, 'sawtooth', 0.22, 2.5], // 8' Reed color
    [2.0, 'sine', 0.28, 1.5], // 4' Octave
    [3.0, 'sine', 0.14, -1.5], // 2 2/3' Nazard
    [4.0, 'sine', 0.1, 2.0], // 2' Fifteenth
  ];

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(0.8, time);
  lp.frequency.setValueAtTime(Math.min(4800, freq * 7.2), time);

  const env = ctx.createGain();
  const peak = vel * 0.175;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.94, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  lp.connect(env);
  env.connect(input);

  let mainOsc: OscillatorNode | null = null;
  for (const [ratio, type, amp, detune] of ranks) {
    const rankFreq = freq * ratio;
    if (rankFreq < 32 || rankFreq > 12000) continue;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(rankFreq, time);
    if (detune !== 0) osc.detune.setValueAtTime(detune, time);

    const rg = ctx.createGain();
    rg.gain.setValueAtTime(amp, time);

    osc.connect(rg);
    rg.connect(lp);
    osc.start(time);
    osc.stop(stopTime + 0.02);
    if (!mainOsc) mainOsc = osc;
  }

  // Subtle organ pipe chiff (wind onset)
  const chiff = ctx.createBufferSource();
  chiff.buffer = getPinkNoiseBuffer(ctx);
  const cf = ctx.createBiquadFilter();
  cf.type = 'bandpass';
  cf.frequency.setValueAtTime(Math.min(3400, freq * 3.0), time);
  cf.Q.setValueAtTime(3.0, time);
  const cg = ctx.createGain();
  cg.gain.setValueAtTime(0.0001, time);
  cg.gain.linearRampToValueAtTime(vel * 0.032, time + 0.014);
  cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);

  chiff.connect(cf);
  cf.connect(cg);
  cg.connect(input);
  chiff.start(time);
  chiff.stop(time + 0.08);

  if (mainOsc) mainOsc.onended = cleanup;
  else cleanup();
}

/**
 * GM 105 — Middle-Eastern Plucked Oud:
 * Resonant fretless double-course lute with pear-shaped wooden body formant, crisp risha
 * plectrum transient, and authentic attack pitch settle — heart of Sands of Al Kharid!
 */
export function playOudNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);

  const ringTime = Math.max(durationSec, 0.24);
  const releaseTail = Math.min(0.42, ringTime * 0.68 + 0.14);
  const stopTime = time + ringTime + releaseTail;

  const oscA = ctx.createOscillator();
  oscA.type = 'triangle';
  oscA.frequency.setValueAtTime(freq * 1.008, time);
  oscA.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
  oscA.detune.setValueAtTime(-4.5, time);

  const oscB = ctx.createOscillator();
  oscB.type = 'sawtooth';
  oscB.frequency.setValueAtTime(freq * 1.008, time);
  oscB.frequency.exponentialRampToValueAtTime(freq, time + 0.02);
  oscB.detune.setValueAtTime(4.5, time);

  const oscBMix = ctx.createGain();
  oscBMix.gain.setValueAtTime(0.42, time);

  const bodyFormant = ctx.createBiquadFilter();
  bodyFormant.type = 'peaking';
  bodyFormant.frequency.setValueAtTime(clamp(freq * 1.8, 340, 920), time);
  bodyFormant.Q.setValueAtTime(2.2, time);
  bodyFormant.gain.setValueAtTime(6.0, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.4, time);
  lp.frequency.setValueAtTime(Math.min(5800, freq * 8.5), time);
  lp.frequency.exponentialRampToValueAtTime(
    Math.max(480, freq * 2.4),
    time + Math.min(0.28, ringTime + 0.08),
  );

  const env = ctx.createGain();
  const peak = vel * 0.24;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.004);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.2), time + ringTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscA.connect(bodyFormant);
  oscB.connect(oscBMix);
  oscBMix.connect(bodyFormant);
  bodyFormant.connect(lp);
  lp.connect(env);
  env.connect(input);

  // Crisp risha plectrum snap
  const risha = ctx.createBufferSource();
  risha.buffer = getWhiteNoiseBuffer(ctx);
  const rf = ctx.createBiquadFilter();
  rf.type = 'bandpass';
  rf.frequency.setValueAtTime(Math.min(3800, freq * 5.2), time);
  rf.Q.setValueAtTime(2.8, time);
  const rg = ctx.createGain();
  rg.gain.setValueAtTime(vel * 0.08, time);
  rg.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);

  risha.connect(rf);
  rf.connect(rg);
  rg.connect(input);

  oscA.start(time);
  oscB.start(time);
  risha.start(time);
  oscA.stop(stopTime + 0.02);
  oscB.stop(stopTime + 0.02);
  risha.stop(time + 0.024);

  oscA.onended = cleanup;
}

/**
 * GM 14 — Tubular Bells / Ceremonial Chimes:
 * Shimmering metallic inharmonic partials with noble concert-hall decay.
 */
export function playChimeNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);

  const decayTime = Math.max(0.52, durationSec * 1.5);

  const partials: ReadonlyArray<readonly [number, number, number]> = [
    [1.0, 1.0, 1.0],
    [2.0, 0.46, 0.76],
    [2.756, 0.24, 0.48],
    [4.07, 0.13, 0.34],
    [5.404, 0.07, 0.24],
  ];

  let mainOsc: OscillatorNode | null = null;
  for (const [ratio, amp, decayFactor] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * ratio, time);

    const g = ctx.createGain();
    const pGain = vel * 0.155 * amp;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(pGain, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decayTime * decayFactor);

    osc.connect(g);
    g.connect(input);
    osc.start(time);
    osc.stop(time + decayTime * decayFactor + 0.02);

    if (!mainOsc) mainOsc = osc;
  }

  if (mainOsc) {
    mainOsc.onended = cleanup;
  } else {
    cleanup();
  }
}

/**
 * GM 52 — Ethereal Cathedral Choir Pad:
 * Triple-formant vocal "Ooh/Aah" swell with gentle vibrato for Draynor Manor & Wizard's Tower.
 */
export function playChoirNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.52);

  const holdTime = Math.max(0.24, durationSec);
  const attack = Math.min(0.26, holdTime * 0.45);
  const release = 0.42;
  const stopTime = time + holdTime + release;

  const oscA = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscA.frequency.setValueAtTime(freq, time);
  oscA.detune.setValueAtTime(-6, time);

  const oscB = ctx.createOscillator();
  oscB.type = 'triangle';
  oscB.frequency.setValueAtTime(freq, time);
  oscB.detune.setValueAtTime(6, time);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.1, time);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0.01, time);
  lfoDepth.gain.linearRampToValueAtTime(freq * 0.006, time + Math.min(0.4, holdTime * 0.7));
  lfo.connect(lfoDepth);
  lfoDepth.connect(oscA.frequency);
  lfoDepth.connect(oscB.frequency);

  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.setValueAtTime(480, time);
  f1.Q.setValueAtTime(3.2, time);

  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.setValueAtTime(1060, time);
  f2.Q.setValueAtTime(4.0, time);

  const f3 = ctx.createBiquadFilter();
  f3.type = 'bandpass';
  f3.frequency.setValueAtTime(2550, time);
  f3.Q.setValueAtTime(4.5, time);

  const f2Gain = ctx.createGain();
  f2Gain.gain.setValueAtTime(0.65, time);
  const f3Gain = ctx.createGain();
  f3Gain.gain.setValueAtTime(0.28, time);

  const env = ctx.createGain();
  const peak = vel * 0.24;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.9, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscA.connect(f1);
  oscB.connect(f1);
  oscA.connect(f2);
  oscB.connect(f2);
  oscA.connect(f3);

  f1.connect(env);
  f2.connect(f2Gain);
  f2Gain.connect(env);
  f3.connect(f3Gain);
  f3Gain.connect(env);
  env.connect(input);

  oscA.start(time);
  oscB.start(time);
  lfo.start(time);
  oscA.stop(stopTime + 0.02);
  oscB.stop(stopTime + 0.02);
  lfo.stop(stopTime + 0.02);

  oscA.onended = cleanup;
}

/**
 * GM 12 — Tropical Rosewood Marimba:
 * Warm hollow wooden mallet bars with crisp 4th-harmonic bar overtone & soft felt-mallet strike —
 * iconic tropical voice for Karamja Shores ("Jungle Island")!
 */
export function playMarimbaNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);

  const ringTime = clamp(Math.max(durationSec * 0.85, 0.24), 0.22, 0.72);
  const stopTime = time + ringTime + 0.12;

  // Fundamental rosewood bar tone
  const oscFund = ctx.createOscillator();
  oscFund.type = 'sine';
  oscFund.frequency.setValueAtTime(freq, time);

  // Classic tuned marimba bar 4th harmonic (2 octaves up) with rapid decay
  const osc4th = ctx.createOscillator();
  osc4th.type = 'sine';
  osc4th.frequency.setValueAtTime(Math.min(14000, freq * 3.98), time);

  const g4 = ctx.createGain();
  g4.gain.setValueAtTime(0.0001, time);
  g4.gain.linearRampToValueAtTime(vel * 0.11, time + 0.003);
  g4.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.085, ringTime * 0.45));

  // Subtle wooden resonator body harmonic
  const oscSub = ctx.createOscillator();
  oscSub.type = 'triangle';
  oscSub.frequency.setValueAtTime(freq, time);

  const subFilter = ctx.createBiquadFilter();
  subFilter.type = 'lowpass';
  subFilter.frequency.setValueAtTime(Math.min(2800, freq * 2.8), time);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.32, time);

  // Mallet strike transient
  const knock = ctx.createBufferSource();
  knock.buffer = getPinkNoiseBuffer(ctx);
  const kf = ctx.createBiquadFilter();
  kf.type = 'bandpass';
  kf.frequency.setValueAtTime(clamp(freq * 3.4, 700, 3800), time);
  kf.Q.setValueAtTime(2.6, time);
  const kg = ctx.createGain();
  kg.gain.setValueAtTime(vel * 0.085, time);
  kg.gain.exponentialRampToValueAtTime(0.0001, time + 0.016);

  const env = ctx.createGain();
  const peak = vel * 0.29;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.004);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0004, peak * 0.18), time + ringTime * 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscFund.connect(env);
  oscSub.connect(subFilter);
  subFilter.connect(subGain);
  subGain.connect(env);
  env.connect(input);

  osc4th.connect(g4);
  g4.connect(input);

  knock.connect(kf);
  kf.connect(kg);
  kg.connect(input);

  oscFund.start(time);
  oscSub.start(time);
  osc4th.start(time);
  knock.start(time);

  oscFund.stop(stopTime + 0.02);
  oscSub.stop(stopTime + 0.02);
  osc4th.stop(time + 0.12);
  knock.stop(time + 0.024);

  oscFund.onended = cleanup;
}

/**
 * GM 8 — Crystalline Baroque Celesta:
 * Shimmering struck steel-plate music-box bell-piano for Book of Spells, Vision,
 * Runic Sanctum (Runecrafting Altars) & Ruins of Camdozaal!
 */
export function playCelestaNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.48);

  const ringTime = clamp(Math.max(durationSec, 0.42), 0.36, 1.4);
  const stopTime = time + ringTime + 0.36;

  // Pure glowing sine fundamental + subtle celesta inharmonic sparkle partials
  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(Math.min(16000, freq * 2.002), time);

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(Math.min(18000, freq * 3.015), time);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, time);
  g2.gain.linearRampToValueAtTime(vel * 0.095, time + 0.004);
  g2.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.45, ringTime * 0.72));

  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(0.0001, time);
  g3.gain.linearRampToValueAtTime(vel * 0.042, time + 0.003);
  g3.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.24, ringTime * 0.45));

  // Delicate felt-hammer ping
  const hammer = ctx.createBufferSource();
  hammer.buffer = getWhiteNoiseBuffer(ctx);
  const hf = ctx.createBiquadFilter();
  hf.type = 'bandpass';
  hf.frequency.setValueAtTime(clamp(freq * 4.6, 1800, 6800), time);
  hf.Q.setValueAtTime(3.2, time);
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(vel * 0.032, time);
  hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.012);

  const env = ctx.createGain();
  const peak = vel * 0.22;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.006);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.3), time + ringTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  osc1.connect(env);
  env.connect(input);
  osc2.connect(g2);
  g2.connect(input);
  osc3.connect(g3);
  g3.connect(input);
  hammer.connect(hf);
  hf.connect(hg);
  hg.connect(input);

  osc1.start(time);
  osc2.start(time);
  osc3.start(time);
  hammer.start(time);

  osc1.stop(stopTime + 0.02);
  osc2.stop(stopTime + 0.02);
  osc3.stop(stopTime + 0.02);
  hammer.stop(time + 0.02);

  osc1.onended = cleanup;
}

/**
 * GM 109 — Medieval Highland Bagpipe / Rustic Chanter:
 * Reedy buzzing double-reed chanter with subtle low octave/fifth drone undertone and
 * traditional slight grace-pitch inflection — for Long Way Home & Halls of the Dwarves!
 */
export function playBagpipeNote(params: VoicePlayParams): void {
  const { ctx, destination, reverbSend, time, freq, durationSec, velocity, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.34);

  const holdTime = Math.max(0.11, durationSec);
  const attack = Math.min(0.036, holdTime * 0.3);
  const release = 0.14;
  const stopTime = time + holdTime + release;

  // Main double-reed chanter with subtle Celtic grace-note onset inflection
  const oscChanter = ctx.createOscillator();
  oscChanter.type = 'sawtooth';
  oscChanter.frequency.setValueAtTime(freq * 0.988, time);
  oscChanter.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.028, holdTime * 0.25));

  const oscDetune = ctx.createOscillator();
  oscDetune.type = 'square';
  oscDetune.frequency.setValueAtTime(freq, time);
  oscDetune.detune.setValueAtTime(5.5, time);

  const detuneGain = ctx.createGain();
  detuneGain.gain.setValueAtTime(0.42, time);

  // Warm soft low octave drone undertone
  const oscDrone = ctx.createOscillator();
  oscDrone.type = 'sawtooth';
  oscDrone.frequency.setValueAtTime(Math.max(45, freq * 0.5), time);

  const droneLp = ctx.createBiquadFilter();
  droneLp.type = 'lowpass';
  droneLp.frequency.setValueAtTime(Math.min(720, freq * 1.4), time);
  const droneGain = ctx.createGain();
  droneGain.gain.setValueAtTime(0.22, time);

  // Characteristic bagpipe nasal reed formants (~950Hz & ~2100Hz)
  const formantA = ctx.createBiquadFilter();
  formantA.type = 'peaking';
  formantA.frequency.setValueAtTime(clamp(freq * 2.2, 620, 1450), time);
  formantA.Q.setValueAtTime(2.8, time);
  formantA.gain.setValueAtTime(6.2, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(1.2, time);
  lp.frequency.setValueAtTime(Math.min(3100, freq * 4.4), time);

  const env = ctx.createGain();
  const peak = vel * 0.135;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + attack);
  env.gain.setValueAtTime(peak * 0.92, time + holdTime);
  env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

  oscChanter.connect(formantA);
  oscDetune.connect(detuneGain);
  detuneGain.connect(formantA);
  formantA.connect(lp);
  lp.connect(env);

  oscDrone.connect(droneLp);
  droneLp.connect(droneGain);
  droneGain.connect(env);

  env.connect(input);

  oscChanter.start(time);
  oscDetune.start(time);
  oscDrone.start(time);

  oscChanter.stop(stopTime + 0.02);
  oscDetune.stop(stopTime + 0.02);
  oscDrone.stop(stopTime + 0.02);

  oscChanter.onended = cleanup;
}

// ===========================================================================
// 2007 Medieval & Ethnic Percussion Kit
// ===========================================================================

/**
 * Authentic medieval & regional percussion bank:
 * tuned timpani, war drums, frame drums, Renaissance snare, darbuka doum/tek,
 * tambourine, shaker, wooden rim, and delicate triangle bell.
 */
export function playPercussionHit(params: PercussionPlayParams): void {
  const { ctx, destination, reverbSend, time, kind, velocity, freq, pan = 0 } = params;
  const vel = clamp(velocity, 0.01, 1);

  if (kind === 'timpani') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.28);
    const baseFreq = freq ?? 73.42; // D2 default
    const stopTime = time + 0.62;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.48, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.055);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.96, stopTime);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(baseFreq * 1.35, time);
    sub.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.05);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.34, time + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    const mallet = ctx.createBufferSource();
    mallet.buffer = getPinkNoiseBuffer(ctx);
    const mf = ctx.createBiquadFilter();
    mf.type = 'bandpass';
    mf.frequency.setValueAtTime(420, time);
    mf.Q.setValueAtTime(1.5, time);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(vel * 0.18, time);
    mg.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    osc.connect(env);
    sub.connect(env);
    env.connect(input);
    mallet.connect(mf);
    mf.connect(mg);
    mg.connect(input);

    osc.start(time);
    sub.start(time);
    mallet.start(time);
    osc.stop(stopTime + 0.02);
    sub.stop(stopTime + 0.02);
    mallet.stop(time + 0.06);
    osc.onended = cleanup;
    return;
  }

  if (kind === 'war_drum') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.32);
    const baseHz = freq ?? 62;
    const dur = 0.44;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseHz * 2.1, time);
    osc.frequency.exponentialRampToValueAtTime(baseHz, time + 0.05);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.78, time + dur);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(baseHz * 3.0, time);
    body.frequency.exponentialRampToValueAtTime(baseHz * 1.4, time + 0.09);

    const bodyG = ctx.createGain();
    bodyG.gain.setValueAtTime(vel * 0.14, time);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.38, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const hide = ctx.createBufferSource();
    hide.buffer = getPinkNoiseBuffer(ctx);
    const hf = ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.frequency.setValueAtTime(520, time);
    hf.Q.setValueAtTime(1.2, time);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(vel * 0.24, time);
    hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);

    osc.connect(env);
    env.connect(input);
    body.connect(bodyG);
    bodyG.connect(input);
    hide.connect(hf);
    hf.connect(hg);
    hg.connect(input);

    osc.start(time);
    body.start(time);
    hide.start(time);
    osc.stop(time + dur + 0.02);
    body.stop(time + 0.16);
    hide.stop(time + 0.08);
    osc.onended = cleanup;
    return;
  }

  if (kind === 'snare') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.22);
    const dur = 0.15;

    // Wooden shell pop
    const shell = ctx.createOscillator();
    shell.type = 'triangle';
    shell.frequency.setValueAtTime(220, time);
    shell.frequency.exponentialRampToValueAtTime(132, time + 0.045);

    const shellG = ctx.createGain();
    shellG.gain.setValueAtTime(0.0001, time);
    shellG.gain.linearRampToValueAtTime(vel * 0.2, time + 0.002);
    shellG.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);

    // Crisp Renaissance gut-wire snare rattle
    const wires = ctx.createBufferSource();
    wires.buffer = getWhiteNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2600, time);
    hp.Q.setValueAtTime(1.1, time);

    const wireG = ctx.createGain();
    wireG.gain.setValueAtTime(0.0001, time);
    wireG.gain.linearRampToValueAtTime(vel * 0.22, time + 0.003);
    wireG.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    shell.connect(shellG);
    shellG.connect(input);
    wires.connect(hp);
    hp.connect(wireG);
    wireG.connect(input);

    shell.start(time);
    wires.start(time);
    shell.stop(time + 0.095);
    wires.stop(time + dur + 0.02);
    wires.onended = cleanup;
    return;
  }

  if (kind === 'frame_low' || kind === 'frame_high') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.16);
    const startHz = kind === 'frame_low' ? 148 : 235;
    const endHz = kind === 'frame_low' ? 76 : 138;
    const dur = kind === 'frame_low' ? 0.2 : 0.13;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + 0.045);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.24, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const noise = ctx.createBufferSource();
    noise.buffer = getPinkNoiseBuffer(ctx);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(kind === 'frame_low' ? 680 : 1250, time);
    nf.Q.setValueAtTime(1.8, time);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vel * 0.12, time);
    ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);

    osc.connect(env);
    env.connect(input);
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(input);

    osc.start(time);
    noise.start(time);
    osc.stop(time + dur + 0.02);
    noise.stop(time + 0.045);
    osc.onended = cleanup;
    return;
  }

  if (kind === 'darbuka_doum') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.24);
    const dur = 0.28;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(188, time);
    osc.frequency.exponentialRampToValueAtTime(92, time + 0.055);
    osc.frequency.exponentialRampToValueAtTime(84, time + dur);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(340, time);
    overtone.frequency.exponentialRampToValueAtTime(185, time + 0.06);

    const otGain = ctx.createGain();
    otGain.gain.setValueAtTime(vel * 0.09, time);
    otGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.32, time + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(env);
    env.connect(input);
    overtone.connect(otGain);
    otGain.connect(input);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.02);
    overtone.stop(time + 0.1);
    osc.onended = cleanup;
    return;
  }

  if (kind === 'darbuka_tek') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
    const dur = 0.09;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1060, time);
    osc.frequency.exponentialRampToValueAtTime(520, time + 0.035);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.19, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const snap = ctx.createBufferSource();
    snap.buffer = getWhiteNoiseBuffer(ctx);
    const sf = ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.setValueAtTime(3100, time);
    sf.Q.setValueAtTime(2.6, time);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(vel * 0.18, time);
    sg.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);

    osc.connect(env);
    env.connect(input);
    snap.connect(sf);
    sf.connect(sg);
    sg.connect(input);

    osc.start(time);
    snap.start(time);
    osc.stop(time + dur + 0.02);
    snap.stop(time + 0.04);
    osc.onended = cleanup;
    return;
  }

  if (kind === 'triangle_bell') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.36);
    const dur = 0.36;
    const base = freq ?? 3420;
    const ratios = [1.0, 1.54, 2.38] as const;
    let main: OscillatorNode | null = null;
    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratios[i], time);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime((vel * 0.09) / (i + 1), time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur / (1 + i * 0.35));
      osc.connect(g);
      g.connect(input);
      osc.start(time);
      osc.stop(time + dur + 0.02);
      if (!main) main = osc;
    }
    if (main) main.onended = cleanup;
    else cleanup();
    return;
  }

  if (kind === 'rim') {
    const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.15);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, time);
    osc.frequency.exponentialRampToValueAtTime(480, time + 0.025);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.14, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);

    osc.connect(env);
    env.connect(input);
    osc.start(time);
    osc.stop(time + 0.05);
    osc.onended = cleanup;
    return;
  }

  // Shaker / tambourine
  const { input, cleanup } = createVoiceOutput(ctx, destination, pan, reverbSend, 0.2);
  const dur = kind === 'tambourine' ? 0.13 : 0.055;
  const noise = ctx.createBufferSource();
  noise.buffer = getWhiteNoiseBuffer(ctx);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(kind === 'tambourine' ? 5200 : 6200, time);

  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.setValueAtTime(8400, time);
  bp.gain.setValueAtTime(kind === 'tambourine' ? 6 : 2, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(vel * (kind === 'tambourine' ? 0.11 : 0.065), time + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  noise.connect(hp);
  hp.connect(bp);
  bp.connect(env);
  env.connect(input);

  noise.start(time);
  noise.stop(time + dur + 0.02);
  noise.onended = cleanup;
}

/** Dispatch any melodic instrument voice cleanly. */
export function playMelodicVoice(voice: MelodicVoice, params: VoicePlayParams): void {
  switch (voice) {
    case 'harp':
      playHarpNote(params);
      break;
    case 'lute':
      playLuteNote(params);
      break;
    case 'harpsichord':
      playHarpsichordNote(params);
      break;
    case 'flute':
      playFluteNote(params);
      break;
    case 'woodwind':
      playWoodwindNote(params);
      break;
    case 'pizzicato':
      playPizzicatoNote(params);
      break;
    case 'strings':
      playStringPadNote(params);
      break;
    case 'fiddle':
      playFiddleNote(params);
      break;
    case 'accordion':
      playAccordionNote(params);
      break;
    case 'bass':
      playBassNote(params);
      break;
    case 'brass':
      playBrassNote(params);
      break;
    case 'organ':
      playOrganNote(params);
      break;
    case 'oud':
      playOudNote(params);
      break;
    case 'chime':
      playChimeNote(params);
      break;
    case 'choir':
      playChoirNote(params);
      break;
    case 'marimba':
      playMarimbaNote(params);
      break;
    case 'celesta':
      playCelestaNote(params);
      break;
    case 'bagpipe':
      playBagpipeNote(params);
      break;
  }
}
