import { describe, expect, it } from "vitest";
import { DuplicateWorkspaceKeyError, InMemoryWorkspaceRepository } from "./workspace-repository.js";

describe("InMemoryWorkspaceRepository", () => {
  it("creates a workspace and lists it", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(workspace.name).toBe("TeamPulse");
    expect(workspace.key).toBe("TP");
    expect(await repo.list()).toEqual([workspace]);
  });

  it("gets a workspace by id", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(await repo.get(workspace.id)).toEqual(workspace);
    expect(await repo.get("missing")).toBeUndefined();
  });

  it("rejects creating a workspace with a duplicate key", async () => {
    const repo = new InMemoryWorkspaceRepository();
    await repo.create({ name: "TeamPulse", key: "TP" });

    await expect(repo.create({ name: "Other", key: "TP" })).rejects.toThrow(DuplicateWorkspaceKeyError);
  });

  it("updates a workspace's name", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    const updated = await repo.update(workspace.id, { name: "Renamed" });

    expect(updated?.name).toBe("Renamed");
    expect(updated?.key).toBe("TP");
  });

  it("updates a workspace's key", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    const updated = await repo.update(workspace.id, { key: "NEW" });

    expect(updated?.key).toBe("NEW");
  });

  it("rejects updating a workspace's key to one already in use", async () => {
    const repo = new InMemoryWorkspaceRepository();
    await repo.create({ name: "First", key: "AAA" });
    const second = await repo.create({ name: "Second", key: "BBB" });

    await expect(repo.update(second.id, { key: "AAA" })).rejects.toThrow(DuplicateWorkspaceKeyError);
  });

  it("allows updating a workspace's key to its own current key (no-op)", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    await expect(repo.update(workspace.id, { key: "TP", name: "Renamed" })).resolves.toMatchObject({
      key: "TP",
      name: "Renamed",
    });
  });

  it("returns undefined when updating a missing workspace", async () => {
    const repo = new InMemoryWorkspaceRepository();
    expect(await repo.update("missing", { name: "Renamed" })).toBeUndefined();
  });

  it("sets and clears a workspace's description", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });
    expect(workspace.description).toBeUndefined();

    const withDescription = await repo.update(workspace.id, { description: "What this team does" });
    expect(withDescription?.description).toBe("What this team does");

    const cleared = await repo.update(workspace.id, { description: null });
    expect(cleared?.description).toBeUndefined();
  });

  it("removes a workspace", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(await repo.remove(workspace.id)).toBe(true);
    expect(await repo.remove(workspace.id)).toBe(false);
    expect(await repo.list()).toEqual([]);
  });

  it("reserves sequential ticket numbers per workspace", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const workspace = await repo.create({ name: "TeamPulse", key: "TP" });

    expect(await repo.reserveNextTicketNumber(workspace.id)).toEqual({ workspaceKey: "TP", number: 1 });
    expect(await repo.reserveNextTicketNumber(workspace.id)).toEqual({ workspaceKey: "TP", number: 2 });
    expect(await repo.reserveNextTicketNumber(workspace.id)).toEqual({ workspaceKey: "TP", number: 3 });
  });

  it("returns undefined when reserving a ticket number for a missing workspace", async () => {
    const repo = new InMemoryWorkspaceRepository();
    expect(await repo.reserveNextTicketNumber("missing")).toBeUndefined();
  });

  it("keeps ticket sequences independent across workspaces", async () => {
    const repo = new InMemoryWorkspaceRepository();
    const a = await repo.create({ name: "A", key: "AAA" });
    const b = await repo.create({ name: "B", key: "BBB" });

    expect(await repo.reserveNextTicketNumber(a.id)).toEqual({ workspaceKey: "AAA", number: 1 });
    expect(await repo.reserveNextTicketNumber(b.id)).toEqual({ workspaceKey: "BBB", number: 1 });
    expect(await repo.reserveNextTicketNumber(a.id)).toEqual({ workspaceKey: "AAA", number: 2 });
  });
});
