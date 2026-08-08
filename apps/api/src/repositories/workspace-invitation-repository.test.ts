import { describe, expect, it } from "vitest";
import {
  DuplicateLiveInvitationError,
  InMemoryWorkspaceInvitationRepository,
} from "./workspace-invitation-repository.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const USER_ID = "22222222-2222-2222-2222-222222222222";
const INVITER_ID = "33333333-3333-3333-3333-333333333333";

describe("InMemoryWorkspaceInvitationRepository", () => {
  it("creates an invitation", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();

    const invitation = await repo.create({
      workspaceId: WORKSPACE_ID,
      invitedUserId: USER_ID,
      invitedByUserId: INVITER_ID,
    });

    expect(invitation).toMatchObject({
      workspaceId: WORKSPACE_ID,
      invitedUserId: USER_ID,
      invitedByUserId: INVITER_ID,
    });
    expect(invitation.acceptedAt).toBeUndefined();
    expect(invitation.dismissedAt).toBeUndefined();
    expect(invitation.promptedAt).toBeUndefined();
    expect(await repo.get(invitation.id)).toEqual(invitation);
  });

  it("throws DuplicateLiveInvitationError for a second live invitation to the same (workspace, user)", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });

    await expect(repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID })).rejects.toThrow(
      DuplicateLiveInvitationError,
    );
  });

  it("allows a new invitation once the previous one was accepted", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const first = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });
    await repo.accept(first.id);

    await expect(
      repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID }),
    ).resolves.toBeDefined();
  });

  it("allows a new invitation once the previous one was dismissed", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const first = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });
    await repo.dismiss(first.id);

    await expect(
      repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID }),
    ).resolves.toBeDefined();
  });

  it("accepts an invitation, setting acceptedAt", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const invitation = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });

    const accepted = await repo.accept(invitation.id);

    expect(accepted?.acceptedAt).toBeDefined();
  });

  it("accepting twice is idempotent — keeps the original acceptedAt", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const invitation = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });
    const first = await repo.accept(invitation.id);

    const second = await repo.accept(invitation.id);

    expect(second?.acceptedAt).toBe(first?.acceptedAt);
  });

  it("returns undefined when accepting a missing invitation", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    expect(await repo.accept("missing")).toBeUndefined();
  });

  it("defers an invitation, setting promptedAt but leaving it live", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const invitation = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });

    const deferred = await repo.defer(invitation.id);

    expect(deferred?.promptedAt).toBeDefined();
    expect(deferred?.acceptedAt).toBeUndefined();
    expect(deferred?.dismissedAt).toBeUndefined();
  });

  it("dismisses an invitation, setting dismissedAt", async () => {
    const repo = new InMemoryWorkspaceInvitationRepository();
    const invitation = await repo.create({ workspaceId: WORKSPACE_ID, invitedUserId: USER_ID });

    const dismissed = await repo.dismiss(invitation.id);

    expect(dismissed?.dismissedAt).toBeDefined();
  });
});
