export type Mark = 'new-unopened' | 'new-opened' | 'updated';

export class FileStatus {
  private readonly marks = new Map<string, Mark>();

  private active: string | null;

  constructor(data: unknown, active: string | null) {
    this.active = active;
    if (!Array.isArray(data)) return;
    for (const entry of data) {
      if (!Array.isArray(entry)) continue;
      const [path, mark] = entry;
      if (typeof path === 'string' && (mark === 'new-unopened' || mark === 'new-opened' || mark === 'updated')) {
        this.marks.set(path, mark);
      }
    }
  }

  acknowledgeRestoredTab(): boolean {
    return this.active !== null && this.marks.get(this.active) === 'new-unopened' && this.set(this.active, 'new-opened');
  }

  get(path: string): Mark | undefined {
    return this.marks.get(path);
  }

  entries(): [string, Mark][] {
    return [...this.marks];
  }

  create(path: string): boolean {
    return this.set(path, path === this.active ? 'new-opened' : 'new-unopened');
  }

  modify(path: string): boolean {
    return !this.marks.has(path) && this.set(path, 'updated');
  }

  open(path: string | null): boolean {
    if (path === this.active) return false;
    this.active = path;
    if (path === null) return false;
    if (this.marks.get(path) === 'new-unopened') return this.set(path, 'new-opened');
    return this.marks.delete(path);
  }

  delete(path: string, directory = false): boolean {
    const matches = (key: string) => key === path || (directory && key.startsWith(`${path}/`));
    if (this.active !== null && matches(this.active)) this.active = null;
    let changed = false;
    for (const key of this.marks.keys()) {
      if (matches(key)) changed = this.marks.delete(key) || changed;
    }
    return changed;
  }

  rename(oldPath: string, newPath: string, directory = false): boolean {
    if (oldPath === newPath) return false;
    const matches = (key: string) => key === oldPath || (directory && key.startsWith(`${oldPath}/`));
    const renamed = (key: string) => newPath + key.slice(oldPath.length);
    if (this.active !== null && matches(this.active)) this.active = renamed(this.active);
    let changed = false;
    for (const [key, mark] of this.entries()) {
      if (!matches(key)) continue;
      this.marks.delete(key);
      this.marks.set(renamed(key), mark);
      changed = true;
    }
    return changed;
  }

  private set(path: string, mark: Mark): boolean {
    if (this.marks.get(path) === mark) return false;
    this.marks.set(path, mark);
    return true;
  }
}
