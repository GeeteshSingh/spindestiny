import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { ADMIN_COOKIE, currentAdmin, type AdminIdentity } from "./service";

/**
 * Server-side guard for admin pages. Validates the session in the database on every
 * request (the middleware only checks that a cookie exists). Redirects to sign-in.
 */
export const requireAdmin = cache(async (): Promise<AdminIdentity> => {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  const admin = await currentAdmin({ db: getDb(), now: () => new Date() }, token);
  if (!admin) redirect("/admin/login");
  return admin;
});

/** The signed-in admin or null, without redirecting (the sign-in page). */
export const optionalAdmin = cache(async (): Promise<AdminIdentity | null> => {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  return currentAdmin({ db: getDb(), now: () => new Date() }, token);
});
