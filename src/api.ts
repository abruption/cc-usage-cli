import type { RateLimitInfo, RateLimitWindow } from './types.js';
import { readCredentials } from './credentials.js';
import { isResetTime, isUtilization } from './limits.js';

const API_URL = 'https://api.anthropic.com/v1/messages';

export function hasRateLimitHeaders(headers: Record<string, string>): boolean {
  const status = headers?.['anthropic-ratelimit-unified-status'];
  return typeof status === 'string' && status.trim() !== '';
}

// Cheapest possible probe: alias (no date suffix — immune to model deprecation)
const PROBE_BODY = JSON.stringify({
  model: 'claude-haiku-4-5',
  max_tokens: 1,
  messages: [{ role: 'user', content: 'hi' }],
});

function parseUtilization(value: string): number | null {
  const decimal = /^(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.exec(value);
  if (!decimal) return null;
  const ratio = Number(value);
  // A nonzero significand that underflows to zero is not a measured 0%.
  if (ratio === 0 && /[1-9]/.test(decimal[1])) return null;
  return isUtilization(ratio) ? ratio : null;
}

function parseReset(value: string): number | null {
  const epoch = Number(value);
  return /^\d+$/.test(value) && isResetTime(epoch) ? epoch : null;
}

/**
 * Make a minimal API call and extract rate-limit headers.
 *
 * `anthropic-beta: oauth-2025-04-20` is required — without it the
 * rate-limit headers are not included (verified empirically).
 */
export async function probeRateLimits(): Promise<{
  rateLimits: RateLimitInfo;
  rawHeaders: Record<string, string>;
}> {
  const creds = readCredentials();
  const oauth = creds.claudeAiOauth;

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${oauth.accessToken}`,
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'oauth-2025-04-20',
    },
    body: PROBE_BODY,
  });

  const rawHeaders: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    if (key.startsWith('anthropic-ratelimit-')) {
      rawHeaders[key] = value;
    }
  });

  await res.text();

  if (!hasRateLimitHeaders(rawHeaders)) {
    if (res.status === 401) {
      throw new Error(
        `Authentication failed (HTTP 401).\n` +
        `Your access token may have expired — run Claude Code to auto-refresh.`
      );
    }
    throw new Error(
      `No rate-limit headers in response (HTTP ${res.status}).\n` +
      `Ensure you have an active Claude Code subscription.`
    );
  }

  const h = (name: string) => rawHeaders[`anthropic-ratelimit-unified-${name}`] ?? '';
  const readWindow = (name: '5h' | '7d'): RateLimitWindow => ({
    status: h(`${name}-status`) || 'unknown',
    utilization: parseUtilization(h(`${name}-utilization`)),
    reset: parseReset(h(`${name}-reset`)),
  });

  const rateLimits: RateLimitInfo = {
    status: h('status'),
    fiveHour: readWindow('5h'),
    sevenDay: readWindow('7d'),
    representativeClaim: h('representative-claim'),
    fallback: h('fallback'),
    fallbackPercentage: parseUtilization(h('fallback-percentage')),
    overageStatus: h('overage-status'),
    overageDisabledReason: h('overage-disabled-reason'),
    reset: parseReset(h('reset')),
    subscriptionType: oauth.subscriptionType,
    rateLimitTier: oauth.rateLimitTier,
    source: 'api',
  };

  return { rateLimits, rawHeaders };
}
