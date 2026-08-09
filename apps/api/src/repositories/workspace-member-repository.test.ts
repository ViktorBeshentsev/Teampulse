import { describe, expect, it } from "vitest";
import { InMemoryWorkspaceMemberRepository } from "./workspace-member-repository.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_WORKSPACE_ID = "22222222-2222-2222-2222-222222222222";
const USER_ID = "33333333-3333-3333-3333-333333333333";
const OTHER_USER_ID = "44444444-4444-4444-4444-444444444444";

describe("InMemoryWorkspaceMemberRepository", () => {
  it("reports not-a-member before any membership is added", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    expect(await repo.isMember(WORKSPACE_ID, USER_ID)).toBe(false);
  });

  it("adds a member and reports membership", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);

    expect(await repo.isMember(WORKSPACE_ID, USER_ID)).toBe(true);
    expect(await repo.isMember(WORKSPACE_ID, OTHER_USER_ID)).toBe(false);
    expect(await repo.isMember(OTHER_WORKSPACE_ID, USER_ID)).toBe(false);
  });

  it("is idempotent — adding the same membership twice is a no-op", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);
    await repo.addMember(WORKSPACE_ID, USER_ID);

    expect(await repo.listWorkspaceIdsForUser(USER_ID)).toEqual([WORKSPACE_ID]);
  });

  it("lists every workspace id a user is a member of", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);
    await repo.addMember(OTHER_WORKSPACE_ID, USER_ID);
    await repo.addMember(WORKSPACE_ID, OTHER_USER_ID);

    const ids = await repo.listWorkspaceIdsForUser(USER_ID);
    expect(ids.sort()).toEqual([OTHER_WORKSPACE_ID, WORKSPACE_ID].sort());
  });

  it("returns an empty list for a user with no memberships", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    expect(await repo.listWorkspaceIdsForUser(USER_ID)).toEqual([]);
  });

  it("removes an existing membership", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);
    await repo.addMember(OTHER_WORKSPACE_ID, USER_ID);

    await repo.removeMember(WORKSPACE_ID, USER_ID);

    expect(await repo.isMember(WORKSPACE_ID, USER_ID)).toBe(false);
    expect(await repo.isMember(OTHER_WORKSPACE_ID, USER_ID)).toBe(true);
  });

  it("is idempotent — removing a non-member is a silent no-op", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();

    await expect(repo.removeMember(WORKSPACE_ID, USER_ID)).resolves.toBeUndefined();
    expect(await repo.isMember(WORKSPACE_ID, USER_ID)).toBe(false);
  });

  it("returns an empty list for a workspace with no members", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    expect(await repo.listUserIdsForWorkspace(WORKSPACE_ID)).toEqual([]);
  });

  it("lists every user id who is a member of a workspace", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);
    await repo.addMember(WORKSPACE_ID, OTHER_USER_ID);
    await repo.addMember(OTHER_WORKSPACE_ID, USER_ID);

    const ids = await repo.listUserIdsForWorkspace(WORKSPACE_ID);
    expect(ids.sort()).toEqual([OTHER_USER_ID, USER_ID].sort());
  });

  it("no longer lists a user for a workspace after removeMember", async () => {
    const repo = new InMemoryWorkspaceMemberRepository();
    await repo.addMember(WORKSPACE_ID, USER_ID);
    await repo.addMember(WORKSPACE_ID, OTHER_USER_ID);

    await repo.removeMember(WORKSPACE_ID, USER_ID);

    expect(await repo.listUserIdsForWorkspace(WORKSPACE_ID)).toEqual([OTHER_USER_ID]);
  });
});
