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
    expect(b.operatorName).toBeNull();
    expect(b.supportEmail).toBeNull();
    expect(b.donation).toBeNull();
    expect(b.launchBlockers).toHaveLength(7);
    expect(b.launchBlockers.join(" ")).toMatch(/OPERATOR_NAME.*SUPPORT_EMAIL/s);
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
  it.each([
    [{}, "absent"],
    [{ UPI_ID: "operator@okbank" }, "recipient missing"],
    [{ UPI_RECIPIENT_NAME: "Operator" }, "UPI ID missing"],
    [{ UPI_ID: "not a upi id", UPI_RECIPIENT_NAME: "Operator" }, "invalid UPI ID"],
    [{ UPI_ID: "x@y", UPI_RECIPIENT_NAME: "Operator" }, "too short"],
    [{ UPI_ID: "a@b<script>", UPI_RECIPIENT_NAME: "Operator" }, "markup"],
    [{ UPI_ID: "  ", UPI_RECIPIENT_NAME: "  " }, "blank"],
  ])("disables donations safely when %j (%s)", (env, label) => {
    expect(loadBusiness(env).donation, label).toBeNull();
  });

  it("enables donations only with a valid UPI ID and recipient", () => {
    const b = loadBusiness({ UPI_ID: "operator.name@okbank", UPI_RECIPIENT_NAME: "Op Name" });
    expect(b.donation).toEqual({ upiId: "operator.name@okbank", recipient: "Op Name" });
  });

  it("builds a UPI link without an amount, so the donor chooses (and nothing is preset)", () => {
    const link = upiLink({ upiId: "operator@okbank", recipient: "Op & Co" });
    const url = new URL(link);
    expect(url.protocol).toBe("upi:");
    expect(url.searchParams.get("pa")).toBe("operator@okbank");
    expect(url.searchParams.get("pn")).toBe("Op & Co");
    expect(url.searchParams.get("cu")).toBe("INR");
    expect(url.searchParams.has("am")).toBe(false);
  });
});
