import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing", () => {
  it("produces a hash that differs from the plaintext", async () => {
    const hash = await hashPassword("password123");

    expect(hash).not.toBe("password123");
    expect(hash.length).toBeGreaterThan(0);
  });

  it("verifies a correct password against its hash", async () => {
    const hash = await hashPassword("password123");

    expect(await verifyPassword("password123", hash)).toBe(true);
  });

  it("rejects an incorrect password against a hash", async () => {
    const hash = await hashPassword("password123");

    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});
