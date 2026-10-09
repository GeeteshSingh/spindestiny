import type { Metadata } from "next";
import { LeaderboardView } from "./leaderboard-view";

export const metadata: Metadata = {
  title: "Leaderboards",
  description: "Top SpinDestiny characters, heroes and villains together, ranked by final score.",
};

export default function LeaderboardsPage() {
  return <LeaderboardView board="all" />;
}
