import type { User } from "@teampulse/shared";

export interface AuthUser extends User {
  passwordHash: string | null;
}

export interface UserRepository {
  list(): Promise<User[]>;
  get(id: string): Promise<User | undefined>;
  findByEmail(email: string): Promise<AuthUser | undefined>;
  create(input: { name: string; email: string; passwordHash: string }): Promise<User>;
}

export class DuplicateEmailError extends Error {
  constructor(email: string) {
    super(`Email already registered: ${email}`);
  }
}

function toPublicUser(user: AuthUser): User {
  return { id: user.id, name: user.name, email: user.email };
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
    const user: AuthUser = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
    };
    this.users.set(user.id, user);
    return toPublicUser(user);
  }
}
