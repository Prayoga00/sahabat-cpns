export interface DrillingSessionRefRecord {
  id: string;
  questionRefs: Array<{ questionNumber?: number; questionId: string }>;
  createdAt?: string | Date;
}

export interface DrillingSeenStats {
  seenCountById: Map<string, number>;
  lastSeenRankById: Map<string, number>;
  lastSessionIds: Set<string>;
  lastFirstQuestionId: string | null;
}

export interface StratifiedPoolItem {
  id: string;
  topicId: string;
  subTopicTag?: string | null;
}

export interface TopicQuestionPool<T extends StratifiedPoolItem> {
  topicId: string;
  pool: T[];
}

export function cryptoRandomFloat(): number {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    cryptoObj.getRandomValues(buffer);
    return (buffer[0] ?? 0) / 4294967296;
  }
  return Math.random();
}

export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(cryptoRandomFloat() * (i + 1));
    const current = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = current;
  }
  return copy;
}

/**
 * Normalisasi subTopicTag menjadi nama kelompok sub-tipe soal
 * (mis. `drive_bela_negara_1_no_3` -> `drive_bela_negara`).
 */
export function extractSubTypeGroup(subTopicTag?: string | null): string {
  const raw = (subTopicTag ?? '').trim();
  if (!raw) return 'default';
  const stripped = raw.replace(/_?\d*(_no_\d+.*|_p\d+.*)$/, '');
  return stripped || raw;
}

export function buildDrillingSeenStats(
  recentSessionsNewestFirst: readonly DrillingSessionRefRecord[]
): DrillingSeenStats {
  const seenCountById = new Map<string, number>();
  const lastSeenRankById = new Map<string, number>();
  const lastSessionIds = new Set<string>();
  let lastFirstQuestionId: string | null = null;

  recentSessionsNewestFirst.forEach((session, rank) => {
    const refs = Array.isArray(session.questionRefs) ? session.questionRefs : [];
    if (rank === 0 && refs.length > 0) {
      const sortedFirst = [...refs].sort(
        (a, b) => (a.questionNumber ?? Number.MAX_SAFE_INTEGER) - (b.questionNumber ?? Number.MAX_SAFE_INTEGER)
      );
      lastFirstQuestionId = sortedFirst[0]?.questionId ?? refs[0]?.questionId ?? null;
    }

    const seenInSession = new Set<string>();
    for (const ref of refs) {
      const qid = ref?.questionId;
      if (!qid || seenInSession.has(qid)) continue;
      seenInSession.add(qid);
      seenCountById.set(qid, (seenCountById.get(qid) ?? 0) + 1);
      if (!lastSeenRankById.has(qid)) {
        lastSeenRankById.set(qid, rank);
      }
      if (rank === 0) {
        lastSessionIds.add(qid);
      }
    }
  });

  return {
    seenCountById,
    lastSeenRankById,
    lastSessionIds,
    lastFirstQuestionId,
  };
}

function roundRobinAcrossSubTypes<T extends StratifiedPoolItem>(
  items: readonly T[],
  sortWithinGroup?: (a: T, b: T) => number
): T[] {
  if (items.length <= 1) return [...items];

  const byGroup = new Map<string, T[]>();
  for (const item of items) {
    const groupKey = extractSubTypeGroup(item.subTopicTag);
    const list = byGroup.get(groupKey) ?? [];
    list.push(item);
    byGroup.set(groupKey, list);
  }

  const groupKeys = cryptoShuffle(Array.from(byGroup.keys()));
  const queues = groupKeys.map((key) => {
    const groupItems = byGroup.get(key) ?? [];
    return sortWithinGroup ? [...groupItems].sort(sortWithinGroup) : cryptoShuffle(groupItems);
  });

  const interleaved: T[] = [];
  let index = 0;
  while (interleaved.length < items.length) {
    let addedInRound = false;
    for (const queue of queues) {
      const candidate = queue[index];
      if (candidate !== undefined) {
        interleaved.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    index += 1;
  }
  return interleaved;
}

function orderTopicPoolForSelection<T extends StratifiedPoolItem>(
  pool: readonly T[],
  shuffle: boolean,
  seenStats?: DrillingSeenStats
): T[] {
  if (!shuffle) {
    return [...pool];
  }

  if (!seenStats || seenStats.seenCountById.size === 0) {
    return roundRobinAcrossSubTypes(pool);
  }

  const unseen: T[] = [];
  const olderSeen: T[] = [];
  const lastSessionSeen: T[] = [];

  for (const item of pool) {
    const count = seenStats.seenCountById.get(item.id) ?? 0;
    if (count === 0) {
      unseen.push(item);
    } else if (seenStats.lastSessionIds.has(item.id)) {
      lastSessionSeen.push(item);
    } else {
      olderSeen.push(item);
    }
  }

  // Jaga agar soal yang belum pernah dikerjakan SELALU muncul sebelum soal yang pernah muncul,
  // sembari tetap menyeimbangkan sub-tipe secara round-robin di setiap lapis kesegaran.
  const orderedUnseen = roundRobinAcrossSubTypes(unseen);

  const jitterMap = new Map<string, number>();
  const getJitter = (id: string) => {
    let value = jitterMap.get(id);
    if (value === undefined) {
      value = cryptoRandomFloat();
      jitterMap.set(id, value);
    }
    return value;
  };

  const sortSeen = (a: T, b: T) => {
    const countA = seenStats.seenCountById.get(a.id) ?? 0;
    const countB = seenStats.seenCountById.get(b.id) ?? 0;
    if (countA !== countB) return countA - countB;

    const rankA = seenStats.lastSeenRankById.get(a.id) ?? Number.MAX_SAFE_INTEGER;
    const rankB = seenStats.lastSeenRankById.get(b.id) ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankB - rankA; // lebih lama terakhir terlihat = lebih segar

    return getJitter(a.id) - getJitter(b.id);
  };

  // Bagi olderSeen & lastSessionSeen per jumlah kemunculan agar seenCount=1 selalu mendahului seenCount=2
  const groupAndInterleaveBySeenCount = (items: readonly T[]) => {
    if (items.length === 0) return [];
    const byCount = new Map<number, T[]>();
    for (const item of items) {
      const c = seenStats.seenCountById.get(item.id) ?? 1;
      const bucket = byCount.get(c) ?? [];
      bucket.push(item);
      byCount.set(c, bucket);
    }
    const countsAsc = Array.from(byCount.keys()).sort((a, b) => a - b);
    const out: T[] = [];
    for (const c of countsAsc) {
      out.push(...roundRobinAcrossSubTypes(byCount.get(c) ?? [], sortSeen));
    }
    return out;
  };

  return [
    ...orderedUnseen,
    ...groupAndInterleaveBySeenCount(olderSeen),
    ...groupAndInterleaveBySeenCount(lastSessionSeen),
  ];
}

export function selectDrillingQuestionsStratified<T extends StratifiedPoolItem>(
  poolsByTopicId: readonly TopicQuestionPool<T>[],
  targetCount: number,
  shuffle: boolean,
  seenStats?: DrillingSeenStats
): T[] {
  const nonEmpty = poolsByTopicId.filter((entry) => entry.pool.length > 0);
  if (nonEmpty.length === 0 || targetCount <= 0) return [];

  const totalAvailable = nonEmpty.reduce((acc, entry) => acc + entry.pool.length, 0);
  const capped = Math.min(targetCount, totalAvailable);
  if (capped <= 0) return [];

  // Mode deterministik (shuffle = false): pertahankan alokasi proporsional + urutan asli bank soal
  if (!shuffle) {
    const shares = nonEmpty.map((entry) => {
      const exact = (entry.pool.length / totalAvailable) * capped;
      const take = Math.floor(exact);
      return {
        entry,
        take,
        remainder: exact - take,
      };
    });

    let remaining = capped - shares.reduce((acc, s) => acc + s.take, 0);
    if (remaining > 0) {
      const byRemainder = [...shares].sort((a, b) => b.remainder - a.remainder);
      for (const item of byRemainder) {
        if (remaining <= 0) break;
        if (item.take < item.entry.pool.length) {
          item.take += 1;
          remaining -= 1;
        }
      }
    }

    const deterministic: T[] = [];
    for (const share of shares) {
      if (share.take <= 0) continue;
      deterministic.push(...share.entry.pool.slice(0, share.take));
    }
    return deterministic;
  }

  // Mode acak terstratifikasi & anti-duplikasi antar sesi
  const prepared = nonEmpty.map((entry) => {
    const orderedPool = orderTopicPoolForSelection(entry.pool, true, seenStats);
    const unseenCount = seenStats
      ? entry.pool.reduce(
          (acc, q) => acc + ((seenStats.seenCountById.get(q.id) ?? 0) === 0 ? 1 : 0),
          0
        )
      : entry.pool.length;
    const notLastSessionCount = seenStats
      ? entry.pool.reduce(
          (acc, q) => acc + (seenStats.lastSessionIds.has(q.id) ? 0 : 1),
          0
        )
      : entry.pool.length;

    return {
      topicId: entry.topicId,
      orderedPool,
      maxLen: orderedPool.length,
      unseenRatio: unseenCount / orderedPool.length,
      notLastRatio: notLastSessionCount / orderedPool.length,
      exactShare: (orderedPool.length / totalAvailable) * capped,
      take: 0,
      scaledExtra: 0,
      jitter: cryptoRandomFloat(),
    };
  });

  if (capped < prepared.length) {
    // Jika target soal lebih sedikit dari jumlah tipe soal terpilih, rotasi tipe berdasarkan kesegaran + acak
    const prioritized = [...prepared].sort((a, b) => {
      const scoreA =
        a.unseenRatio * 0.5 +
        (a.exactShare / capped) * 0.25 +
        a.notLastRatio * 0.15 +
        a.jitter * 0.4;
      const scoreB =
        b.unseenRatio * 0.5 +
        (b.exactShare / capped) * 0.25 +
        b.notLastRatio * 0.15 +
        b.jitter * 0.4;
      return scoreB - scoreA;
    });
    for (let i = 0; i < capped; i += 1) {
      const entry = prioritized[i];
      if (entry) entry.take = 1;
    }
  } else {
    // Jamin minimal 1 soal per tipe soal terpilih agar setiap percobaan drilling mencakup seluruh tipe
    for (const item of prepared) {
      item.take = 1;
    }

    let remaining = capped - prepared.length;
    if (remaining > 0) {
      const rawExtras = prepared.map((item) =>
        Math.min(Math.max(0, item.maxLen - 1), Math.max(0, item.exactShare - 1))
      );
      const sumRawExtras = rawExtras.reduce((acc, v) => acc + v, 0);

      prepared.forEach((item, idx) => {
        if (sumRawExtras > 0) {
          item.scaledExtra = ((rawExtras[idx] ?? 0) / sumRawExtras) * remaining;
        } else {
          const capacityCount = prepared.filter((p) => p.maxLen > 1).length;
          item.scaledExtra = item.maxLen > 1 && capacityCount > 0 ? remaining / capacityCount : 0;
        }
        const extraFloor = Math.min(item.maxLen - item.take, Math.floor(item.scaledExtra));
        item.take += extraFloor;
      });

      remaining = capped - prepared.reduce((acc, item) => acc + item.take, 0);
      while (remaining > 0) {
        const eligible = prepared
          .filter((item) => item.take < item.maxLen)
          .sort((a, b) => {
            const weightA =
              (a.exactShare - a.take) +
              a.unseenRatio * 0.35 +
              a.notLastRatio * 0.15 +
              cryptoRandomFloat() * 0.25;
            const weightB =
              (b.exactShare - b.take) +
              b.unseenRatio * 0.35 +
              b.notLastRatio * 0.15 +
              cryptoRandomFloat() * 0.25;
            return weightB - weightA;
          });

        if (eligible.length === 0) break;
        for (const item of eligible) {
          if (remaining <= 0) break;
          item.take += 1;
          remaining -= 1;
        }
      }
    }
  }

  const collected: T[] = [];
  for (const item of prepared) {
    if (item.take <= 0) continue;
    collected.push(...item.orderedPool.slice(0, item.take));
  }

  const finalShuffled = cryptoShuffle(collected);
  const firstItem = finalShuffled[0];
  if (
    finalShuffled.length >= 2 &&
    firstItem &&
    seenStats?.lastFirstQuestionId &&
    firstItem.id === seenStats.lastFirstQuestionId
  ) {
    const swapIdx = 1 + Math.floor(cryptoRandomFloat() * (finalShuffled.length - 1));
    finalShuffled[0] = finalShuffled[swapIdx]!;
    finalShuffled[swapIdx] = firstItem;
  }

  return finalShuffled;
}
