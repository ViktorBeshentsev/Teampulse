import type { User, UserRole } from "@teampulse/shared";

export interface AuthUser extends User {
  passwordHash: string | null;
}

export interface UserRepository {
  list(): Promise<User[]>;
  get(id: string): Promise<User | undefined>;
  findByEmail(email: string): Promise<AuthUser | undefined>;
  create(input: { name: string; email: string; passwordHash: string }): Promise<User>;
  update(id: string, input: { avatarUrl: string | null }): Promise<User | undefined>;
  setRole(id: string, role: UserRole): Promise<User | undefined>;
}

export class DuplicateEmailError extends Error {
  constructor(email: string) {
    super(`Email already registered: ${email}`);
  }
}

export function toPublicUser(user: AuthUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    avatarUrl: user.avatarUrl,
    role: user.role,
  };
}

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, AuthUser>();

  async list(): Promise<User[]> {
    return [...this.users.values()].sort((a, b) => a.name.localeCompare(b.name)).map(toPublicUser);
  }

  async get(id: string): Promise<User | undefined> {
    const user = this.users.get(id);
    return user ? toPublicUser(user) : undefined;
  }

  async findByEmail(email: string): Promise<AuthUser | undefined> {
    return [...this.users.values()].find((user) => user.email === email);
  }

  async create(input: { name: string; email: string; passwordHash: string }): Promise<User> {
    const existing = await this.findByEmail(input.email);
    if (existing) {
      throw new DuplicateEmailError(input.email);
    }
    // The very first user ever registered becomes admin, so there's always
    // someone able to grant roles to everyone who registers after them.
    const role: UserRole = this.users.size === 0 ? "admin" : "regular";
    const user: AuthUser = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString(),
      role,
    };
    this.users.set(user.id, user);
    return toPublicUser(user);
  }

  async update(id: string, input: { avatarUrl: string | null }): Promise<User | undefined> {
    const existing = this.users.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: AuthUser = { ...existing, avatarUrl: input.avatarUrl === null ? undefined : input.avatarUrl };
    this.users.set(id, updated);
    return toPublicUser(updated);
  }

  async setRole(id: string, role: UserRole): Promise<User | undefined> {
    const existing = this.users.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: AuthUser = { ...existing, role };
    this.users.set(id, updated);
    return toPublicUser(updated);
  }
}
