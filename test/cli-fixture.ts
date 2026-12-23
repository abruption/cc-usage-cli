// Preloaded only in the test CLI process. Keep the real cache, parsers and output.
import childProcess from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mock } from 'node:test';

let headers = process.env.TEST_API_HEADERS;
const capture = process.env.TEST_STATUSLINE;
const home = homedir();
const calls: string[] = [];
const trace = process.env.TEST_CLI_TRACE;
if (trace) process.on('exit', () => fs.writeFileSync(trace, JSON.stringify(calls)));

if (process.env.TEST_RECOVERY_HEADERS) {
  // Advance three watch polls, including a millisecond of scheduling overhead.
  let now = Date.now();
  let polls = 0;
  mock.method(Date, 'now', () => now);
  mock.method(globalThis, 'setTimeout', (resume: () => void, delay: number) => {
    if (++polls === 3) return; // No pending timer keeps the test process alive.
    now += delay + 1;
    if (polls === 2) headers = process.env.TEST_RECOVERY_HEADERS;
    setImmediate(resume);
  });
}

const readFile = fs.readFileSync;
mock.method(fs, 'readFileSync', (...args: Parameters<typeof readFile>) => {
  if (headers && args[0] === join(home, '.claude', '.credentials.json')) {
    const expiresAt = process.env.TEST_TOKEN_EXPIRED ? 1 : undefined;
    return JSON.stringify({ claudeAiOauth: { accessToken: 'fixture', rateLimitTier: 'test', expiresAt } });
  }
  return readFile(...args);
});
globalThis.fetch = async () => {
  calls.push('api');
  if (!headers) throw new Error('Unexpected API request');
  return new Response('', { headers: JSON.parse(headers) });
};

mock.method(childProcess, 'execFileSync', (file: string) => {
  if (file === 'which' || file === 'where') return 'test-claude';
  calls.push('capture');
  if (file !== 'test-claude' || !capture) throw new Error('Unexpected statusline capture');
  fs.writeFileSync(join(home, '.cache', 'cc-usage-cli', 'statusline-capture.json'), capture);
  return '';
});
syncBuiltinESMExports();
