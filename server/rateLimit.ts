export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly hits = new Map<string, number[]>();

  constructor(options: { windowMs: number; maxRequests: number }) {
    this.windowMs = Math.max(1000, options.windowMs);
    this.maxRequests = Math.max(1, options.maxRequests);
  }

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const cutoff = nowMs - this.windowMs;
    const prev = this.hits.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.hits.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }

    active.push(nowMs);
    this.hits.set(key, active);

    if (this.hits.size > 2000) {
      for (const [entryKey, timestamps] of this.hits.entries()) {
        const recent = timestamps.filter((ts) => ts > cutoff);
        if (recent.length === 0) {
          this.hits.delete(entryKey);
        } else {
          this.hits.set(entryKey, recent);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }

  clear(): void {
    this.hits.clear();
  }
}
