"use client";

import { useEffect, useState } from "react";
import { getAccountSource, readToken, type AccountSource } from "./session";

export interface SessionSnapshot {
  /** False on the server and on the first client render — nothing is known yet. */
  ready: boolean;
  authed: boolean;
  source: AccountSource | null;
  role: string | null;
  name: string | null;
  email: string | null;
}

const UNKNOWN: SessionSnapshot = { ready: false, authed: false, source: null, role: null, name: null, email: null };

function read(): SessionSnapshot {
  const token = readToken();
  if (!token) return { ready: true, authed: false, source: null, role: null, name: null, email: null };
  let user: { role?: string; name?: string; email?: string } | null = null;
  try {
    user = JSON.parse(localStorage.getItem("user") ?? "null");
  } catch {
    user = null;
  }
  return {
    ready: true,
    authed: true,
    source: getAccountSource(),
    role: user?.role ?? null,
    name: user?.name ?? null,
    email: user?.email ?? null,
  };
}

/**
 * The signed-in session as the page should render it.
 *
 * Read after mount, never during render: the server has no storage, and a first
 * client render that disagreed with the server's HTML would be a hydration
 * error. So the first paint is "not ready" everywhere, and the real session
 * arrives one effect later — the same moment the navigation always switched.
 */
export function useSession(): SessionSnapshot {
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(UNKNOWN);
  useEffect(() => {
    setSnapshot(read());
    const onStorage = () => setSnapshot(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return snapshot;
}
