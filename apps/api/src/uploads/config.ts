const DEFAULT_UPLOAD_DIR = "uploads";
export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

export interface UploadConfig {
  dir: string;
}

export function loadUploadConfig(env: NodeJS.ProcessEnv = process.env): UploadConfig {
  return { dir: env.UPLOAD_DIR ?? DEFAULT_UPLOAD_DIR };
}
