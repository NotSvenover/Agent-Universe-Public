// If Universe opens after the first Codex conversation, use its earliest matching
// account meter today. Only numeric quota data leaves this function.
const fs = require('node:fs'),
  path = require('node:path');
const { createInterface } = require('node:readline');
async function firstToday(
  week,
  at,
  start,
  home = process.env.CODEX_HOME || path.join(require('node:os').homedir(), '.codex'),
) {
  const entries = [],
    dir = path.join(home, 'sessions');
  // Cover conversations that started earlier and are still active today.
  for (const name of await fs.promises.readdir(dir, { recursive: true }).catch(() => [])) {
    if (!name.endsWith('.jsonl')) continue;
    const file = path.join(dir, name);
    const stat = await fs.promises.lstat(file).catch(() => null);
    if (stat?.isFile() && stat.mtimeMs >= start) entries.push({ file, bytes: stat.size });
  }
  let earliest,
    remaining = 96 * 1024 * 1024;
  for (const { file, bytes } of entries.sort((a, b) => a.bytes - b.bytes)) {
    if (remaining <= 0) break;
    if (!bytes) continue;
    const size = Math.min(bytes, remaining);
    remaining -= size;
    const stream = fs.createReadStream(file, { start: bytes - size, end: bytes - 1 });
    try {
      for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
        if (
          line.length > 64000 ||
          !line.includes('"token_count"') ||
          !line.includes('"rate_limits"')
        )
          continue;
        let row;
        try {
          row = JSON.parse(line);
        } catch {
          continue;
        }
        const time = Date.parse(row.timestamp),
          r = row.payload?.rate_limits;
        if (
          row.payload?.type !== 'token_count' ||
          r?.limit_id !== 'codex' ||
          !(time >= start && time < at)
        )
          continue;
        const w = [r.primary, r.secondary].find((x) => x?.window_minutes === week.minutes);
        if (
          !Number.isFinite(w?.resets_at) ||
          Math.abs(week.reset - w.resets_at * 1000) > 60000 ||
          !Number.isFinite(w.used_percent) ||
          w.used_percent < 0 ||
          w.used_percent > 100
        )
          continue;
        if (!earliest || time < earliest.at) earliest = { at: time, used: w.used_percent };
        break;
      }
    } catch {
    } finally {
      stream.destroy();
    }
  }
  return earliest;
}
module.exports = { firstToday };
