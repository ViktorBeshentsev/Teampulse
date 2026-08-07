import type { CreateWorkspaceInput, UpdateWorkspaceInput, Workspace } from "@teampulse/shared";

export interface WorkspaceRepository {
  list(): Promise<Workspace[]>;
  get(id: string): Promise<Workspace | undefined>;
  create(input: CreateWorkspaceInput): Promise<Workspace>;
  update(id: string, input: UpdateWorkspaceInput): Promise<Workspace | undefined>;
  remove(id: string): Promise<boolean>;
  /**
   * Atomically reserves the next ticket number for this workspace, returning
   * the raw workspace key + number (e.g. { workspaceKey: "TP", number: 7 }),
   * or undefined if the workspace doesn't exist. Callers format the final
   * key — regular tasks as `${workspaceKey}-${number}` ("TP-7"), epics as
   * `${workspaceKey}-E${number}` ("TP-E7") — both drawing from the same
   * counter, so numbers stay unique per workspace across tasks and epics,
   * while an epic's key stays visually distinct.
   */
  reserveNextTicketNumber(id: string): Promise<{ workspaceKey: string; number: number } | undefined>;
}

export class DuplicateWorkspaceKeyError extends Error {
  constructor(key: string) {
    super(`Workspace key already in use: ${key}`);
  }
}

interface StoredWorkspace extends Workspace {
  nextTicketNumber: number;
}

function toPublicWorkspace(workspace: StoredWorkspace): Workspace {
  const { nextTicketNumber: _nextTicketNumber, ...rest } = workspace;
  return rest;
}

export class InMemoryWorkspaceRepository implements WorkspaceRepository {
  private readonly workspaces = new Map<string, StoredWorkspace>();

  async list(): Promise<Workspace[]> {
    return [...this.workspaces.values()].map(toPublicWorkspace);
  }

  async get(id: string): Promise<Workspace | undefined> {
    const workspace = this.workspaces.get(id);
    return workspace ? toPublicWorkspace(workspace) : undefined;
  }

  async create(input: CreateWorkspaceInput): Promise<Workspace> {
    if ([...this.workspaces.values()].some((w) => w.key === input.key)) {
      throw new DuplicateWorkspaceKeyError(input.key);
    }
    const now = new Date().toISOString();
    const workspace: StoredWorkspace = {
      id: crypto.randomUUID(),
      name: input.name,
      key: input.key,
      nextTicketNumber: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.workspaces.set(workspace.id, workspace);
    return toPublicWorkspace(workspace);
  }

  async update(id: string, input: UpdateWorkspaceInput): Promise<Workspace | undefined> {
    const existing = this.workspaces.get(id);
    if (!existing) {
      return undefined;
    }
    if (input.key && input.key !== existing.key) {
      const collision = [...this.workspaces.values()].some((w) => w.id !== id && w.key === input.key);
      if (collision) {
        throw new DuplicateWorkspaceKeyError(input.key);
      }
    }
    const updated: StoredWorkspace = {
      ...existing,
      ...input,
      description: input.description === null ? undefined : (input.description ?? existing.description),
      updatedAt: new Date().toISOString(),
    };
    this.workspaces.set(id, updated);
    return toPublicWorkspace(updated);
  }

  async remove(id: string): Promise<boolean> {
    return this.workspaces.delete(id);
  }

  async reserveNextTicketNumber(id: string): Promise<{ workspaceKey: string; number: number } | undefined> {
    const workspace = this.workspaces.get(id);
    if (!workspace) {
      return undefined;
    }
    const number = workspace.nextTicketNumber;
    workspace.nextTicketNumber += 1;
    return { workspaceKey: workspace.key, number };
  }
}
