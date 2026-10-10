import { loadFont as loadAtkinson } from "@remotion/google-fonts/AtkinsonHyperlegible";
import { loadFont as loadGrenze } from "@remotion/google-fonts/Grenze";
import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ReelFrame } from "@/components/reel-video/reel-frame";
import { REEL_TEMPLATE } from "@/config/reel-template";
import { reelTimeline, type ReelScript } from "@/lib/reels/script";
import { sfxCues } from "@/lib/reels/sfx";

// The site's fonts (SIL OFL 1.1, docs/ASSET_LICENSES.md), loaded from Google Fonts at render time.
const display = loadGrenze("normal", { weights: ["500", "700"], subsets: ["latin"] });
const body = loadAtkinson("normal", { weights: ["400", "700"], subsets: ["latin"] });

export type ReelProps = { script: ReelScript | null };

export function ReelComposition({ script }: ReelProps) {
  const frame = useCurrentFrame();
  if (!script) throw new Error("A render script (input props) is required");
  const { audio } = REEL_TEMPLATE;
  return (
    <AbsoluteFill>
      <ReelFrame
        script={script}
        frame={frame}
        fonts={{
          display: `${display.fontFamily}, Georgia, serif`,
          body: `${body.fontFamily}, system-ui, sans-serif`,
        }}
      />
      {audio.enabled &&
        sfxCues(reelTimeline(script)).map((cue, i) => (
          <Sequence key={i} from={cue.frame} durationInFrames={cue.frames} layout="none">
            <Html5Audio src={staticFile(audio[cue.sound])} volume={audio.volume * cue.gain} />
          </Sequence>
        ))}
    </AbsoluteFill>
  );
}
