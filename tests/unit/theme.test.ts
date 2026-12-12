import { describe, expect, it } from "vitest";
import { resolveTheme } from "../../src/lib/theme";

describe("resolveTheme", () => {
  it("follows the system preference when nothing is stored (AC5)", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
  });

  it("honours a stored theme over the system preference (AC5)", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("falls back to the system preference for an unknown stored value (AC5)", () => {
    expect(resolveTheme("bogus", true)).toBe("dark");
    expect(resolveTheme("bogus", false)).toBe("light");
  });
});
