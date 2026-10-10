/**
 * Roulette sounds, synthesised with the Web Audio API (no audio files, no licences,
 * no dependencies). Optional by design: every call is guarded, and a missing, blocked
 * or failing audio system is silently ignored, so it can never stop the sequence.
 *
 * Signal chain: every voice → master gain → compressor (limiter) → speakers. The
 * compressor lets voices be louder without clipping; the master gain makes mute instant.
 *
 * - casino: a click + tone tick per reel frame (slowing with the reel), a "clack" stop,
 *   and a bright chord over a low thump for the final reveal.
 * - cinematic: a rising filtered drone under the spin and a low impact on each reveal;
 *   the final reveal is longer and heavier.
 *
 * Nothing plays until `unlock()` runs inside a user gesture (browser autoplay rules).
 */

export type SoundStyle = "casino" | "cinematic";

/**
 * Easing for the reel and the roulette wheel: a gentle start, then a long, slow finish.
 * Shared with the CSS (via a custom property) so the ticks below land on the frames.
 */
export const SPIN_EASING = [0.3, 0.05, 0.1, 1] as const;
export const SPIN_EASING_CSS = `cubic-bezier(${SPIN_EASING.join(", ")})`;

function bezier(p1: number, p2: number, s: number) {
  const u = 1 - s;
  return 3 * u * u * s * p1 + 3 * u * s * s * p2 + s * s * s;
}

/**
 * Times (ms) at which a reel of `frames` items, animated over `durationMs` with
 * SPIN_EASING, reaches each frame. Solves the cubic-bezier numerically (bisection).
 */
export function tickTimes(frames: number, durationMs: number): number[] {
  const [x1, y1, x2, y2] = SPIN_EASING;
  return Array.from({ length: frames }, (_, i) => {
    const progress = frames === 1 ? 1 : i / (frames - 1);
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 40; step++) {
      const mid = (lo + hi) / 2;
      if (bezier(y1, y2, mid) < progress) lo = mid;
      else hi = mid;
    }
    return durationMs * bezier(x1, x2, (lo + hi) / 2);
  });
}

type ContextFactory = () => AudioContext | null;

const defaultFactory: ContextFactory = () => {
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  return Ctor ? new Ctor() : null;
};

/** Output level of the master bus (before the limiter). */
export const MASTER_LEVEL = 0.9;

/** Peak levels per voice (relative; the compressor catches overlaps). */
export const LEVELS = {
  tick: 0.4,
  stop: 0.55,
  finalChord: 0.32,
  finalThump: 0.75,
  drone: 0.2,
  droneFinal: 0.28,
  impact: 0.7,
  impactFinal: 0.95,
  choice: 0.4,
} as const;

type Source = AudioScheduledSourceNode;

export function createSound(factory: ContextFactory = defaultFactory) {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let unlocked = false;
  let muted = false;
  let style: SoundStyle = "casino";
  const active = new Set<Source>();

  const track = (source: Source) => {
    active.add(source);
    source.onended = () => active.delete(source);
    return source;
  };

  /** Stops every scheduled or playing voice (Skip, mute, leaving the page). */
  function stopAll() {
    for (const source of active) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    }
    active.clear();
  }

  const safely = (play: (ctx: AudioContext, out: AudioNode) => void) => {
    if (muted || !unlocked || !ctx || !master) return;
    try {
      play(ctx, master);
    } catch {
      // Audio is decoration; ignore any failure.
    }
  };

  /** Fast attack, exponential decay: no clicks, clear transients. */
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
    envelope(gain, at, opts.peak, 0.004, opts.decay);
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
    // Deterministic pseudo-noise (texture only; no game randomness, no Math.random).
    let seed = 22695477;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      data[i] = seed / 2 ** 31 - 1;
    }
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    source.buffer = buffer;
    filter.type = opts.filter;
    filter.frequency.setValueAtTime(opts.freq, at);
    envelope(gain, at, opts.peak, 0.003, opts.length);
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
        // Ignore.
      }
      if (value) stopAll(); // silence what was already scheduled, immediately
    },
    setStyle(value: SoundStyle) {
      style = value;
    },
    stopAll,
    /** Call inside the click handler that starts or continues the sequence. */
    unlock() {
      try {
        ctx ??= factory();
        if (ctx && !master) {
          const compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-14, ctx.currentTime);
          compressor.knee.setValueAtTime(6, ctx.currentTime);
          compressor.ratio.setValueAtTime(8, ctx.currentTime);
          compressor.attack.setValueAtTime(0.002, ctx.currentTime);
          compressor.release.setValueAtTime(0.2, ctx.currentTime);
          master = ctx.createGain();
          master.gain.setValueAtTime(muted ? 0 : MASTER_LEVEL, ctx.currentTime);
          master.connect(compressor).connect(ctx.destination);
        }
        unlocked = ctx !== null && master !== null;
        if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
      } catch {
        ctx = null;
        master = null;
        unlocked = false;
      }
    },
    /** `ticks`: ms offsets of each reel frame (see `tickTimes`). */
    spin(ticks: number[], final: boolean) {
      safely((c, out) => {
        const now = c.currentTime;
        const end = (ticks.at(-1) ?? 0) / 1000;
        if (style === "casino") {
          for (const [i, t] of ticks.entries()) {
            const at = now + t / 1000;
            const late = i >= ticks.length - 4; // the last, slowest ticks drop in pitch
            noise(c, out, at, {
              length: 0.012,
              peak: LEVELS.tick * 0.6,
              filter: "highpass",
              freq: 3000,
            });
            tone(c, out, at, {
              freq: late ? (final ? 820 : 980) : 1250,
              peak: LEVELS.tick,
              decay: 0.05,
            });
          }
          return;
        }
        const osc = c.createOscillator();
        const sub = c.createOscillator();
        const filter = c.createBiquadFilter();
        const gain = c.createGain();
        osc.type = "sawtooth";
        sub.type = "sine";
        osc.frequency.setValueAtTime(final ? 55 : 70, now);
        osc.frequency.exponentialRampToValueAtTime(final ? 165 : 140, now + end);
        sub.frequency.setValueAtTime(final ? 41 : 52, now);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(260, now);
        filter.frequency.exponentialRampToValueAtTime(final ? 1800 : 1100, now + end);
        const peak = final ? LEVELS.droneFinal : LEVELS.drone;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + end);
        gain.gain.linearRampToValueAtTime(0.0001, now + end + 0.12);
        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain).connect(out);
        track(osc).start(now);
        track(sub).start(now);
        osc.stop(now + end + 0.15);
        sub.stop(now + end + 0.15);
      });
    },
    /** The reel has stopped on the result. */
    land(final: boolean) {
      safely((c, out) => {
        const now = c.currentTime;
        if (style === "casino") {
          noise(c, out, now, {
            length: 0.02,
            peak: LEVELS.stop * 0.7,
            filter: "bandpass",
            freq: 2500,
          });
          tone(c, out, now, { freq: 380, type: "square", peak: LEVELS.stop * 0.6, decay: 0.12 });
          if (final) {
            tone(c, out, now, {
              freq: 90,
              to: 45,
              type: "sine",
              peak: LEVELS.finalThump,
              decay: 0.6,
            });
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) =>
              tone(c, out, now + 0.08 + i * 0.07, {
                freq,
                type: "sine",
                peak: LEVELS.finalChord,
                decay: 1.1,
              })
            );
          }
          return;
        }
        const peak = final ? LEVELS.impactFinal : LEVELS.impact;
        tone(c, out, now, {
          freq: final ? 120 : 100,
          to: final ? 38 : 48,
          type: "sine",
          peak,
          decay: final ? 1.6 : 0.7,
        });
        noise(c, out, now, {
          length: final ? 1.1 : 0.4,
          peak: peak * 0.55,
          filter: "lowpass",
          freq: final ? 1400 : 900,
        });
        if (final)
          tone(c, out, now + 0.05, { freq: 220, type: "sawtooth", peak: 0.18, decay: 1.4 });
      });
    },
    /** The Antihero choice appears. */
    choice() {
      safely((c, out) => {
        const now = c.currentTime;
        tone(c, out, now, { freq: 220, type: "sine", peak: LEVELS.choice, decay: 0.8 });
        tone(c, out, now + 0.18, { freq: 165, type: "sine", peak: LEVELS.choice, decay: 1 });
      });
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
