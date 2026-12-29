/**
 * First-time hint queue (30 Dec 2026).
 *
 * Pure, framework-free core behind <FirstTimeHint> / useFirstTimeHint:
 * a FIFO queue so only ONE hint banner is ever on screen, plus the
 * localStorage key scheme for "seen" persistence. Kept separate from
 * the React component so the queue rules are unit-testable in Node.
 */

export const HINT_SEEN_PREFIX = "app_hint_seen:";

export function hintSeenKey(hintKey: string): string {
  return `${HINT_SEEN_PREFIX}${hintKey}`;
}

export interface HintQueue {
  /** Add a hint to the back of the queue. Returns false if already queued/active. */
  enqueue: (hintKey: string) => boolean;
  /** Remove a hint wherever it is. Returns the new active hint, if any. */
  remove: (hintKey: string) => string | null;
  /** The hint allowed on screen right now (front of the queue). */
  active: () => string | null;
  /** Snapshot of queued keys, front first. */
  keys: () => string[];
}

export function createHintQueue(): HintQueue {
  const queue: string[] = [];
  return {
    enqueue(hintKey) {
      if (queue.includes(hintKey)) return false;
      queue.push(hintKey);
      return true;
    },
    remove(hintKey) {
      const i = queue.indexOf(hintKey);
      if (i >= 0) queue.splice(i, 1);
      return queue[0] ?? null;
    },
    active() {
      return queue[0] ?? null;
    },
    keys() {
      return [...queue];
    },
  };
}

/** Shared singleton: every hint in the app queues through this one. */
export const hintQueue = createHintQueue();

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeHints(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyHints() {
  listeners.forEach((l) => l());
}

export function enqueueHint(hintKey: string): boolean {
  const added = hintQueue.enqueue(hintKey);
  if (added) notifyHints();
  return added;
}

export function dequeueHint(hintKey: string): void {
  const before = hintQueue.active();
  hintQueue.remove(hintKey);
  if (hintQueue.active() !== before || before === hintKey) notifyHints();
}

export function activeHint(): string | null {
  return hintQueue.active();
}
