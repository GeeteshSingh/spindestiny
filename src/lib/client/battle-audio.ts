/**
 * Battle Arena clash sound effects, synthesised with the Web Audio API.
 * 100% original to SpinDestiny, zero external dependencies, zero license requirements.
 */

type ContextFactory = () => AudioContext;

const defaultFactory: ContextFactory = () => {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new AudioCtx();
};

const MASTER_LEVEL = 0.35;

export type BattleSound = {
  setMuted: (value: boolean) => void;
  unlock: () => void;
  stopAll: () => void;
  playAttackImpact: (type?: "hit" | "blocked" | "heavy") => void;
  playBlock: () => void;
  playVictory: () => void;
  playDefeat: () => void;
};

type Source = AudioScheduledSourceNode;

export function createBattleSound(factory: ContextFactory = defaultFactory): BattleSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let unlocked = false;
  let muted = false;
  const active = new Set<Source>();

  const track = (source: Source) => {
    active.add(source);
    source.onended = () => active.delete(source);
    return source;
  };

  function stopAll() {
    for (const source of active) {
      try {
        source.stop();
      } catch {
        // Already stopped
      }
    }
    active.clear();
  }

  const safely = (play: (ctx: AudioContext, out: AudioNode) => void) => {
    if (muted || !unlocked || !ctx || !master) return;
    try {
      play(ctx, master);
    } catch {
      // Audio is decoration; safely ignore errors
    }
  };

  function envelope(g: GainNode, at: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  function tone(
    c: AudioContext,
    out: AudioNode,
    at: number,
    opts: { freq: number; to?: number; type?: OscillatorType; peak: number; decay: number }
  ) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = opts.type ?? "triangle";
    osc.frequency.setValueAtTime(opts.freq, at);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, at + opts.decay);
    envelope(gain, at, opts.peak, 0.003, opts.decay);
    osc.connect(gain).connect(out);
    track(osc).start(at);
    osc.stop(at + opts.decay + 0.05);
  }

  function noise(
    c: AudioContext,
    out: AudioNode,
    at: number,
    opts: { length: number; peak: number; filter: BiquadFilterType; freq: number }
  ) {
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * opts.length), c.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 4294967;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2 ** 31 - 1;
    }
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    source.buffer = buffer;
    filter.type = opts.filter;
    filter.frequency.setValueAtTime(opts.freq, at);
    envelope(gain, at, opts.peak, 0.002, opts.length);
    source.connect(filter).connect(gain).connect(out);
    track(source).start(at);
    source.stop(at + opts.length + 0.05);
  }

  return {
    setMuted(value: boolean) {
      muted = value;
      try {
        if (ctx && master) master.gain.setValueAtTime(value ? 0 : MASTER_LEVEL, ctx.currentTime);
      } catch {
        // Ignore
      }
      if (value) stopAll();
    },

    stopAll,

    unlock() {
      try {
        ctx ??= factory();
        if (ctx && !master) {
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-12, ctx.currentTime);
          compressor.knee.setValueAtTime(6, ctx.currentTime);
          compressor.ratio.setValueAtTime(6, ctx.currentTime);
          compressor.attack.setValueAtTime(0.003, ctx.currentTime);
          compressor.release.setValueAtTime(0.15, ctx.currentTime);

          master = ctx.createGain();
          master.gain.setValueAtTime(muted ? 0 : MASTER_LEVEL, ctx.currentTime);
          master.connect(compressor).connect(ctx.destination);
        }
        unlocked = ctx !== null && master !== null;
        if (ctx && ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
      } catch {
        ctx = null;
        master = null;
        unlocked = false;
      }
    },

    playAttackImpact(type = "hit") {
      safely((c, out) => {
        stopAll();
        const now = c.currentTime;

        if (type === "blocked") {
          // Sharp metal-on-shield deflection
          tone(c, out, now, { freq: 720, to: 480, type: "square", peak: 0.35, decay: 0.18 });
          noise(c, out, now, { length: 0.12, peak: 0.4, filter: "highpass", freq: 2800 });
          return;
        }

        // Punchy physical weapon impact
        tone(c, out, now, { freq: 130, to: 42, type: "sine", peak: 0.5, decay: 0.28 });
        noise(c, out, now, { length: 0.18, peak: 0.35, filter: "lowpass", freq: 1200 });

        if (type === "heavy") {
          tone(c, out, now + 0.02, { freq: 95, to: 30, type: "sawtooth", peak: 0.25, decay: 0.35 });
        }
      });
    },

    playBlock() {
      safely((c, out) => {
        stopAll();
        const now = c.currentTime;
        tone(c, out, now, { freq: 520, to: 650, type: "triangle", peak: 0.3, decay: 0.22 });
        noise(c, out, now, { length: 0.1, peak: 0.25, filter: "bandpass", freq: 1800 });
      });
    },

    playVictory() {
      safely((c, out) => {
        stopAll();
        const now = c.currentTime;
        // Ascending chord: D4 (293.66), F#4 (369.99), A4 (440), D5 (587.33)
        const chord = [293.66, 369.99, 440, 587.33];
        chord.forEach((freq, idx) => {
          tone(c, out, now + idx * 0.09, {
            freq,
            type: "triangle",
            peak: 0.32,
            decay: 0.9,
          });
        });
        tone(c, out, now, { freq: 85, to: 45, type: "sine", peak: 0.4, decay: 1.1 });
      });
    },

    playDefeat() {
      safely((c, out) => {
        stopAll();
        const now = c.currentTime;
        tone(c, out, now, { freq: 110, to: 35, type: "sine", peak: 0.35, decay: 0.8 });
      });
    },
  };
}
