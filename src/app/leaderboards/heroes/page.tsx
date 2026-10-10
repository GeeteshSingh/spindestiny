import type { Metadata } from "next";
import { LeaderboardView, type LeaderboardSearchParams } from "../leaderboard-view";

export const metadata: Metadata = {
  title: "Hero leaderboard",
  description: "The highest-scoring SpinDestiny heroes.",
};

export default function HeroLeaderboardPage({
  searchParams,
}: {
  searchParams: LeaderboardSearchParams;
}) {
  return <LeaderboardView board="heroes" searchParams={searchParams} />;
}
