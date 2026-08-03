import type {
  CreateTaskInput,
  Task,
  TaskStatus,
  UpdateTaskInput,
} from "@teampulse/shared";

export interface TaskRepository {
  list(status?: TaskStatus): Promise<Task[]>;
  get(id: string): Promise<Task | undefined>;
  create(input: CreateTaskInput): Promise<Task>;
  update(id: string, input: UpdateTaskInput): Promise<Task | undefined>;
  remove(id: string): Promise<boolean>;
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly tasks = new Map<string, Task>();

  async list(status?: TaskStatus): Promise<Task[]> {
    const all = [...this.tasks.values()];
    return status ? all.filter((task) => task.status === status) : all;
  }

  async get(id: string): Promise<Task | undefined> {
    return this.tasks.get(id);
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: crypto.randomUUID(),
      title: input.title,
      description: input.description,
      assignee: input.assignee,
      status: input.status ?? "todo",
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async update(id: string, input: UpdateTaskInput): Promise<Task | undefined> {
    const existing = this.tasks.get(id);
    if (!existing) {
      return undefined;
    }
    const updated: Task = {
      ...existing,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(id, updated);
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    return this.tasks.delete(id);
  }
}
