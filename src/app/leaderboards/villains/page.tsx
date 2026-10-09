import type { Metadata } from "next";
import { LeaderboardView } from "../leaderboard-view";

export const metadata: Metadata = {
  title: "Villain leaderboard",
  description: "The highest-scoring SpinDestiny villains.",
};

export default function VillainLeaderboardPage() {
  return <LeaderboardView board="villains" />;
}
