import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { isResetTime, isUtilization } from './limits.js';
import type { RateLimitInfo, RateLimitWindow } from './types.js';

const CACHE_DIR = join(homedir(), '.cache', 'cc-usage-cli');
const CACHE_FILE = join(CACHE_DIR, 'last-probe.json');
const TTL_MS = 60_000;
// Older entries cannot distinguish missing values from measured zeroes.
const CACHE_VERSION = 2;

interface CacheEntry {
  version: number;
  rateLimits: RateLimitInfo;
  rawHeaders: Record<string, string>;
  timestamp: number;
}

function validWindow(window: RateLimitWindow | undefined): boolean {
  return typeof window?.status === 'string'
    && (window.utilization === null || isUtilization(window.utilization))
    && (window.reset === null || isResetTime(window.reset));
}

export function readCache(): CacheEntry | null {
  try {
    const raw = readFileSync(CACHE_FILE, 'utf-8');
    const entry = JSON.parse(raw) as CacheEntry;
    if (entry.version !== CACHE_VERSION || !Number.isFinite(entry.timestamp)) return null;
    const age = Date.now() - entry.timestamp;
    if (age < 0 || age > TTL_MS) return null;
    const { rateLimits } = entry;
    if (!validWindow(rateLimits?.fiveHour) || !validWindow(rateLimits.sevenDay)) return null;
    if (rateLimits.reset !== null && !isResetTime(rateLimits.reset)) return null;
    if (rateLimits.fallbackPercentage !== null && !isUtilization(rateLimits.fallbackPercentage)) return null;
    rateLimits.cachedAt = entry.timestamp;
    return entry;
  } catch {
    return null;
  }
}

export function writeCache(rateLimits: RateLimitInfo, rawHeaders: Record<string, string>): void {
  try {
    mkdirSync(CACHE_DIR, { recursive: true });
    const entry: CacheEntry = { version: CACHE_VERSION, rateLimits, rawHeaders, timestamp: Date.now() };
    writeFileSync(CACHE_FILE, JSON.stringify(entry), 'utf-8');
  } catch {
    // Non-fatal
  }
}
