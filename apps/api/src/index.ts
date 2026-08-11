import { mkdir } from "node:fs/promises";
import path from "node:path";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import staticPlugin from "@fastify/static";
import Fastify from "fastify";
import { loadAuthConfig } from "./auth/config.js";
import { loadPdfExportConfig } from "./analytics/config.js";
import { createPool } from "./db/pool.js";
import { runMigrations } from "./db/schema.js";
import { loadGithubConfig, RestGithubClient } from "./github/client.js";
import { PostgresAnalyticsRepository } from "./repositories/postgres-analytics-repository.js";
import { PostgresBoardColumnRepository } from "./repositories/postgres-board-column-repository.js";
import { PostgresBoardRepository } from "./repositories/postgres-board-repository.js";
import { PostgresNoteRepository } from "./repositories/postgres-note-repository.js";
import { PostgresNotificationRepository } from "./repositories/postgres-notification-repository.js";
import { PostgresSprintRepository } from "./repositories/postgres-sprint-repository.js";
import { PostgresTaskRepository } from "./repositories/postgres-task-repository.js";
import { PostgresUserRepository } from "./repositories/postgres-user-repository.js";
import { PostgresWorkspaceInvitationRepository } from "./repositories/postgres-workspace-invitation-repository.js";
import { PostgresWorkspaceMemberRepository } from "./repositories/postgres-workspace-member-repository.js";
import { PostgresWorkspaceRepository } from "./repositories/postgres-workspace-repository.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { authRoutes } from "./routes/auth.js";
import { boardColumnRoutes } from "./routes/board-columns.js";
import { boardRoutes } from "./routes/boards.js";
import { epicRoutes } from "./routes/epics.js";
import { githubRoutes } from "./routes/github.js";
import { invitationRoutes } from "./routes/invitations.js";
import { noteRoutes } from "./routes/notes.js";
import { notificationRoutes } from "./routes/notifications.js";
import { sprintRoutes } from "./routes/sprints.js";
import { taskRoutes } from "./routes/tasks.js";
import { uploadRoutes } from "./routes/uploads.js";
import { userRoutes } from "./routes/users.js";
import { workspaceMemberRoutes } from "./routes/workspace-members.js";
import { workspaceRoutes } from "./routes/workspaces.js";
import { loadUploadConfig, MAX_UPLOAD_SIZE_BYTES } from "./uploads/config.js";

const app = Fastify();
const authConfig = loadAuthConfig();
const uploadConfig = loadUploadConfig();
const pdfExportConfig = loadPdfExportConfig();
const pool = createPool();
await runMigrations(pool);
const taskRepository = new PostgresTaskRepository(pool);
const analyticsRepository = new PostgresAnalyticsRepository(pool);
const userRepository = new PostgresUserRepository(pool);
const noteRepository = new PostgresNoteRepository(pool);
const workspaceRepository = new PostgresWorkspaceRepository(pool);
const boardRepository = new PostgresBoardRepository(pool);
const boardColumnRepository = new PostgresBoardColumnRepository(pool);
const sprintRepository = new PostgresSprintRepository(pool);
const memberRepository = new PostgresWorkspaceMemberRepository(pool);
const invitationRepository = new PostgresWorkspaceInvitationRepository(pool);
const notificationRepository = new PostgresNotificationRepository(pool);
const github = new RestGithubClient(loadGithubConfig());

await app.register(cookie);
await app.register(jwt, {
  secret: authConfig.jwtSecret,
  sign: { expiresIn: authConfig.jwtExpiresIn },
  cookie: { cookieName: "token", signed: false },
});
await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_SIZE_BYTES } });
await mkdir(uploadConfig.dir, { recursive: true });
await app.register(staticPlugin, {
  root: path.resolve(uploadConfig.dir),
  prefix: "/uploads/",
});

app.get("/health", async () => {
  return { status: "ok" };
});

await taskRoutes(app, {
  taskRepository,
  boardColumnRepository,
  boardRepository,
  workspaceRepository,
  sprintRepository,
  userRepository,
  memberRepository,
  notificationRepository,
});
await userRoutes(app, userRepository);
await githubRoutes(app, taskRepository, github, userRepository, memberRepository);
await noteRoutes(app, noteRepository, taskRepository, userRepository, memberRepository);
await authRoutes(app, userRepository);
await workspaceRoutes(
  app,
  workspaceRepository,
  taskRepository,
  boardRepository,
  boardColumnRepository,
  sprintRepository,
  userRepository,
  memberRepository,
);
await boardRoutes(app, boardRepository, boardColumnRepository, userRepository, memberRepository);
await boardColumnRoutes(app, boardColumnRepository, taskRepository, userRepository, boardRepository, memberRepository);
await epicRoutes(app, taskRepository, workspaceRepository, userRepository, memberRepository);
await sprintRoutes(app, {
  sprintRepository,
  boardRepository,
  boardColumnRepository,
  userRepository,
  memberRepository,
});
await invitationRoutes(app, invitationRepository, workspaceRepository, userRepository, memberRepository, notificationRepository);
await notificationRoutes(app, notificationRepository, invitationRepository, workspaceRepository, userRepository, taskRepository);
await workspaceMemberRoutes(app, workspaceRepository, userRepository, memberRepository);
await uploadRoutes(app, uploadConfig);
await analyticsRoutes(app, {
  analyticsRepository,
  workspaceRepository,
  userRepository,
  memberRepository,
  pdfExportConfig,
});

app.listen({ port: 3001, host: "0.0.0.0" }, (err, address) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  console.log(`API listening at ${address}`);
});
