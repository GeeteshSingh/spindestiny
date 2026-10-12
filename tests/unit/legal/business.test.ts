// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadBusiness, upiLink } from "@/lib/server/business";

const full = {
  OPERATOR_NAME: "Example Operator",
  OPERATOR_ADDRESS: "1 Example Street, Example City",
  SUPPORT_EMAIL: "support@example.test",
  GRIEVANCE_OFFICER_NAME: "A. Officer",
  GRIEVANCE_EMAIL: "grievance@example.test",
  GOVERNING_LAW: "Example jurisdiction",
  POLICY_EFFECTIVE_DATE: "2026-11-01",
};

describe("operator details (Phase 7)", () => {
  it("reports every missing detail as a launch blocker and invents nothing", () => {
    const b = loadBusiness({});
    // The operator's name is owner-confirmed site config (overridable), never a blocker.
    expect(b.operatorName).toBe("Geetesh Singh");
    expect(b.supportEmail).toBeNull();
    // Donations default to the operator's UPI ID from site config (not an operator detail).
    expect(b.donation).toEqual({ upiId: "geetesh@axis", recipient: null });
    expect(b.launchBlockers).toHaveLength(6);
    expect(b.launchBlockers.join(" ")).toMatch(/OPERATOR_ADDRESS.*SUPPORT_EMAIL/s);
    expect(b.launchBlockers.join(" ")).not.toContain("OPERATOR_NAME");
  });

  it("uses configured values and has no blockers when complete", () => {
    const b = loadBusiness(full);
    expect(b.operatorName).toBe("Example Operator");
    expect(b.launchBlockers).toEqual([]);
  });

  it("treats invalid values as missing and lists them", () => {
    const b = loadBusiness({
      ...full,
      SUPPORT_EMAIL: "not-an-email",
      POLICY_EFFECTIVE_DATE: "soon",
    });
    expect(b.supportEmail).toBeNull();
    expect(b.invalid).toEqual(["SUPPORT_EMAIL", "POLICY_EFFECTIVE_DATE"]);
    expect(b.launchBlockers).toContain("Invalid value for SUPPORT_EMAIL");
  });
});

describe("UPI donation configuration", () => {
  it("defaults to the operator's UPI ID, with no payee name", () => {
    expect(loadBusiness({}).donation).toEqual({ upiId: "geetesh@axis", recipient: null });
  });

  it("can be switched off", () => {
    expect(loadBusiness({ DONATIONS_ENABLED: "false" }).donation).toBeNull();
  });

  it("uses a valid UPI_ID override, with an optional recipient", () => {
    expect(loadBusiness({ UPI_ID: "operator.name@okbank" }).donation).toEqual({
      upiId: "operator.name@okbank",
      recipient: null,
    });
    expect(
      loadBusiness({ UPI_ID: "operator.name@okbank", UPI_RECIPIENT_NAME: "Op Name" }).donation
    ).toEqual({ upiId: "operator.name@okbank", recipient: "Op Name" });
  });

  it.each([
    [{ UPI_ID: "not a upi id" }, "invalid UPI ID"],
    [{ UPI_ID: "x@y" }, "too short"],
    [{ UPI_ID: "a@b<script>" }, "markup"],
  ])("disables donations (no silent fallback) when %j (%s)", (env, label) => {
    const b = loadBusiness(env);
    expect(b.donation, label).toBeNull();
    expect(b.invalid).toContain("UPI_ID");
  });

  it("builds exactly upi://pay?pa=<id>&cu=INR when no payee name is configured", () => {
    expect(upiLink({ upiId: "geetesh@axis", recipient: null })).toBe(
      "upi://pay?pa=geetesh@axis&cu=INR"
    );
  });

  it("builds a UPI link without an amount, so the donor chooses (and nothing is preset)", () => {
    const link = upiLink({ upiId: "operator@okbank", recipient: "Op & Co" });
    const url = new URL(link);
    expect(url.protocol).toBe("upi:");
    expect(url.searchParams.get("pa")).toBe("operator@okbank");
    expect(url.searchParams.get("pn")).toBe("Op & Co");
    expect(url.searchParams.get("cu")).toBe("INR");
    expect(url.searchParams.has("am")).toBe(false);
    expect(url.searchParams.has("tn")).toBe(false);
  });
});
