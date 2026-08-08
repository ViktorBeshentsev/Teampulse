import { describe, expect, it } from "vitest";
import { InMemoryNotificationRepository } from "./notification-repository.js";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_USER_ID = "22222222-2222-2222-2222-222222222222";
const INVITATION_ID = "33333333-3333-3333-3333-333333333333";
const TASK_ID = "44444444-4444-4444-4444-444444444444";

describe("InMemoryNotificationRepository", () => {
  it("creates a workspace_invitation notification", async () => {
    const repo = new InMemoryNotificationRepository();

    const notification = await repo.create({ userId: USER_ID, type: "workspace_invitation", invitationId: INVITATION_ID });

    expect(notification).toMatchObject({ userId: USER_ID, type: "workspace_invitation", invitationId: INVITATION_ID });
    expect(notification.readAt).toBeUndefined();
    expect(await repo.get(notification.id)).toEqual(notification);
  });

  it("creates a task_assigned notification", async () => {
    const repo = new InMemoryNotificationRepository();

    const notification = await repo.create({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });

    expect(notification).toMatchObject({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });
  });

  it("lists only a user's own unread notifications, newest first", async () => {
    const repo = new InMemoryNotificationRepository();
    const first = await repo.create({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });
    const second = await repo.create({ userId: USER_ID, type: "workspace_invitation", invitationId: INVITATION_ID });
    await repo.create({ userId: OTHER_USER_ID, type: "task_assigned", taskId: TASK_ID });

    const list = await repo.listUnreadForUser(USER_ID);

    expect(list.map((n) => n.id)).toEqual([second.id, first.id]);
  });

  it("excludes read notifications from the unread list", async () => {
    const repo = new InMemoryNotificationRepository();
    const notification = await repo.create({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });
    await repo.markRead(notification.id);

    expect(await repo.listUnreadForUser(USER_ID)).toEqual([]);
  });

  it("marks a single notification read", async () => {
    const repo = new InMemoryNotificationRepository();
    const notification = await repo.create({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });

    const updated = await repo.markRead(notification.id);

    expect(updated?.readAt).toBeDefined();
  });

  it("returns undefined when marking a missing notification read", async () => {
    const repo = new InMemoryNotificationRepository();
    expect(await repo.markRead("missing")).toBeUndefined();
  });

  it("marks all of a user's unread notifications read, leaving other users' untouched", async () => {
    const repo = new InMemoryNotificationRepository();
    await repo.create({ userId: USER_ID, type: "task_assigned", taskId: TASK_ID });
    await repo.create({ userId: USER_ID, type: "workspace_invitation", invitationId: INVITATION_ID });
    const otherUsersNotification = await repo.create({ userId: OTHER_USER_ID, type: "task_assigned", taskId: TASK_ID });

    await repo.markAllReadForUser(USER_ID);

    expect(await repo.listUnreadForUser(USER_ID)).toEqual([]);
    expect((await repo.get(otherUsersNotification.id))?.readAt).toBeUndefined();
  });

  it("marks the notification linked to an invitation read", async () => {
    const repo = new InMemoryNotificationRepository();
    const notification = await repo.create({ userId: USER_ID, type: "workspace_invitation", invitationId: INVITATION_ID });

    await repo.markReadByInvitationId(INVITATION_ID);

    expect(await repo.get(notification.id)).toMatchObject({ readAt: expect.any(String) });
  });
});
