"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { listGroups } from "./api";
import { DEFAULT_GROUPS, type GroupId, type GroupSummary } from "./types";

type GroupContextValue = {
  groupId: GroupId;
  setGroupId: (id: GroupId) => void;
  groupLabel: string;
  groups: GroupSummary[];
  groupsLoading: boolean;
};

const GroupContext = createContext<GroupContextValue | null>(null);

const STORAGE_KEY = "themis-group-id";
const FALLBACK_GROUP_ID: GroupId = "G-themis";

function pickInitialGroupId(groups: GroupSummary[], saved: string | null): GroupId {
  const ids = new Set(groups.map((g) => g.id));
  if (saved && ids.has(saved)) return saved;
  if (ids.has(FALLBACK_GROUP_ID)) return FALLBACK_GROUP_ID;
  return groups[0]?.id ?? FALLBACK_GROUP_ID;
}

export function GroupProvider({ children }: { children: ReactNode }) {
  const [groups, setGroups] = useState<GroupSummary[]>(DEFAULT_GROUPS);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupId, setGroupIdState] = useState<GroupId>(FALLBACK_GROUP_ID);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const fetched = await listGroups();
        if (cancelled) return;
        const next = fetched.length > 0 ? fetched : DEFAULT_GROUPS;
        setGroups(next);
        const saved = localStorage.getItem(STORAGE_KEY);
        setGroupIdState(pickInitialGroupId(next, saved));
      } catch {
        if (!cancelled) setGroups(DEFAULT_GROUPS);
      } finally {
        if (!cancelled) setGroupsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setGroupId = (id: GroupId) => {
    setGroupIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const groupLabel = groups.find((g) => g.id === groupId)?.label ?? groupId;

  return (
    <GroupContext.Provider value={{ groupId, setGroupId, groupLabel, groups, groupsLoading }}>
      {children}
    </GroupContext.Provider>
  );
}

export function useGroup() {
  const ctx = useContext(GroupContext);
  if (!ctx) throw new Error("useGroup must be used within GroupProvider");
  return ctx;
}
