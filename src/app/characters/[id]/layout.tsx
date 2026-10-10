import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getPublicCharacter } from "@/lib/server/public-data";

/**
 * Decides visibility before anything streams, so unknown, malformed, unfinished and
 * hidden ids get a real HTTP 404. (A notFound() in the page itself runs inside this
 * segment's loading boundary and would be sent with status 200.)
 */
export default async function CharacterLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!(await getPublicCharacter(id))) notFound();
  return children;
}
