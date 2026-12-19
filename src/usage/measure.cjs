const APP_ROOT = require('../core/root.cjs');
const fs = require('node:fs/promises'),
  p = require('node:path'),
  cp = require('node:child_process');
function codexResult(text) {
  let answer = '',
    error = '',
    tokens = 0;
  for (const line of text.split('\n')) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (e.type === 'turn.completed' && e.usage)
      tokens += e.usage.input_tokens + e.usage.output_tokens;
    if (e.type === 'item.completed' && e.item?.type === 'agent_message') answer = e.item.text;
    if (e.type === 'turn.failed') error = e.error?.message;
    if (e.type === 'error') error = e.message;
  }
  return { answer, error, tokens };
}
const seen = new Map();
async function sessions() {
  const now = new Date(),
    month = String(now.getMonth() + 1).padStart(2, '0');
  const dir = p.join(
    process.env.CODEX_HOME || p.join(require('os').homedir(), '.codex'),
    'sessions',
    String(now.getFullYear()),
    month,
  );
  let total = 0,
    cached = 0,
    count = 0;
  for (const name of (await fs.readdir(dir, { recursive: true })).filter((n) =>
    n.endsWith('.jsonl'),
  )) {
    const file = p.join(dir, name);
    try {
      const stat = await fs.stat(file);
      let row = seen.get(file);
      if (row?.stamp !== stat.mtimeMs) {
        const stream = require('node:fs').createReadStream(file);
        let usage;
        for await (const line of require('node:readline').createInterface({
          input: stream,
          crlfDelay: Infinity,
        })) {
          if (line.length > 64000 || !line.includes('"token_count"')) continue;
          try {
            const e = JSON.parse(line);
            if (
              e.type === 'event_msg' &&
              e.payload.type === 'token_count' &&
              e.payload.info?.total_token_usage
            )
              usage = e.payload.info.total_token_usage;
          } catch {}
        }
        row = { stamp: stat.mtimeMs, usage };
        seen.set(file, row);
      }
      if (row.usage) {
        total += row.usage.total_tokens;
        cached += row.usage.cached_input_tokens || 0;
        count++;
      }
    } catch {}
  }
  return { total, cached, count };
}
const pilot = () =>
  new Promise((resolve) =>
    cp.execFile(
      process.execPath,
      [p.join(APP_ROOT, 'providers', 'limits.mjs')],
      { timeout: 18000, windowsHide: true },
      (err, out) => {
        try {
          resolve(err ? null : JSON.parse(out));
        } catch {
          resolve(null);
        }
      },
    ),
  );
let probe,
  checked = 0;
function copilot(fresh = false) {
  if (!probe || Date.now() - checked > (fresh ? 5000 : 180000)) {
    checked = Date.now();
    probe = pilot();
  }
  return probe;
}
let pending,
  at = 0;
function limits() {
  if (!pending || Date.now() - at > 180000) {
    at = Date.now();
    pending = Promise.all([sessions().catch(() => null), copilot()]).then(([desktop, copilot]) => ({
      desktop,
      copilot,
      at,
    }));
  }
  return pending;
}
function invalidate() {
  pending = probe = null;
  checked = 0;
}
module.exports = { limits, codexResult, copilot, invalidate };
