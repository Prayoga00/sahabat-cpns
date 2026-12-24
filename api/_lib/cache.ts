import { Redis } from '@upstash/redis';
import type { DraftAnswer } from '../../src/types/domain.js';

export interface ExamCacheAdapter {
  readonly backend: 'redis' | 'memory';
  setDraftAnswer(attemptId: string, draft: DraftAnswer, ttlSeconds: number): Promise<void>;
  getDraftAnswers(attemptId: string): Promise<DraftAnswer[]>;
  clearDraftAnswers(attemptId: string): Promise<void>;
}

const KEY_PREFIX = 'exam:attempt:';

function buildAttemptKey(attemptId: string): string {
  return `${KEY_PREFIX}${attemptId}:answers`;
}

export class InMemoryExamCache implements ExamCacheAdapter {
  public readonly backend = 'memory' as const;
  private readonly store = new Map<
    string,
    { expiresAt: number; entries: Map<string, DraftAnswer> }
  >();

  async setDraftAnswer(
    attemptId: string,
    draft: DraftAnswer,
    ttlSeconds: number
  ): Promise<void> {
    const key = buildAttemptKey(attemptId);
    const now = Date.now();
    let bucket = this.store.get(key);
    if (!bucket || bucket.expiresAt <= now) {
      bucket = {
        expiresAt: now + ttlSeconds * 1000,
        entries: new Map(),
      };
      this.store.set(key, bucket);
    } else {
      bucket.expiresAt = Math.max(bucket.expiresAt, now + ttlSeconds * 1000);
    }

    const existing = bucket.entries.get(draft.questionId);
    if (!existing || Date.parse(draft.updatedAt) >= Date.parse(existing.updatedAt)) {
      bucket.entries.set(draft.questionId, draft);
    }
  }

  async getDraftAnswers(attemptId: string): Promise<DraftAnswer[]> {
    const key = buildAttemptKey(attemptId);
    const bucket = this.store.get(key);
    if (!bucket) return [];
    if (bucket.expiresAt <= Date.now()) {
      this.store.delete(key);
      return [];
    }
    return Array.from(bucket.entries.values()).sort(
      (a, b) => a.questionNumber - b.questionNumber
    );
  }

  async clearDraftAnswers(attemptId: string): Promise<void> {
    this.store.delete(buildAttemptKey(attemptId));
  }
}

export class UpstashExamCache implements ExamCacheAdapter {
  public readonly backend = 'redis' as const;
  private readonly redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token });
  }

  async setDraftAnswer(
    attemptId: string,
    draft: DraftAnswer,
    ttlSeconds: number
  ): Promise<void> {
    const key = buildAttemptKey(attemptId);
    await this.redis.hset(key, { [draft.questionId]: JSON.stringify(draft) });
    await this.redis.expire(key, ttlSeconds);
  }

  async getDraftAnswers(attemptId: string): Promise<DraftAnswer[]> {
    const key = buildAttemptKey(attemptId);
    const rawMap = await this.redis.hgetall<Record<string, string | DraftAnswer>>(key);
    if (!rawMap) return [];

    const drafts: DraftAnswer[] = [];
    for (const val of Object.values(rawMap)) {
      const parsed = typeof val === 'string' ? (JSON.parse(val) as DraftAnswer) : val;
      drafts.push(parsed);
    }
    return drafts.sort((a, b) => a.questionNumber - b.questionNumber);
  }

  async clearDraftAnswers(attemptId: string): Promise<void> {
    await this.redis.del(buildAttemptKey(attemptId));
  }
}

let cachedAdapter: ExamCacheAdapter | null = null;

export function getExamCache(): ExamCacheAdapter {
  if (cachedAdapter) return cachedAdapter;

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (url && token) {
    cachedAdapter = new UpstashExamCache(url, token);
  } else {
    cachedAdapter = new InMemoryExamCache();
  }

  return cachedAdapter;
}

export function resetExamCacheForTests(adapter?: ExamCacheAdapter): void {
  cachedAdapter = adapter ?? new InMemoryExamCache();
}
