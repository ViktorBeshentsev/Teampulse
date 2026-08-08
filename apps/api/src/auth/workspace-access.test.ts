import { describe, expect, it } from "vitest";
import { InMemoryUserRepository } from "../repositories/user-repository.js";
import { InMemoryWorkspaceMemberRepository } from "../repositories/workspace-member-repository.js";
import { accessibleWorkspaceIds, canAccessWorkspace } from "./workspace-access.js";

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_WORKSPACE_ID = "22222222-2222-2222-2222-222222222222";

describe("canAccessWorkspace", () => {
  it("allows an admin regardless of membership", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    const admin = await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });

    expect(await canAccessWorkspace(userRepository, memberRepository, admin.id, WORKSPACE_ID)).toBe(true);
  });

  it("denies a moderator with no membership", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const moderator = await userRepository.create({ name: "Mod", email: "mod@example.com", passwordHash: "h" });
    await userRepository.setRole(moderator.id, "moderator");

    expect(await canAccessWorkspace(userRepository, memberRepository, moderator.id, WORKSPACE_ID)).toBe(false);
  });

  it("allows a moderator who is a member", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const moderator = await userRepository.create({ name: "Mod", email: "mod@example.com", passwordHash: "h" });
    await userRepository.setRole(moderator.id, "moderator");
    await memberRepository.addMember(WORKSPACE_ID, moderator.id);

    expect(await canAccessWorkspace(userRepository, memberRepository, moderator.id, WORKSPACE_ID)).toBe(true);
    expect(await canAccessWorkspace(userRepository, memberRepository, moderator.id, OTHER_WORKSPACE_ID)).toBe(false);
  });

  it("denies a regular user with no membership", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const regular = await userRepository.create({ name: "Regular", email: "regular@example.com", passwordHash: "h" });

    expect(await canAccessWorkspace(userRepository, memberRepository, regular.id, WORKSPACE_ID)).toBe(false);
  });

  it("allows a regular user who is a member", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const regular = await userRepository.create({ name: "Regular", email: "regular@example.com", passwordHash: "h" });
    await memberRepository.addMember(WORKSPACE_ID, regular.id);

    expect(await canAccessWorkspace(userRepository, memberRepository, regular.id, WORKSPACE_ID)).toBe(true);
    expect(await canAccessWorkspace(userRepository, memberRepository, regular.id, OTHER_WORKSPACE_ID)).toBe(false);
  });

  it("denies a caller that no longer resolves to a user", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();

    expect(await canAccessWorkspace(userRepository, memberRepository, "missing", WORKSPACE_ID)).toBe(false);
  });
});

describe("accessibleWorkspaceIds", () => {
  it("returns undefined (no restriction) for an admin", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    const admin = await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });

    expect(await accessibleWorkspaceIds(userRepository, memberRepository, admin.id)).toBeUndefined();
  });

  it("returns the member list for a regular user", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const regular = await userRepository.create({ name: "Regular", email: "regular@example.com", passwordHash: "h" });
    await memberRepository.addMember(WORKSPACE_ID, regular.id);

    expect(await accessibleWorkspaceIds(userRepository, memberRepository, regular.id)).toEqual([WORKSPACE_ID]);
  });

  it("returns the member list for a moderator too — moderators no longer bypass", async () => {
    const userRepository = new InMemoryUserRepository();
    const memberRepository = new InMemoryWorkspaceMemberRepository();
    await userRepository.create({ name: "Admin", email: "admin@example.com", passwordHash: "h" });
    const moderator = await userRepository.create({ name: "Mod", email: "mod@example.com", passwordHash: "h" });
    await userRepository.setRole(moderator.id, "moderator");
    await memberRepository.addMember(WORKSPACE_ID, moderator.id);

    expect(await accessibleWorkspaceIds(userRepository, memberRepository, moderator.id)).toEqual([WORKSPACE_ID]);
  });
});
