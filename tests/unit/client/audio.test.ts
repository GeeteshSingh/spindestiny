import { describe, expect, it, vi } from "vitest";
import { LEVELS, MASTER_LEVEL, createSound, tickTimes } from "@/lib/client/audio";

/** Minimal fake of the Web Audio graph: records what was scheduled, peaks and stops. */
function fakeContext(options: { resumeRejects?: boolean } = {}) {
  const log: string[] = [];
  const peaks: number[] = [];
  const sources: { stop: ReturnType<typeof vi.fn> }[] = [];
  const param = (track = false) => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn((v: number) => track && peaks.push(v)),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  });
  const node = (kind: string) => ({
    kind,
    connect: vi.fn(function (this: unknown, target: unknown) {
      return target ?? this;
    }),
    disconnect: vi.fn(),
  });
  const source = (kind: string, extra: object) => {
    log.push(kind);
    const s = { ...node(kind), ...extra, start: vi.fn(), stop: vi.fn(), onended: null };
    sources.push(s);
    return s;
  };
  const master = { ...node("gain"), gain: param() };
  let gains = 0;
  const ctx = {
    currentTime: 0,
    state: "suspended",
    sampleRate: 44100,
    destination: node("destination"),
    resume: vi.fn(() =>
      options.resumeRejects ? Promise.reject(new Error("blocked")) : Promise.resolve()
    ),
    createDynamicsCompressor: vi.fn(() => {
      log.push("compressor");
      return {
        ...node("compressor"),
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
      };
    }),
    createOscillator: vi.fn(() => source("osc", { type: "sine", frequency: param() })),
    createGain: vi.fn(() => (gains++ === 0 ? master : { ...node("gain"), gain: param(true) })),
    createBiquadFilter: vi.fn(() => ({ ...node("filter"), type: "lowpass", frequency: param() })),
    createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(441) })),
    createBufferSource: vi.fn(() => source("noise", { buffer: null })),
  };
  return { ctx, log, peaks, sources, master };
}

const as = (c: unknown) => c as AudioContext;

describe("tickTimes (shared spin easing)", () => {
  const t = tickTimes(22, 2600);
  const gaps = t.slice(1).map((v, i) => v - t[i]!);

  it("starts at 0 and ends exactly at the duration", () => {
    expect(t).toHaveLength(22);
    expect(t[0]).toBeCloseTo(0, 6);
    expect(t.at(-1)).toBeCloseTo(2600, 3);
    for (const g of gaps) expect(g).toBeGreaterThan(0);
  });

  it("eases in, then finishes slowly: the last gaps are the longest", () => {
    const smallest = Math.min(...gaps);
    expect(gaps[0]!).toBeGreaterThan(smallest); // a gentle start, not instant full speed
    expect(gaps.at(-1)!).toBe(Math.max(...gaps)); // the slowest tick is the last
    expect(gaps.at(-1)!).toBeGreaterThan(4 * smallest); // a noticeably slow finish
  });
});

describe("createSound", () => {
  it("routes everything through a master gain and a limiter", () => {
    const { ctx, log, master } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.unlock();
    expect(log).toContain("compressor");
    expect(master.gain.setValueAtTime).toHaveBeenCalledWith(MASTER_LEVEL, 0);
    expect(master.connect).toHaveBeenCalledWith(expect.objectContaining({ kind: "compressor" }));
    // Voices go to the master bus, never straight to the speakers.
    const voices = ctx.createGain.mock.results.length;
    sound.land(false);
    const newGains = ctx.createGain.mock.results.slice(voices).map((r) => r.value);
    expect(newGains.length).toBeGreaterThan(0);
    for (const g of newGains) expect(g.connect).toHaveBeenCalledWith(master);
  });

  it("schedules a tick per frame and a stop sound in casino style", () => {
    const { ctx, log } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.unlock();
    sound.spin(tickTimes(8, 1500), false);
    sound.land(false);
    expect(log.filter((l) => l === "osc").length).toBeGreaterThanOrEqual(9);
  });

  it("uses a rising drone and an impact in cinematic style", () => {
    const { ctx, log } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.setStyle("cinematic");
    sound.unlock();
    sound.spin(tickTimes(8, 1500), true);
    sound.land(true);
    expect(log).toContain("osc");
    expect(log).toContain("noise");
  });

  it("the final reveal is louder than a tick, and no voice peaks above 1", () => {
    for (const style of ["casino", "cinematic"] as const) {
      const { ctx, peaks } = fakeContext();
      const sound = createSound(() => as(ctx));
      sound.setStyle(style);
      sound.unlock();
      sound.spin(tickTimes(4, 500), false);
      const spinPeak = Math.max(...peaks);
      peaks.length = 0;
      sound.land(true);
      const finalPeak = Math.max(...peaks);
      expect(finalPeak, style).toBeGreaterThan(spinPeak);
      expect(Math.max(spinPeak, finalPeak), style).toBeLessThanOrEqual(1);
    }
    expect(LEVELS.impactFinal).toBeGreaterThan(LEVELS.tick);
  });

  it("muting silences immediately: master to 0 and scheduled voices stopped", () => {
    const { ctx, sources, master } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.unlock();
    sound.spin(tickTimes(10, 2000), true);
    expect(sources.length).toBeGreaterThan(0);
    sound.setMuted(true);
    expect(master.gain.setValueAtTime).toHaveBeenLastCalledWith(0, 0);
    for (const s of sources) expect(s.stop).toHaveBeenCalledWith();
    const before = sources.length;
    sound.land(true);
    expect(sources.length).toBe(before); // nothing new while muted
    sound.setMuted(false);
    expect(master.gain.setValueAtTime).toHaveBeenLastCalledWith(MASTER_LEVEL, 0);
  });

  it("stopAll stops every scheduled voice (Skip)", () => {
    const { ctx, sources } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.unlock();
    sound.spin(tickTimes(6, 1000), false);
    sound.stopAll();
    for (const s of sources) expect(s.stop).toHaveBeenCalledWith();
    expect(() => sound.stopAll()).not.toThrow();
  });

  it("is silent when muted before unlock", () => {
    const { ctx, log } = fakeContext();
    const sound = createSound(() => as(ctx));
    sound.setMuted(true);
    sound.unlock();
    sound.spin(tickTimes(8, 1500), true);
    sound.land(true);
    sound.choice();
    expect(log.filter((l) => l === "osc" || l === "noise")).toEqual([]);
  });

  it("never throws when audio is unavailable, blocked or broken", async () => {
    const missing = createSound(() => null);
    expect(() => {
      missing.unlock();
      missing.spin([0, 100], true);
      missing.land(true);
      missing.setMuted(true);
      missing.stopAll();
    }).not.toThrow();

    const throwing = createSound(() => {
      throw new Error("no audio");
    });
    expect(() => {
      throwing.unlock();
      throwing.land(false);
    }).not.toThrow();

    const { ctx } = fakeContext({ resumeRejects: true });
    const blocked = createSound(() => as(ctx));
    expect(() => blocked.unlock()).not.toThrow();
    await Promise.resolve();

    const { ctx: broken } = fakeContext();
    broken.createOscillator = vi.fn(() => {
      throw new Error("node failure");
    });
    const failing = createSound(() => as(broken));
    failing.unlock();
    expect(() => failing.spin([0, 50], false)).not.toThrow();
  });

  it("does nothing before unlock (no audio without a user gesture)", () => {
    const { ctx, log } = fakeContext();
    const factory = vi.fn(() => as(ctx));
    const sound = createSound(factory);
    sound.spin([0, 100], false);
    expect(factory).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });
});
