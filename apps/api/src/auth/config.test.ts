import { describe, expect, it } from "vitest";
import { loadAuthConfig } from "./config.js";

describe("loadAuthConfig", () => {
  it("reads the secret and defaults the expiry", () => {
    const config = loadAuthConfig({ JWT_SECRET: "secret" } as NodeJS.ProcessEnv);
    expect(config).toEqual({ jwtSecret: "secret", jwtExpiresIn: "7d" });
  });

  it("honors an explicit JWT_EXPIRES_IN", () => {
    const config = loadAuthConfig({ JWT_SECRET: "secret", JWT_EXPIRES_IN: "1h" } as NodeJS.ProcessEnv);
    expect(config.jwtExpiresIn).toBe("1h");
  });

  it("throws when the secret is missing", () => {
    expect(() => loadAuthConfig({} as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET/);
  });
});
