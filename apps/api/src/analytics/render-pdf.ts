import puppeteer from "puppeteer";

export interface RenderAnalyticsPdfInput {
  webAppUrl: string;
  workspaceKey: string;
  // The caller's raw "token" auth cookie value (apps/api/src/routes/auth.ts)
  // — forwarded as-is so the headless page is authenticated as the same
  // user who requested the export, no separate token-minting needed.
  authToken: string;
}

const PRINT_READY_SELECTOR = '[data-analytics-print-ready="true"]';
const PRINT_READY_TIMEOUT_MS = 15_000;

// Drives a headless Chrome to the real Analytics print view
// (apps/web's /workspace/:workspaceKey/analytics/print) and captures it as a
// PDF, guaranteeing visual parity with the live Analytics page — the PDF is
// literally a render of the same React/Recharts components, not a hand-built
// approximation.
export async function renderAnalyticsPdf({ webAppUrl, workspaceKey, authToken }: RenderAnalyticsPdfInput): Promise<Buffer> {
  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1000, height: 1400 });

    const target = new URL(webAppUrl);
    await page.setCookie({
      name: "token",
      value: authToken,
      domain: target.hostname,
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
      secure: target.protocol === "https:",
    });

    const printUrl = new URL(`/workspace/${encodeURIComponent(workspaceKey)}/analytics/print`, webAppUrl).toString();
    await page.goto(printUrl, { waitUntil: "networkidle0" });
    await page.waitForSelector(PRINT_READY_SELECTOR, { timeout: PRINT_READY_TIMEOUT_MS });

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "16mm", bottom: "16mm", left: "12mm", right: "12mm" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}
