import { Plugin, TFile, TFolder } from 'obsidian';
import { FileStatus } from './status';

const rowSelector = '.nav-file-title[data-path]';
const badgeAttribute = 'data-file-status-dot';

export default class FileStatusDots extends Plugin {
  private status = new FileStatus(undefined, null);
  private readonly explorers = new Map<HTMLElement, MutationObserver>();
  private frame: number | null = null;
  private stopped = false;
  private dirty = false;
  private saving = false;

  async onload(): Promise<void> {
    const data: { marks?: unknown } | null = await this.loadData();
    if (this.stopped) return;
    this.app.workspace.onLayoutReady(() => {
      if (this.stopped) return;
      const { vault, workspace } = this.app;
      this.status = new FileStatus(data?.marks, workspace.getActiveFile()?.path ?? null);
      let restored = this.status.acknowledgeRestoredTab();
      for (const [path] of this.status.entries()) {
        if (!vault.getFileByPath(path)) restored = this.status.delete(path) || restored;
      }
      this.registerEvent(vault.on('create', file => {
        if (file instanceof TFile) this.changed(this.status.create(file.path));
      }));
      this.registerEvent(vault.on('modify', file => {
        if (file instanceof TFile) this.changed(this.status.modify(file.path));
      }));
      this.registerEvent(vault.on('delete', file => {
        this.changed(this.status.delete(file.path, file instanceof TFolder));
      }));
      this.registerEvent(vault.on('rename', (file, oldPath) => {
        this.changed(this.status.rename(oldPath, file.path, file instanceof TFolder));
      }));
      this.registerEvent(workspace.on('file-open', file => {
        this.changed(this.status.open(file?.path ?? null));
      }));
      this.registerEvent(workspace.on('layout-change', () => this.watchExplorers()));
      this.watchExplorers();
      this.changed(restored);
    });
  }

  onunload(): void {
    this.stopped = true;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    for (const [el, observer] of this.explorers) {
      observer.disconnect();
      this.clearBadges(el);
    }
    this.explorers.clear();
  }

  private changed(changed: boolean): void {
    if (!changed) return;
    this.schedulePaint();
    this.dirty = true;
    void this.saveMarks();
  }

  private async saveMarks(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    try {
      while (this.dirty) {
        this.dirty = false;
        await this.saveData({ marks: this.status.entries() });
      }
    } catch (error) {
      this.dirty = true;
      console.error('File Status Dots: could not save marks', error);
    } finally {
      this.saving = false;
    }
  }

  private watchExplorers(): void {
    const containers = new Set(this.app.workspace.getLeavesOfType('file-explorer').map(leaf => leaf.view.containerEl));
    for (const [el, observer] of this.explorers) {
      if (containers.has(el)) continue;
      observer.disconnect();
      this.clearBadges(el);
      this.explorers.delete(el);
    }
    for (const el of containers) {
      if (this.explorers.has(el)) continue;
      const observer = new MutationObserver(() => this.schedulePaint());
      observer.observe(el, { subtree: true, childList: true, attributeFilter: ['data-path'] });
      this.explorers.set(el, observer);
    }
    this.schedulePaint();
  }

  private schedulePaint(): void {
    if (this.stopped || this.frame !== null || !this.explorers.size) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      for (const el of this.explorers.keys()) {
        for (const row of el.querySelectorAll(`${rowSelector}, [${badgeAttribute}]`)) {
          const mark = row.matches(rowSelector) ? this.status.get(row.getAttribute('data-path')!) : undefined;
          const badge = mark === 'updated' ? 'updated' : mark ? 'new' : null;
          if (row.getAttribute(badgeAttribute) === badge) continue;
          if (badge) row.setAttribute(badgeAttribute, badge);
          else row.removeAttribute(badgeAttribute);
        }
      }
    });
  }

  private clearBadges(el: HTMLElement): void {
    for (const row of el.querySelectorAll(`[${badgeAttribute}]`)) row.removeAttribute(badgeAttribute);
  }
}
