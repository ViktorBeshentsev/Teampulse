import { beforeAll, describe, expect, it, vi } from "vitest";
import type pg from "pg";

const poolMock = {} as pg.Pool;
const createPoolMock = vi.fn(() => poolMock);
const runMigrationsMock = vi.fn().mockResolvedValue(undefined);

vi.mock("./db/pool.js", () => ({ createPool: createPoolMock }));
vi.mock("./db/schema.js", () => ({ runMigrations: runMigrationsMock }));

const authConfig = { jwtSecret: "secret", jwtExpiresIn: "7d" };
const loadAuthConfigMock = vi.fn(() => authConfig);
vi.mock("./auth/config.js", () => ({ loadAuthConfig: loadAuthConfigMock }));

const uploadConfig = { dir: "uploads" };
const loadUploadConfigMock = vi.fn(() => uploadConfig);
vi.mock("./uploads/config.js", () => ({
  loadUploadConfig: loadUploadConfigMock,
  MAX_UPLOAD_SIZE_BYTES: 5 * 1024 * 1024,
}));

const pdfExportConfig = { webAppUrl: "http://localhost:5173" };
const loadPdfExportConfigMock = vi.fn(() => pdfExportConfig);
vi.mock("./analytics/config.js", () => ({ loadPdfExportConfig: loadPdfExportConfigMock }));

const mkdirMock = vi.fn().mockResolvedValue(undefined);
vi.mock("node:fs/promises", () => ({ mkdir: mkdirMock }));

const githubConfig = { token: "tok", repo: "o/r" };
const loadGithubConfigMock = vi.fn(() => githubConfig);

class FakeRestGithubClient {
  constructor(public config: unknown) {}
}

vi.mock("./github/client.js", () => ({
  loadGithubConfig: loadGithubConfigMock,
  RestGithubClient: FakeRestGithubClient,
}));

function makeRepoFake() {
  const instances: { pool: unknown }[] = [];
  class FakeRepository {
    pool: unknown;
    constructor(pool: unknown) {
      this.pool = pool;
      instances.push(this);
    }
  }
  return { instances, FakeRepository };
}

const taskRepo = makeRepoFake();
vi.mock("./repositories/postgres-task-repository.js", () => ({
  PostgresTaskRepository: taskRepo.FakeRepository,
}));

const userRepo = makeRepoFake();
vi.mock("./repositories/postgres-user-repository.js", () => ({
  PostgresUserRepository: userRepo.FakeRepository,
}));

const noteRepo = makeRepoFake();
vi.mock("./repositories/postgres-note-repository.js", () => ({
  PostgresNoteRepository: noteRepo.FakeRepository,
}));

const workspaceRepo = makeRepoFake();
vi.mock("./repositories/postgres-workspace-repository.js", () => ({
  PostgresWorkspaceRepository: workspaceRepo.FakeRepository,
}));

const boardRepo = makeRepoFake();
vi.mock("./repositories/postgres-board-repository.js", () => ({
  PostgresBoardRepository: boardRepo.FakeRepository,
}));

const boardColumnRepo = makeRepoFake();
vi.mock("./repositories/postgres-board-column-repository.js", () => ({
  PostgresBoardColumnRepository: boardColumnRepo.FakeRepository,
}));

const sprintRepo = makeRepoFake();
vi.mock("./repositories/postgres-sprint-repository.js", () => ({
  PostgresSprintRepository: sprintRepo.FakeRepository,
}));

const memberRepo = makeRepoFake();
vi.mock("./repositories/postgres-workspace-member-repository.js", () => ({
  PostgresWorkspaceMemberRepository: memberRepo.FakeRepository,
}));

const invitationRepo = makeRepoFake();
vi.mock("./repositories/postgres-workspace-invitation-repository.js", () => ({
  PostgresWorkspaceInvitationRepository: invitationRepo.FakeRepository,
}));

const notificationRepo = makeRepoFake();
vi.mock("./repositories/postgres-notification-repository.js", () => ({
  PostgresNotificationRepository: notificationRepo.FakeRepository,
}));

const analyticsRepo = makeRepoFake();
vi.mock("./repositories/postgres-analytics-repository.js", () => ({
  PostgresAnalyticsRepository: analyticsRepo.FakeRepository,
}));

const taskRoutesMock = vi.fn().mockResolvedValue(undefined);
const userRoutesMock = vi.fn().mockResolvedValue(undefined);
const githubRoutesMock = vi.fn().mockResolvedValue(undefined);
const noteRoutesMock = vi.fn().mockResolvedValue(undefined);
const authRoutesMock = vi.fn().mockResolvedValue(undefined);
const workspaceRoutesMock = vi.fn().mockResolvedValue(undefined);
const boardRoutesMock = vi.fn().mockResolvedValue(undefined);
const boardColumnRoutesMock = vi.fn().mockResolvedValue(undefined);
const epicRoutesMock = vi.fn().mockResolvedValue(undefined);
const sprintRoutesMock = vi.fn().mockResolvedValue(undefined);
const invitationRoutesMock = vi.fn().mockResolvedValue(undefined);
const notificationRoutesMock = vi.fn().mockResolvedValue(undefined);
const workspaceMemberRoutesMock = vi.fn().mockResolvedValue(undefined);
const uploadRoutesMock = vi.fn().mockResolvedValue(undefined);
const analyticsRoutesMock = vi.fn().mockResolvedValue(undefined);

vi.mock("./routes/tasks.js", () => ({ taskRoutes: taskRoutesMock }));
vi.mock("./routes/users.js", () => ({ userRoutes: userRoutesMock }));
vi.mock("./routes/github.js", () => ({ githubRoutes: githubRoutesMock }));
vi.mock("./routes/notes.js", () => ({ noteRoutes: noteRoutesMock }));
vi.mock("./routes/auth.js", () => ({ authRoutes: authRoutesMock }));
vi.mock("./routes/workspaces.js", () => ({ workspaceRoutes: workspaceRoutesMock }));
vi.mock("./routes/boards.js", () => ({ boardRoutes: boardRoutesMock }));
vi.mock("./routes/board-columns.js", () => ({ boardColumnRoutes: boardColumnRoutesMock }));
vi.mock("./routes/epics.js", () => ({ epicRoutes: epicRoutesMock }));
vi.mock("./routes/sprints.js", () => ({ sprintRoutes: sprintRoutesMock }));
vi.mock("./routes/invitations.js", () => ({ invitationRoutes: invitationRoutesMock }));
vi.mock("./routes/notifications.js", () => ({ notificationRoutes: notificationRoutesMock }));
vi.mock("./routes/workspace-members.js", () => ({ workspaceMemberRoutes: workspaceMemberRoutesMock }));
vi.mock("./routes/uploads.js", () => ({ uploadRoutes: uploadRoutesMock }));
vi.mock("./routes/analytics.js", () => ({ analyticsRoutes: analyticsRoutesMock }));

const fakeCookiePlugin = { name: "fake-cookie-plugin" };
vi.mock("@fastify/cookie", () => ({ default: fakeCookiePlugin }));

const fakeJwtPlugin = { name: "fake-jwt-plugin" };
vi.mock("@fastify/jwt", () => ({ default: fakeJwtPlugin }));

const fakeMultipartPlugin = { name: "fake-multipart-plugin" };
vi.mock("@fastify/multipart", () => ({ default: fakeMultipartPlugin }));

const fakeStaticPlugin = { name: "fake-static-plugin" };
vi.mock("@fastify/static", () => ({ default: fakeStaticPlugin }));

const getMock = vi.fn();
const postMock = vi.fn();
const patchMock = vi.fn();
const deleteMock = vi.fn();
const listenMock = vi.fn();
const logErrorMock = vi.fn();
const registerMock = vi.fn().mockResolvedValue(undefined);

class FakeFastifyApp {
  get = getMock;
  post = postMock;
  patch = patchMock;
  delete = deleteMock;
  listen = listenMock;
  register = registerMock;
  log = { error: logErrorMock };
}

const fastifyAppInstances: FakeFastifyApp[] = [];
const fastifyMock = vi.fn(() => {
  const app = new FakeFastifyApp();
  fastifyAppInstances.push(app);
  return app;
});

vi.mock("fastify", () => ({ default: fastifyMock }));

// Requires a reachable Postgres matching DATABASE_URL like the repository
// integration tests, even though every DB call here is mocked, because
// ../db/pool.js's default connection string is only ever read by createPool,
// which this test replaces before it can be invoked for real.
describe("index (server wiring)", () => {
  beforeAll(async () => {
    await import("./index.js");
  });

  it("loads the auth config before building anything else", () => {
    expect(loadAuthConfigMock).toHaveBeenCalledTimes(1);
  });

  it("creates a pool and migrates it before building anything else", () => {
    expect(createPoolMock).toHaveBeenCalledTimes(1);
    expect(runMigrationsMock).toHaveBeenCalledWith(poolMock);
  });

  it("constructs each repository with the shared pool", () => {
    for (const repo of [
      taskRepo,
      userRepo,
      noteRepo,
      workspaceRepo,
      boardRepo,
      boardColumnRepo,
      sprintRepo,
      memberRepo,
      invitationRepo,
      notificationRepo,
      analyticsRepo,
    ]) {
      expect(repo.instances).toHaveLength(1);
      expect(repo.instances[0].pool).toBe(poolMock);
    }
  });

  it("builds a GitHub client from loadGithubConfig", () => {
    expect(loadGithubConfigMock).toHaveBeenCalledTimes(1);
    expect(githubRoutesMock).toHaveBeenCalledTimes(1);
    const github = githubRoutesMock.mock.calls[0][2] as FakeRestGithubClient;
    expect(github).toBeInstanceOf(FakeRestGithubClient);
    expect(github.config).toBe(githubConfig);
  });

  it("registers the cookie and jwt plugins with the loaded auth config", () => {
    expect(registerMock).toHaveBeenCalledWith(fakeCookiePlugin);
    expect(registerMock).toHaveBeenCalledWith(fakeJwtPlugin, {
      secret: authConfig.jwtSecret,
      sign: { expiresIn: authConfig.jwtExpiresIn },
      cookie: { cookieName: "token", signed: false },
    });
  });

  it("loads the upload config and ensures the upload dir exists before registering static serving", () => {
    expect(loadUploadConfigMock).toHaveBeenCalledTimes(1);
    expect(mkdirMock).toHaveBeenCalledWith(uploadConfig.dir, { recursive: true });
  });

  it("registers the multipart and static plugins with the loaded upload config", () => {
    expect(registerMock).toHaveBeenCalledWith(fakeMultipartPlugin, {
      limits: { fileSize: 5 * 1024 * 1024 },
    });
    expect(registerMock).toHaveBeenCalledWith(
      fakeStaticPlugin,
      expect.objectContaining({ prefix: "/uploads/" }),
    );
  });

  it("registers a health check route that returns ok", async () => {
    const healthCall = getMock.mock.calls.find((call) => call[0] === "/health");
    expect(healthCall).toBeDefined();
    const handler = healthCall![1] as () => Promise<{ status: string }>;
    expect(await handler()).toEqual({ status: "ok" });
  });

  it("registers task/user/github/note/auth routes with the app and matching repository", () => {
    const app = fastifyAppInstances[0];
    expect(taskRoutesMock).toHaveBeenCalledWith(app, {
      taskRepository: taskRepo.instances[0],
      boardColumnRepository: boardColumnRepo.instances[0],
      boardRepository: boardRepo.instances[0],
      workspaceRepository: workspaceRepo.instances[0],
      sprintRepository: sprintRepo.instances[0],
      userRepository: userRepo.instances[0],
      memberRepository: memberRepo.instances[0],
      notificationRepository: notificationRepo.instances[0],
    });
    expect(userRoutesMock).toHaveBeenCalledWith(app, userRepo.instances[0]);
    expect(githubRoutesMock).toHaveBeenCalledWith(
      app,
      taskRepo.instances[0],
      expect.any(FakeRestGithubClient),
      userRepo.instances[0],
      memberRepo.instances[0],
    );
    expect(noteRoutesMock).toHaveBeenCalledWith(
      app,
      noteRepo.instances[0],
      taskRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
    );
    expect(authRoutesMock).toHaveBeenCalledWith(app, userRepo.instances[0]);
  });

  it("registers workspace/board/board-column routes with the app and matching repositories", () => {
    const app = fastifyAppInstances[0];
    expect(workspaceRoutesMock).toHaveBeenCalledWith(
      app,
      workspaceRepo.instances[0],
      taskRepo.instances[0],
      boardRepo.instances[0],
      boardColumnRepo.instances[0],
      sprintRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
    );
    expect(boardRoutesMock).toHaveBeenCalledWith(
      app,
      boardRepo.instances[0],
      boardColumnRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
    );
    expect(boardColumnRoutesMock).toHaveBeenCalledWith(
      app,
      boardColumnRepo.instances[0],
      taskRepo.instances[0],
      userRepo.instances[0],
      boardRepo.instances[0],
      memberRepo.instances[0],
    );
  });

  it("registers epic routes with the app and matching repositories", () => {
    const app = fastifyAppInstances[0];
    expect(epicRoutesMock).toHaveBeenCalledWith(
      app,
      taskRepo.instances[0],
      workspaceRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
    );
  });

  it("registers sprint routes with the app and matching repositories", () => {
    const app = fastifyAppInstances[0];
    expect(sprintRoutesMock).toHaveBeenCalledWith(app, {
      sprintRepository: sprintRepo.instances[0],
      boardRepository: boardRepo.instances[0],
      boardColumnRepository: boardColumnRepo.instances[0],
      userRepository: userRepo.instances[0],
      memberRepository: memberRepo.instances[0],
    });
  });

  it("registers invitation and notification routes with the app and matching repositories", () => {
    const app = fastifyAppInstances[0];
    expect(invitationRoutesMock).toHaveBeenCalledWith(
      app,
      invitationRepo.instances[0],
      workspaceRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
      notificationRepo.instances[0],
    );
    expect(notificationRoutesMock).toHaveBeenCalledWith(
      app,
      notificationRepo.instances[0],
      invitationRepo.instances[0],
      workspaceRepo.instances[0],
      userRepo.instances[0],
      taskRepo.instances[0],
    );
    expect(workspaceMemberRoutesMock).toHaveBeenCalledWith(
      app,
      workspaceRepo.instances[0],
      userRepo.instances[0],
      memberRepo.instances[0],
    );
  });

  it("registers upload routes with the app and the loaded upload config", () => {
    const app = fastifyAppInstances[0];
    expect(uploadRoutesMock).toHaveBeenCalledWith(app, uploadConfig);
  });

  it("loads the PDF export config and registers analytics routes with the app and matching deps", () => {
    const app = fastifyAppInstances[0];
    expect(loadPdfExportConfigMock).toHaveBeenCalledTimes(1);
    expect(analyticsRoutesMock).toHaveBeenCalledWith(app, {
      analyticsRepository: analyticsRepo.instances[0],
      workspaceRepository: workspaceRepo.instances[0],
      userRepository: userRepo.instances[0],
      memberRepository: memberRepo.instances[0],
      pdfExportConfig,
    });
  });

  it("listens on port 3001 on all interfaces", () => {
    expect(listenMock).toHaveBeenCalledTimes(1);
    const [options] = listenMock.mock.calls[0];
    expect(options).toEqual({ port: 3001, host: "0.0.0.0" });
  });

  it("logs the error and exits on a listen failure", () => {
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const [, callback] = listenMock.mock.calls[0];
    const error = new Error("port in use");

    callback(error, "");

    expect(logErrorMock).toHaveBeenCalledWith(error);
    expect(exitSpy).toHaveBeenCalledWith(1);
    exitSpy.mockRestore();
  });

  it("logs the listening address on success", () => {
    const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const [, callback] = listenMock.mock.calls[0];

    callback(null, "http://0.0.0.0:3001");

    expect(consoleLogSpy).toHaveBeenCalledWith("API listening at http://0.0.0.0:3001");
    expect(exitSpy).not.toHaveBeenCalled();
    consoleLogSpy.mockRestore();
    exitSpy.mockRestore();
  });
});
