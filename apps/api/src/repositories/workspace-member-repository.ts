export interface WorkspaceMemberRepository {
  isMember(workspaceId: string, userId: string): Promise<boolean>;
  addMember(workspaceId: string, userId: string): Promise<void>;
  // Revoking a non-member is a silent no-op, same idempotency idiom as
  // addMember — the caller never needs to check membership first.
  removeMember(workspaceId: string, userId: string): Promise<void>;
  listWorkspaceIdsForUser(userId: string): Promise<string[]>;
  listUserIdsForWorkspace(workspaceId: string): Promise<string[]>;
}

export class InMemoryWorkspaceMemberRepository implements WorkspaceMemberRepository {
  // Keyed "workspaceId:userId" — a plain Set is enough since membership has
  // no fields of its own beyond the pair (createdAt is Postgres-only display
  // trivia, not read back by any repository method).
  private readonly memberships = new Set<string>();

  private key(workspaceId: string, userId: string): string {
    return `${workspaceId}:${userId}`;
  }

  async isMember(workspaceId: string, userId: string): Promise<boolean> {
    return this.memberships.has(this.key(workspaceId, userId));
  }

  async addMember(workspaceId: string, userId: string): Promise<void> {
    this.memberships.add(this.key(workspaceId, userId));
  }

  async removeMember(workspaceId: string, userId: string): Promise<void> {
    this.memberships.delete(this.key(workspaceId, userId));
  }

  async listWorkspaceIdsForUser(userId: string): Promise<string[]> {
    return [...this.memberships]
      .filter((key) => key.endsWith(`:${userId}`))
      .map((key) => key.slice(0, -(userId.length + 1)));
  }

  async listUserIdsForWorkspace(workspaceId: string): Promise<string[]> {
    return [...this.memberships]
      .filter((key) => key.startsWith(`${workspaceId}:`))
      .map((key) => key.slice(workspaceId.length + 1));
  }
}
