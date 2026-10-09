import type { Metadata } from "next";
import { LeaderboardView } from "../leaderboard-view";

export const metadata: Metadata = {
  title: "Hero leaderboard",
  description: "The highest-scoring SpinDestiny heroes.",
};

export default function HeroLeaderboardPage() {
  return <LeaderboardView board="heroes" />;
}
