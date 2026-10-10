import type { PublicationStatus } from "@prisma/client";

/**
 * Publication state machine (Phase 13, ADR-032). Rendering states live on the render
 * (QUEUED → RENDERING → SUCCEEDED); a publication starts once a video exists:
 *
 *   PENDING_REVIEW → APPROVED → UPLOAD_PENDING → PROCESSING → PUBLISHED
 *
 * with REJECTED, CANCELLED and FAILED as end states, and retries back to APPROVED
 * (admin) or UPLOAD_PENDING (new container). PUBLISHED is final.
 */

export const TRANSITIONS: Record<PublicationStatus, readonly PublicationStatus[]> = {
  PENDING_REVIEW: ["APPROVED", "REJECTED", "CANCELLED"],
  // Back to review when automatic publishing is switched off (auto-approved only).
  APPROVED: ["UPLOAD_PENDING", "CANCELLED", "PENDING_REVIEW"],
  UPLOAD_PENDING: ["PROCESSING", "UPLOAD_PENDING", "FAILED", "CANCELLED"],
  PROCESSING: ["PROCESSING", "PUBLISHED", "UPLOAD_PENDING", "FAILED", "CANCELLED"],
  PUBLISHED: [],
  REJECTED: [],
  FAILED: ["APPROVED"],
  CANCELLED: [],
};

export function canTransition(from: PublicationStatus, to: PublicationStatus) {
  return TRANSITIONS[from].includes(to);
}

export const ACTIVE_STATUSES: PublicationStatus[] = ["APPROVED", "UPLOAD_PENDING", "PROCESSING"];
/** States in which a publication may still call Instagram. */
export const IN_FLIGHT: PublicationStatus[] = ["UPLOAD_PENDING", "PROCESSING"];
