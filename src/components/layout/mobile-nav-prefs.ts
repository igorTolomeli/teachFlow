import {
  authorizedNavItems,
  defaultMobileNavIds,
  MOBILE_NAV_MAX_SHORTCUTS,
  type NavItemId,
} from "./navigation";

const STORAGE_PREFIX = "teachflow.mobile-nav.";
const DEFAULT_IDS = defaultMobileNavIds();
const listeners = new Set<() => void>();

let cacheUserId = "";
let cacheRaw = "";
let cacheIds: NavItemId[] = DEFAULT_IDS;

export function mobileNavStorageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export function sanitizeMobileNavIds(value: unknown): NavItemId[] {
  const allowed = new Set(authorizedNavItems().map((item) => item.id));
  if (!Array.isArray(value)) return DEFAULT_IDS;

  const ids: NavItemId[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !allowed.has(entry as NavItemId)) continue;
    const id = entry as NavItemId;
    if (ids.includes(id)) continue;
    ids.push(id);
    if (ids.length === MOBILE_NAV_MAX_SHORTCUTS) break;
  }

  return ids.length > 0 ? ids : DEFAULT_IDS;
}

function parseStored(raw: string | null): NavItemId[] {
  if (!raw) return DEFAULT_IDS;
  try {
    return sanitizeMobileNavIds(JSON.parse(raw) as unknown);
  } catch {
    return DEFAULT_IDS;
  }
}

export function readMobileNavIds(userId: string): NavItemId[] {
  if (typeof window === "undefined") return DEFAULT_IDS;
  return parseStored(window.localStorage.getItem(mobileNavStorageKey(userId)));
}

export function getMobileNavServerSnapshot(): NavItemId[] {
  return DEFAULT_IDS;
}

export function getMobileNavSnapshot(userId: string): NavItemId[] {
  if (typeof window === "undefined") return DEFAULT_IDS;
  const raw = window.localStorage.getItem(mobileNavStorageKey(userId)) ?? "";
  if (cacheUserId === userId && cacheRaw === raw) return cacheIds;
  cacheUserId = userId;
  cacheRaw = raw;
  cacheIds = parseStored(raw || null);
  return cacheIds;
}

export function subscribeMobileNav(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function writeMobileNavIds(userId: string, ids: readonly string[]) {
  if (typeof window === "undefined") return;
  const next = sanitizeMobileNavIds(ids);
  const raw = JSON.stringify(next);
  window.localStorage.setItem(mobileNavStorageKey(userId), raw);
  cacheUserId = userId;
  cacheRaw = raw;
  cacheIds = next;
  for (const listener of listeners) listener();
}
