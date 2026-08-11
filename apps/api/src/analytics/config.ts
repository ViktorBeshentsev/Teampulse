const DEFAULT_WEB_APP_URL = "http://localhost:5173";

export interface PdfExportConfig {
  webAppUrl: string;
}

// The origin apps/web is served from — Puppeteer navigates here to capture
// the Analytics print view. Defaults to the Vite dev server; must be set to
// the real deployed web origin outside of local dev.
export function loadPdfExportConfig(env: NodeJS.ProcessEnv = process.env): PdfExportConfig {
  return { webAppUrl: env.WEB_APP_URL ?? DEFAULT_WEB_APP_URL };
}
