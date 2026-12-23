import { describe, it, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDashboard, renderRaw } from '../src/render.js';
import type { RateLimitInfo } from '../src/types.js';

const MOCK_HEADERS: Record<string, string> = {
  'anthropic-ratelimit-unified-status': 'allowed',
  'anthropic-ratelimit-unified-5h-status': 'allowed',
  'anthropic-ratelimit-unified-5h-reset': '1788511800',
  'anthropic-ratelimit-unified-5h-utilization': '0.67',
  'anthropic-ratelimit-unified-7d-status': 'allowed',
  'anthropic-ratelimit-unified-7d-reset': '1788541200',
  'anthropic-ratelimit-unified-7d-utilization': '0.51',
  'anthropic-ratelimit-unified-representative-claim': 'five_hour',
  'anthropic-ratelimit-unified-fallback-percentage': '0.5',
  'anthropic-ratelimit-unified-fallback': 'available',
  'anthropic-ratelimit-unified-reset': '1788511800',
  'anthropic-ratelimit-unified-overage-disabled-reason': 'org_level_disabled',
  'anthropic-ratelimit-unified-overage-status': 'rejected',
};

function makeMockInfo(overrides: Partial<RateLimitInfo> = {}): RateLimitInfo {
  return {
    status: 'allowed',
    fiveHour: { status: 'allowed', utilization: 0.67, reset: Math.floor(Date.now() / 1000) + 7980 },
    sevenDay: { status: 'allowed', utilization: 0.51, reset: Math.floor(Date.now() / 1000) + 266400 },
    representativeClaim: 'five_hour',
    fallback: 'available',
    fallbackPercentage: 0.5,
    overageStatus: 'rejected',
    overageDisabledReason: 'org_level_disabled',
    reset: Math.floor(Date.now() / 1000) + 7980,
    subscriptionType: 'max',
    rateLimitTier: 'default_claude_max_20x',
    ...overrides,
  };
}

describe('renderDashboard', () => {
  it('should include 5-Hour and 7-Day labels', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('5-Hour'));
    assert.ok(out.includes('7-Day'));
  });

  it('should show utilization percentages', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('67%'));
    assert.ok(out.includes('51%'));
  });

  it('should display status', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('allowed'));
  });

  it('should clean tier name', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('claude_max_20x'));
    assert.ok(!out.includes('default_claude_max_20x'));
  });

  it('should show reset countdown', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('resets:'));
  });

  it('should show fallback info', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(out.includes('Fallback'));
    assert.ok(out.includes('50%'));
  });

  it('should show cache age when cachedAt set', () => {
    const info = makeMockInfo({ cachedAt: Date.now() - 12000 });
    const out = renderDashboard(info);
    assert.ok(out.includes('Cached'));
  });

  it('should not show cache note for fresh data', () => {
    const out = renderDashboard(makeMockInfo());
    assert.ok(!out.includes('Cached'));
  });

  it('should handle 0% utilization', () => {
    const info = makeMockInfo({
      fiveHour: { status: 'allowed', utilization: 0, reset: 0 },
      sevenDay: { status: 'allowed', utilization: 0, reset: 0 },
    });
    const out = renderDashboard(info);
    assert.ok(out.includes('  0%'));
  });

  it('should handle 100% utilization', () => {
    const info = makeMockInfo({
      fiveHour: { status: 'limited', utilization: 1.0, reset: Math.floor(Date.now() / 1000) + 60 },
    });
    const out = renderDashboard(info);
    assert.ok(out.includes('100%'));
  });
});

describe('renderDashboard source indicator', () => {
  it('should show API probe note for api source', () => {
    const info = makeMockInfo({ source: 'api' });
    const out = renderDashboard(info);
    assert.ok(out.includes('Haiku probe'));
    const footer = out.split('\n').pop()!;
    assert.ok(footer.includes('free'), 'footer should show free');
    assert.ok(!footer.includes('⚠️ Fallback'), 'footer should not show fallback warning');
  });

  it('should show Fallback note for statusline-fallback source', () => {
    const info = makeMockInfo({ source: 'statusline-fallback' });
    const out = renderDashboard(info);
    const footer = out.split('\n').pop()!;
    assert.ok(footer.includes('Fallback'), 'footer should show Fallback');
    assert.ok(footer.includes('free'), 'footer should show free');
  });
});

describe('renderRaw', () => {
  it('should output all headers sorted alphabetically', () => {
    const out = renderRaw(MOCK_HEADERS);
    const lines = out.split('\n');
    assert.equal(lines.length, Object.keys(MOCK_HEADERS).length);
    const keys = lines.map(l => l.split(':')[0]!);
    const sorted = [...keys].sort();
    assert.deepEqual(keys, sorted);
  });

  it('should include key: value format', () => {
    const out = renderRaw(MOCK_HEADERS);
    assert.ok(out.includes('anthropic-ratelimit-unified-status: allowed'));
    assert.ok(out.includes('anthropic-ratelimit-unified-5h-utilization: 0.67'));
  });
});

interface CliInputs {
  headers?: Record<string, string>;
  recoveryHeaders?: Record<string, string>;
  expired?: boolean;
  capture?: object;
}

function isolatedCli(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'cc-usage-cli-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.claude'));
  const fixture = new URL('./cli-fixture.js', import.meta.url).href;
  const cli = fileURLToPath(new URL('../src/main.js', import.meta.url));
  const trace = join(home, 'calls.json');
  return (args: string[], inputs: CliInputs = {}) => {
    const result = spawnSync(process.execPath, ['--import', fixture, cli, ...args], {
      encoding: 'utf8', timeout: 10_000, cwd: home,
      env: {
        ...process.env, HOME: home, USERPROFILE: home,
        TEST_CLI_TRACE: trace,
        TEST_API_HEADERS: JSON.stringify(inputs.headers),
        TEST_RECOVERY_HEADERS: JSON.stringify(inputs.recoveryHeaders),
        TEST_TOKEN_EXPIRED: inputs.expired ? '1' : undefined,
        TEST_STATUSLINE: JSON.stringify(inputs.capture),
      },
    });
    assert.ifError(result.error);
    const calls = JSON.parse(readFileSync(trace, 'utf8')) as string[];
    return { ...result, calls };
  };
}

describe('--raw', () => {
  const capture = { five_hour: { used_percentage: 0 }, seven_day: { used_percentage: 41 } };

  it('reports missing headers and preserves the cached usage for other modes', t => {
    const run = isolatedCli(t);
    const fresh = run(['--fresh', '--raw'], { capture });
    const original = run(['--json']);
    assert.equal(original.status, 0, original.stderr);
    const { cachedAt } = JSON.parse(original.stdout);
    assert.ok(cachedAt);
    const cached = run(['--raw']);
    const failedProbe = run(['--raw'], { headers: {} });
    const expired = run(['--raw'], { headers: MOCK_HEADERS, expired: true });
    for (const result of [fresh, cached, failedProbe, expired]) {
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Raw headers unavailable.*statusline fallback/);
    }
    assert.match(failedProbe.stderr, /Primary probe failed/);
    assert.doesNotMatch(failedProbe.stderr, /Falling back to statusline capture/);
    assert.match(expired.stderr, /Token expired/);
    assert.deepEqual(fresh.calls, ['capture']);
    assert.deepEqual(cached.calls, []);
    assert.deepEqual(failedProbe.calls, ['api']);
    assert.deepEqual(expired.calls, []);
    for (const args of [['--json'], ['--json', '--raw']]) {
      const result = run(args, { headers: MOCK_HEADERS });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(result.calls, []);
      const info = JSON.parse(result.stdout);
      assert.equal(info.source, 'statusline-fallback');
      assert.equal(info.sevenDay.utilization, 0.41);
      assert.equal(info.cachedAt, cachedAt);
    }
    const dashboard = run([]);
    assert.equal(dashboard.status, 0, dashboard.stderr);
    assert.match(dashboard.stdout, /41%/);
    assert.match(dashboard.stdout, /Cached .*Fallback/);
  });

  it('retries the API within the fallback TTL and reuses the recovered headers', t => {
    const run = isolatedCli(t);
    assert.equal(run(['--json'], { capture }).status, 0);
    const recovered = run(['--raw'], { headers: MOCK_HEADERS });
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.deepEqual(recovered.calls, ['api']);
    assert.equal(recovered.stdout, renderRaw(MOCK_HEADERS) + '\n');
    const cached = run(['--raw'], { headers: { 'anthropic-ratelimit-unified-status': 'limited' } });
    assert.equal(cached.status, 0, cached.stderr);
    assert.deepEqual(cached.calls, []);
    assert.equal(cached.stdout, recovered.stdout);
  });

  it('keeps the original capture error when a fresh fallback fails', t => {
    const run = isolatedCli(t);
    assert.equal(run(['--json'], { capture }).status, 0);
    const result = run(['--fresh', '--raw']);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Unexpected statusline capture/);
    assert.doesNotMatch(result.stderr, /Raw headers unavailable/);
  });

  it('keeps watching through header failures and recaptures only after expiry', t => {
    const inputs = { capture, recoveryHeaders: MOCK_HEADERS };
    const quick = isolatedCli(t)(['--watch', '7', '--raw'], inputs);
    const standard = isolatedCli(t)(['--watch', '--raw'], inputs);
    for (const result of [quick, standard]) {
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stderr.match(/Raw headers unavailable/g)?.length, 2);
      assert.ok(result.stdout.startsWith(renderRaw(MOCK_HEADERS)));
    }
    assert.deepEqual(quick.calls, ['capture', 'api']);
    assert.deepEqual(standard.calls, ['capture', 'capture', 'api']);

    const json = isolatedCli(t)(['--watch', '7', '--json', '--raw'], inputs);
    assert.equal(json.status, 0, json.stderr);
    assert.equal(json.stderr, '');
    assert.equal(json.stdout.match(/"source": "statusline-fallback"/g)?.length, 2);
    assert.match(json.stdout, /"source": "api"/);
  });
});
