import type { ReactNode } from "react";

/**
 * A horizontally scrollable region for wide content (tables) so narrow screens and
 * enlarged text scroll the table, not the page. Labelled and keyboard-focusable, as
 * WCAG requires for scrollable regions.
 */
export function ScrollRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="my-4 overflow-x-auto rounded-control focus-visible:outline-2 focus-visible:outline-hero"
    >
      {children}
    </div>
  );
}
