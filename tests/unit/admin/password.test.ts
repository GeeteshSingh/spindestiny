// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, hashPassword, verifyPassword } from "@/lib/admin/password";

describe("admin password hashing (scrypt)", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword("a long admin password");
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(hash).not.toContain("a long admin password");
    expect(await verifyPassword("a long admin password", hash)).toBe(true);
    expect(await verifyPassword("a long admin passworD", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    const [a, b] = await Promise.all([
      hashPassword("same password here"),
      hashPassword("same password here"),
    ]);
    expect(a).not.toBe(b);
  });

  it("refuses short passwords", async () => {
    await expect(hashPassword("x".repeat(MIN_PASSWORD_LENGTH - 1))).rejects.toThrow(/at least/);
  });

  it.each([
    "",
    "plain",
    "bcrypt$x",
    "scrypt$0$8$1$c2FsdA==$aGFzaA==",
    "scrypt$32768$8$1$$",
    "scrypt$a$b$c$d$e",
  ])("never verifies against a malformed hash (%j)", async (stored) => {
    expect(await verifyPassword("anything at all", stored)).toBe(false);
  });
});
