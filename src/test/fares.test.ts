import { describe, expect, it } from "vitest";
import { quoteFare } from "@/services/api";

describe("fare breakdown", () => {
  it("parts add up to the total", () => {
    const f = quoteFare("comfort");
    expect(+(f.base + f.driverShare + f.fuel + f.platformFee).toFixed(2)).toBeCloseTo(f.total, 1);
  });
});
