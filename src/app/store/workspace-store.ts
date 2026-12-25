import { create } from "zustand";
import { getScopedStorageKey } from "@/app/lib/auth-scope";

const STORE_KEY = "sahabat_cpns_ui_state_v1";

interface PersistedUiState {
  activeAttemptId: string | null;
  lastAnalyticsAttemptId: string | null;
  bookmarkedMaterialIds: string[];
}

function readStateForKey(key: string): PersistedUiState {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return {
        activeAttemptId: null,
        lastAnalyticsAttemptId: null,
        bookmarkedMaterialIds: ["mat-twk-pancasila-01", "mat-tiu-silogisme-01"],
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedUiState>;
    return {
      activeAttemptId: parsed.activeAttemptId ?? null,
      lastAnalyticsAttemptId: parsed.lastAnalyticsAttemptId ?? null,
      bookmarkedMaterialIds: Array.isArray(parsed.bookmarkedMaterialIds)
        ? parsed.bookmarkedMaterialIds
        : ["mat-twk-pancasila-01", "mat-tiu-silogisme-01"],
    };
  } catch {
    return {
      activeAttemptId: null,
      lastAnalyticsAttemptId: null,
      bookmarkedMaterialIds: ["mat-twk-pancasila-01", "mat-tiu-silogisme-01"],
    };
  }
}

function persistState(state: PersistedUiState) {
  try {
    window.localStorage.setItem(getScopedStorageKey(STORE_KEY), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

interface WorkspaceStore extends PersistedUiState {
  setActiveAttemptId: (attemptId: string | null) => void;
  setLastAnalyticsAttemptId: (attemptId: string | null) => void;
  toggleBookmark: (materialId: string) => boolean;
  syncScopeFromSession: () => void;
  clearSessionTransientState: () => void;
}

const initial = readStateForKey(getScopedStorageKey(STORE_KEY));

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => ({
  activeAttemptId: initial.activeAttemptId,
  lastAnalyticsAttemptId: initial.lastAnalyticsAttemptId,
  bookmarkedMaterialIds: initial.bookmarkedMaterialIds,

  setActiveAttemptId: (activeAttemptId) => {
    set({ activeAttemptId });
    const curr = get();
    persistState({
      activeAttemptId,
      lastAnalyticsAttemptId: curr.lastAnalyticsAttemptId,
      bookmarkedMaterialIds: curr.bookmarkedMaterialIds,
    });
  },

  setLastAnalyticsAttemptId: (lastAnalyticsAttemptId) => {
    set({ lastAnalyticsAttemptId });
    const curr = get();
    persistState({
      activeAttemptId: curr.activeAttemptId,
      lastAnalyticsAttemptId,
      bookmarkedMaterialIds: curr.bookmarkedMaterialIds,
    });
  },

  toggleBookmark: (materialId) => {
    const curr = get();
    const exists = curr.bookmarkedMaterialIds.includes(materialId);
    const next = exists
      ? curr.bookmarkedMaterialIds.filter((id) => id !== materialId)
      : [...curr.bookmarkedMaterialIds, materialId];
    set({ bookmarkedMaterialIds: next });
    persistState({
      activeAttemptId: curr.activeAttemptId,
      lastAnalyticsAttemptId: curr.lastAnalyticsAttemptId,
      bookmarkedMaterialIds: next,
    });
    return !exists;
  },

  syncScopeFromSession: () => {
    const scoped = readStateForKey(getScopedStorageKey(STORE_KEY));
    set(scoped);
  },

  clearSessionTransientState: () => {
    set({
      activeAttemptId: null,
      lastAnalyticsAttemptId: null,
      bookmarkedMaterialIds: ["mat-twk-pancasila-01", "mat-tiu-silogisme-01"],
    });
  },
}));
