import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
  });

  it("uppercases lowercase input", () => {
    expect(initials("ada lovelace")).toBe("AL");
  });

  it("handles a single-word name", () => {
    expect(initials("Ada")).toBe("A");
  });

  it("ignores extra whitespace between words", () => {
    expect(initials("Ada   Lovelace")).toBe("AL");
  });

  it("caps at two letters for a longer name", () => {
    expect(initials("Ada Marie Lovelace")).toBe("AM");
  });
});
