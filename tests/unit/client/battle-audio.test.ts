import { describe, expect, it, vi } from "vitest";
import { createBattleSound } from "@/lib/client/battle-audio";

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

describe("createBattleSound", () => {
  it("initializes compressor and master gain on unlock", () => {
    const { ctx, log, master } = fakeContext();
    const sound = createBattleSound(() => as(ctx));
    sound.unlock();

    expect(log).toContain("compressor");
    expect(master.gain.setValueAtTime).toHaveBeenCalledWith(0.35, 0);
    expect(master.connect).toHaveBeenCalledWith(expect.objectContaining({ kind: "compressor" }));
  });

  it("schedules sound for attack impact hit and blocked variants", () => {
    const { ctx, log } = fakeContext();
    const sound = createBattleSound(() => as(ctx));
    sound.unlock();

    // Hit impact
    sound.playAttackImpact("hit");
    expect(log).toContain("osc");
    expect(log).toContain("noise");

    // Blocked deflection
    const prevCount = log.length;
    sound.playAttackImpact("blocked");
    expect(log.length).toBeGreaterThan(prevCount);
  });

  it("schedules block sound and victory chime", () => {
    const { ctx, log } = fakeContext();
    const sound = createBattleSound(() => as(ctx));
    sound.unlock();

    sound.playBlock();
    expect(log).toContain("osc");

    sound.playVictory();
    // Victory chord schedules multiple tones
    expect(log.filter((l) => l === "osc").length).toBeGreaterThanOrEqual(4);
  });

  it("muting silences immediately: master set to 0 and sources stopped", () => {
    const { ctx, sources, master } = fakeContext();
    const sound = createBattleSound(() => as(ctx));
    sound.unlock();

    sound.playAttackImpact("hit");
    expect(sources.length).toBeGreaterThan(0);

    sound.setMuted(true);
    expect(master.gain.setValueAtTime).toHaveBeenLastCalledWith(0, 0);
    for (const s of sources) {
      expect(s.stop).toHaveBeenCalled();
    }

    const before = sources.length;
    sound.playVictory();
    expect(sources.length).toBe(before); // No new sounds while muted
  });

  it("stopAll stops active sources without throwing", () => {
    const { ctx, sources } = fakeContext();
    const sound = createBattleSound(() => as(ctx));
    sound.unlock();

    sound.playVictory();
    sound.stopAll();

    for (const s of sources) {
      expect(s.stop).toHaveBeenCalled();
    }
    expect(() => sound.stopAll()).not.toThrow();
  });

  it("never throws when audio is unavailable or blocked", async () => {
    const missing = createBattleSound(() => null as unknown as AudioContext);
    expect(() => {
      missing.unlock();
      missing.playAttackImpact("hit");
      missing.playBlock();
      missing.playVictory();
      missing.setMuted(true);
      missing.stopAll();
    }).not.toThrow();

    const throwing = createBattleSound(() => {
      throw new Error("Web Audio not supported");
    });
    expect(() => {
      throwing.unlock();
      throwing.playAttackImpact("hit");
    }).not.toThrow();

    const { ctx } = fakeContext({ resumeRejects: true });
    const blocked = createBattleSound(() => as(ctx));
    expect(() => blocked.unlock()).not.toThrow();
    await Promise.resolve();
  });
});
