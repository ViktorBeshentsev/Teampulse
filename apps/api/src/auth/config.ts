const DEFAULT_JWT_EXPIRES_IN = "7d";

export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): {
  jwtSecret: string;
  jwtExpiresIn: string;
} {
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error("JWT_SECRET is not set");
  }
  return { jwtSecret, jwtExpiresIn: env.JWT_EXPIRES_IN ?? DEFAULT_JWT_EXPIRES_IN };
}
