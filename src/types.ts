/** Claude Code OAuth credentials file structure (~/.claude/.credentials.json) */
export interface CredentialsFile {
  claudeAiOauth: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    refreshTokenExpiresAt: number;
    scopes: string[];
    subscriptionType: string;
    rateLimitTier: string;
  };
}

export interface RateLimitWindow {
  status: string;
  utilization: number | null;
  reset: number | null;
}

/** Parsed usage from API headers or the statusline fallback. */
export interface RateLimitInfo {
  status: string;
  fiveHour: RateLimitWindow;
  sevenDay: RateLimitWindow;
  representativeClaim: string;
  fallback: string;
  fallbackPercentage: number | null;
  overageStatus: string;
  overageDisabledReason: string;
  reset: number | null;
  subscriptionType: string;
  rateLimitTier: string;
  cachedAt?: number;
  source?: 'api' | 'statusline-fallback';
}

/** CLI options */
export interface CliOptions {
  json: boolean;
  raw: boolean;
  watch: number | false;
  fresh: boolean;
  version: boolean;
  help: boolean;
}
