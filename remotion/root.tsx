import { Composition } from "remotion";
import { REEL_TEMPLATE } from "@/config/reel-template";
import { reelTimeline, type ReelScript } from "@/lib/reels/script";
import { ReelComposition, type ReelProps } from "./composition";

export const COMPOSITION_ID = "SpinDestinyReel";

/**
 * There is deliberately no sample character: a render must be given the script frozen
 * from a real event log (input props), so a video can never show an invented result.
 */
export function RemotionRoot() {
  return (
    <Composition
      id={COMPOSITION_ID}
      component={ReelComposition}
      width={REEL_TEMPLATE.width}
      height={REEL_TEMPLATE.height}
      fps={REEL_TEMPLATE.fps}
      durationInFrames={1}
      defaultProps={{ script: null } as ReelProps}
      calculateMetadata={({ props }) => {
        const script = (props as ReelProps).script as ReelScript | null;
        if (!script) throw new Error("A render script (input props) is required");
        return { durationInFrames: reelTimeline(script).durationInFrames };
      }}
    />
  );
}
