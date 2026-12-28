import { ApiError, errorMessage } from "./api";

export type SaveStatus =
  | { state: "saved" | "unsaved" | "saving" }
  /** Temporary failure. Autosave keeps retrying. */
  | { state: "retrying"; message: string }
  /** Someone else saved first. Autosave stops until the user decides what to do. */
  | { state: "conflict" }
  /** Retrying cannot help, e.g. access was removed. Autosave stops. */
  | { state: "blocked"; message: string };

interface Options {
  version: number;
  save: (content: string, version: number) => Promise<{ version: number }>;
  onStatus: (status: SaveStatus) => void;
  delayMs?: number;
  retryMs?: number;
}

/**
 * Saves after typing pauses. Only one save runs at a time, so a slow request can
 * never land after a newer one, and each save is based on the version the last one
 * returned. Edits made during a save are sent straight after it.
 */
export class Autosaver {
  private pending: string | null = null;
  private running: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private version: number;

  constructor(private readonly options: Options) {
    this.version = options.version;
  }

  get currentVersion(): number {
    return this.version;
  }

  get hasUnsavedChanges(): boolean {
    return this.pending !== null || this.running !== null;
  }

  change(content: string): void {
    this.pending = content;
    if (this.stopped) return;
    if (!this.running) this.options.onStatus({ state: "unsaved" });
    this.schedule(this.options.delayMs ?? 800);
  }

  /** Saves anything outstanding now. Resolves when finished, whether or not it succeeded. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.running ??= this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Starts again from a version just loaded from the server, dropping local changes. */
  reset(version: number): void {
    clearTimeout(this.timer);
    this.pending = null;
    this.stopped = false;
    this.version = version;
    this.options.onStatus({ state: "saved" });
  }

  /** Final save when leaving the page. No retries are scheduled afterwards. */
  async dispose(): Promise<void> {
    await this.flush();
    clearTimeout(this.timer);
    this.stopped = true;
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private async drain(): Promise<void> {
    while (this.pending !== null && !this.stopped) {
      const content = this.pending;
      this.pending = null;
      this.options.onStatus({ state: "saving" });
      try {
        this.version = (await this.options.save(content, this.version)).version;
        if (this.pending === null) this.options.onStatus({ state: "saved" });
      } catch (error) {
        this.pending ??= content; // Keep the newest unsaved text.
        this.handleFailure(error);
        return;
      }
    }
  }

  private handleFailure(error: unknown): void {
    const status = error instanceof ApiError ? error.status : 0;
    if (status === 409) {
      this.stopped = true;
      this.options.onStatus({ state: "conflict" });
    } else if (status >= 400 && status < 500 && status !== 429) {
      this.stopped = true;
      this.options.onStatus({ state: "blocked", message: errorMessage(error) });
    } else {
      this.options.onStatus({ state: "retrying", message: errorMessage(error) });
      this.schedule(this.options.retryMs ?? 4000);
    }
  }
}
