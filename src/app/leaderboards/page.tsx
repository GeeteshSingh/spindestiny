import type { Metadata } from "next";
import { LeaderboardView, type LeaderboardSearchParams } from "./leaderboard-view";

export const metadata: Metadata = {
  title: "Leaderboards",
  description: "Top SpinDestiny characters, heroes and villains together, ranked by final score.",
};

export default function LeaderboardsPage({
  searchParams,
}: {
  searchParams: LeaderboardSearchParams;
}) {
  return <LeaderboardView board="all" searchParams={searchParams} />;
}
