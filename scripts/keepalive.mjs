#!/usr/bin/env node
/**
 * External Keep-Alive Pinger (5-minute default) for Instabox / container hosts.
 * Keeps deployed Backend (/api/v1/health), Candidate Portal, and Admin Portal awake.
 *
 * Examples:
 *   node scripts/keepalive.mjs --once --urls="https://api.example.com/api/v1/health,https://app.example.com"
 *   KEEPALIVE_BACKEND_URL=https://api.example.com node scripts/keepalive.mjs
 */

const FIVE_MINUTES_MS = 5 * 60 * 1000;

function parseArgs(argv) {
  const once = argv.includes('--once');
  let intervalMs = Number(process.env.KEEPALIVE_INTERVAL_MS || FIVE_MINUTES_MS);
  let urlsArg = '';

  for (const arg of argv) {
    if (arg.startsWith('--urls=')) {
      urlsArg = arg.slice('--urls='.length);
    } else if (arg.startsWith('--interval=')) {
      intervalMs = Number(arg.slice('--interval='.length));
    }
  }

  return {
    once,
    intervalMs: Number.isFinite(intervalMs) && intervalMs >= 30_000 ? intervalMs : FIVE_MINUTES_MS,
    urlsArg,
  };
}

function collectUrls(urlsArg) {
  const set = new Set();
  const addUrl = (raw, defaultPath = '') => {
    if (!raw || !raw.trim()) return;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
      if (defaultPath && (parsed.pathname === '' || parsed.pathname === '/')) {
        parsed.pathname = defaultPath;
      }
      set.add(parsed.toString());
    } catch {
      console.warn(`[keepalive] Skipping invalid URL: ${raw}`);
    }
  };

  const combined = urlsArg || process.env.KEEPALIVE_URLS || '';
  if (combined.trim()) {
    for (const part of combined.split(',')) {
      addUrl(part);
    }
  }

  addUrl(process.env.KEEPALIVE_BACKEND_URL, '/api/v1/health');
  addUrl(process.env.KEEPALIVE_CANDIDATE_URL);
  addUrl(process.env.KEEPALIVE_ADMIN_URL);
  return Array.from(set);
}

async function pingAll(urls) {
  const results = await Promise.all(
    urls.map(async (url) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      const startedAt = Date.now();
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { 'user-agent': 'placeprep-external-keepalive/1.0' },
          signal: controller.signal,
        });
        const ms = Date.now() - startedAt;
        console.log(
          `[${new Date().toISOString()}] ${res.ok ? 'OK' : 'WARN'} ${res.status} ${url} (${ms}ms)`
        );
        return res.ok;
      } catch (err) {
        const ms = Date.now() - startedAt;
        console.error(
          `[${new Date().toISOString()}] ERR ${url} (${ms}ms): ${err instanceof Error ? err.message : String(err)}`
        );
        return false;
      } finally {
        clearTimeout(timeout);
      }
    })
  );
  return results;
}

async function main() {
  const { once, intervalMs, urlsArg } = parseArgs(process.argv.slice(2));
  const urls = collectUrls(urlsArg);

  if (urls.length === 0) {
    console.log(
      '[keepalive] No target URLs configured (set KEEPALIVE_URLS or KEEPALIVE_BACKEND_URL). Skipping.'
    );
    return;
  }

  await pingAll(urls);
  if (once) return;

  console.log(`[keepalive] Scheduled every ${Math.round(intervalMs / 1000)}s for ${urls.length} target(s).`);
  setInterval(() => {
    void pingAll(urls);
  }, intervalMs);
}

main().catch((err) => {
  console.error('[keepalive] Fatal error:', err);
  process.exit(1);
});
