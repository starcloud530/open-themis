"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GROUPS, type GroupId } from "./types";

type GroupContextValue = {
  groupId: GroupId;
  setGroupId: (id: GroupId) => void;
  groupLabel: string;
};

const GroupContext = createContext<GroupContextValue | null>(null);

const STORAGE_KEY = "themis-group-id";

export function GroupProvider({ children }: { children: ReactNode }) {
  const [groupId, setGroupIdState] = useState<GroupId>("G-themis");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as GroupId | null;
    if (saved && GROUPS.some((g) => g.id === saved)) {
      setGroupIdState(saved);
    }
  }, []);

  const setGroupId = (id: GroupId) => {
    setGroupIdState(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const groupLabel = GROUPS.find((g) => g.id === groupId)?.label ?? groupId;

  return (
    <GroupContext.Provider value={{ groupId, setGroupId, groupLabel }}>
      {children}
    </GroupContext.Provider>
  );
}

export function useGroup() {
  const ctx = useContext(GroupContext);
  if (!ctx) throw new Error("useGroup must be used within GroupProvider");
  return ctx;
}
