import type { Alignment, AntiheroPath } from "@prisma/client";
import type { AlignmentId } from "@/lib/generation/rules-schema";

/** Database ↔ API mapping for alignments and the Antihero path (ADR-026). */

export type AntiheroPathId = "save" | "destroy";
export const ANTIHERO_PATHS: readonly AntiheroPathId[] = ["save", "destroy"];

export const fromDbAlignment = (alignment: Alignment): AlignmentId =>
  alignment.toLowerCase() as AlignmentId;
export const toDbAlignment = (alignment: AlignmentId): Alignment =>
  alignment.toUpperCase() as Alignment;

export const fromDbPath = (path: AntiheroPath | null): AntiheroPathId | null =>
  path === null ? null : (path.toLowerCase() as AntiheroPathId);
export const toDbPath = (path: AntiheroPathId): AntiheroPath => path.toUpperCase() as AntiheroPath;
