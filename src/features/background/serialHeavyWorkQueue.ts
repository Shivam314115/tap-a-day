export class SerialHeavyWorkQueue {
  private isRunning = false;
  private isPaused = false;
  private queue: (() => Promise<void>)[] = [];

  constructor(private throttleMs = 60) {}

  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
    void this.drain();
  }

  enqueue(task: () => Promise<void>): void {
    this.queue.push(task);
    if (!this.isPaused) {
      void this.drain();
    }
  }

  getPendingCount(): number {
    return this.queue.length;
  }

  private async waitYield(): Promise<void> {
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          setTimeout(resolve, this.throttleMs);
        });
      } else {
        setTimeout(resolve, this.throttleMs);
      }
    });
  }

  private async drain(): Promise<void> {
    if (this.isRunning || this.isPaused) return;
    this.isRunning = true;
    try {
      while (!this.isPaused && this.queue.length > 0) {
        const next = this.queue.shift();
        if (!next) continue;
        try {
          await next();
        } catch {
          // Individual job handlers report their own errors
        }
        if (this.queue.length > 0 && !this.isPaused) {
          await this.waitYield();
        }
      }
    } finally {
      this.isRunning = false;
    }
  }
}
