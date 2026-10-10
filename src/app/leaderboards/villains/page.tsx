import type { Metadata } from "next";
import { LeaderboardView, type LeaderboardSearchParams } from "../leaderboard-view";

export const metadata: Metadata = {
  title: "Villain leaderboard",
  description: "The highest-scoring SpinDestiny villains.",
};

export default function VillainLeaderboardPage({
  searchParams,
}: {
  searchParams: LeaderboardSearchParams;
}) {
  return <LeaderboardView board="villains" searchParams={searchParams} />;
}
