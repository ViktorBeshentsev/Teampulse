import type { FastifyInstance, FastifyReply } from "fastify";
import { ZodError } from "zod";
import { analyticsExportFormatSchema } from "@teampulse/shared";
import { requireAuth } from "../auth/require-auth.js";
import { canAccessWorkspace } from "../auth/workspace-access.js";
import { buildAnalyticsWorkbook } from "../analytics/build-workbook.js";
import type { PdfExportConfig } from "../analytics/config.js";
import { renderAnalyticsPdf } from "../analytics/render-pdf.js";
import type { AnalyticsRepository } from "../repositories/analytics-repository.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { WorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export interface AnalyticsRouteDependencies {
  analyticsRepository: AnalyticsRepository;
  workspaceRepository: WorkspaceRepository;
  userRepository: UserRepository;
  memberRepository: WorkspaceMemberRepository;
  pdfExportConfig: PdfExportConfig;
  // Injectable so route tests never spin up a real headless browser —
  // defaults to the real Puppeteer-backed renderer.
  renderPdf?: typeof renderAnalyticsPdf;
}

export async function analyticsRoutes(app: FastifyInstance, deps: AnalyticsRouteDependencies) {
  const { analyticsRepository, workspaceRepository, userRepository, memberRepository, pdfExportConfig } = deps;
  const renderPdf = deps.renderPdf ?? renderAnalyticsPdf;

  app.get("/workspaces/:workspaceId/analytics", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    return await analyticsRepository.get(workspaceId);
  });

  app.get("/workspaces/:workspaceId/analytics/export", { preHandler: requireAuth }, async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    if (!(await canAccessWorkspace(userRepository, memberRepository, request.user.id, workspaceId))) {
      return reply.status(404).send({ error: "Workspace not found" });
    }
    const workspace = await workspaceRepository.get(workspaceId);
    if (!workspace) {
      return reply.status(404).send({ error: "Workspace not found" });
    }

    try {
      const format = analyticsExportFormatSchema.parse((request.query as { format?: string }).format);
      const data = await analyticsRepository.get(workspaceId);

      if (format === "xlsx") {
        const buffer = await buildAnalyticsWorkbook(data);
        reply.header(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        reply.header("Content-Disposition", `attachment; filename="${workspace.key}-analytics.xlsx"`);
        return reply.send(buffer);
      }

      // format === "pdf" — requireAuth already verified a valid token exists,
      // but Puppeteer needs the raw cookie value itself, not just the decoded
      // request.user.id, to authenticate as this same user in a fresh browser.
      const authToken = request.cookies.token;
      if (!authToken) {
        return reply.status(401).send({ error: "Unauthorized" });
      }
      const buffer = await renderPdf({ webAppUrl: pdfExportConfig.webAppUrl, workspaceKey: workspace.key, authToken });
      reply.header("Content-Type", "application/pdf");
      reply.header("Content-Disposition", `attachment; filename="${workspace.key}-analytics.pdf"`);
      return reply.send(buffer);
    } catch (error) {
      return handleZodError(error, reply);
    }
  });
}

function handleZodError(error: unknown, reply: FastifyReply) {
  if (error instanceof ZodError) {
    return reply.status(400).send({ error: error.flatten() });
  }
  throw error;
}
