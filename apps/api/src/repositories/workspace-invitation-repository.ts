export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  invitedUserId: string;
  invitedByUserId?: string;
  acceptedAt?: string;
  dismissedAt?: string;
  promptedAt?: string;
  createdAt: string;
}

export interface CreateWorkspaceInvitationInput {
  workspaceId: string;
  invitedUserId: string;
  invitedByUserId?: string;
}

export interface WorkspaceInvitationRepository {
  create(input: CreateWorkspaceInvitationInput): Promise<WorkspaceInvitation>;
  get(id: string): Promise<WorkspaceInvitation | undefined>;
  // Idempotent — re-accepting an already-accepted invitation just returns it
  // unchanged rather than erroring.
  accept(id: string): Promise<WorkspaceInvitation | undefined>;
  // Sets promptedAt only — the invitation stays "live" (undecided).
  defer(id: string): Promise<WorkspaceInvitation | undefined>;
  // The real decline — clears the "live" state so the same (workspace, user)
  // pair can be invited again later.
  dismiss(id: string): Promise<WorkspaceInvitation | undefined>;
}

// Mirrors the real partial unique index on (workspace_id, invited_user_id)
// WHERE accepted_at IS NULL AND dismissed_at IS NULL — same "in-memory double
// mirrors a partial unique index" idiom as sprint-repository.ts's
// DuplicateActiveSprintError.
export class DuplicateLiveInvitationError extends Error {
  constructor(workspaceId: string, invitedUserId: string) {
    super(`A live invitation already exists for user ${invitedUserId} in workspace ${workspaceId}`);
  }
}

function isLive(invitation: WorkspaceInvitation): boolean {
  return invitation.acceptedAt === undefined && invitation.dismissedAt === undefined;
}

export class InMemoryWorkspaceInvitationRepository implements WorkspaceInvitationRepository {
  private readonly invitations = new Map<string, WorkspaceInvitation>();

  async create(input: CreateWorkspaceInvitationInput): Promise<WorkspaceInvitation> {
    const hasLiveInvitation = [...this.invitations.values()].some(
      (invitation) =>
        invitation.workspaceId === input.workspaceId &&
        invitation.invitedUserId === input.invitedUserId &&
        isLive(invitation),
    );
    if (hasLiveInvitation) {
      throw new DuplicateLiveInvitationError(input.workspaceId, input.invitedUserId);
    }
    const invitation: WorkspaceInvitation = {
      id: crypto.randomUUID(),
      workspaceId: input.workspaceId,
      invitedUserId: input.invitedUserId,
      invitedByUserId: input.invitedByUserId,
      createdAt: new Date().toISOString(),
    };
    this.invitations.set(invitation.id, invitation);
    return invitation;
  }

  async get(id: string): Promise<WorkspaceInvitation | undefined> {
    return this.invitations.get(id);
  }

  async accept(id: string): Promise<WorkspaceInvitation | undefined> {
    const existing = this.invitations.get(id);
    if (!existing) {
      return undefined;
    }
    if (existing.acceptedAt !== undefined) {
      return existing;
    }
    const updated: WorkspaceInvitation = { ...existing, acceptedAt: new Date().toISOString() };
    this.invitations.set(id, updated);
    return updated;
  }

  async defer(id: string): Promise<WorkspaceInvitation | undefined> {
    const existing = this.invitations.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: WorkspaceInvitation = { ...existing, promptedAt: new Date().toISOString() };
    this.invitations.set(id, updated);
    return updated;
  }

  async dismiss(id: string): Promise<WorkspaceInvitation | undefined> {
    const existing = this.invitations.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: WorkspaceInvitation = { ...existing, dismissedAt: new Date().toISOString() };
    this.invitations.set(id, updated);
    return updated;
  }
}
