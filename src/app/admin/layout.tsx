import type { Metadata } from "next";
import type { ReactNode } from "react";

// Admin pages are never indexed and never cached.
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin | SpinDestiny" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return children;
}
