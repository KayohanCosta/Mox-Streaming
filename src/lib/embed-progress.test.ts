import { describe, expect, it } from "vitest";
import { parseEmbedTime, formatEmbedTime } from "./embed-progress";
describe("manual embed playback checkpoints", () => {
  it("parses minutes and hours without estimating watch time", () => {
    expect(parseEmbedTime("24:30")).toBe(1470);
    expect(parseEmbedTime("1:42:00")).toBe(6120);
    expect(formatEmbedTime(6120)).toBe("1:42:00");
    expect(formatEmbedTime(1470)).toBe("24:30");
  });
  it("rejects ambiguous, negative or out-of-range values", () => {
    for (const value of ["", "12", "1:65", "-1:30", "1:00:90", "25:00:00", "abc"]) expect(parseEmbedTime(value)).toBeNull();
  });
});
