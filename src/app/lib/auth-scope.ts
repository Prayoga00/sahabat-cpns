import type { UserProfileRecord } from "@/types/domain";

type UnauthorizedListener = () => void;

let activeScopeUser: UserProfileRecord | null = null;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function getActiveScopeUser(): UserProfileRecord | null {
  return activeScopeUser;
}

export function setActiveScopeUser(user: UserProfileRecord | null): void {
  activeScopeUser = user ? { ...user } : null;
}

export function getScopedStorageKey(baseKey: string): string {
  if (!activeScopeUser?.id) return baseKey;
  return `${baseKey}:${activeScopeUser.id}`;
}

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function resetAuthScopeForTests(): void {
  activeScopeUser = null;
  unauthorizedListeners.clear();
}
