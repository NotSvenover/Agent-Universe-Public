const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

function recycled(pid, written) {
  // A Windows PID can be reused even within a single boot. Never end the process.
  if (process.platform !== 'win32') return false;
  try {
    const started = execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `$p = Get-Process -Id ${pid} -ErrorAction Stop; if ($p.StartTime) { ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds() }`,
      ],
      { windowsHide: true, timeout: 4000, encoding: 'utf8' },
    );
    return Number(started.trim()) > written + 2000;
  } catch {
    return false;
  }
}

function checkLock(
  file,
  boot = Date.now() - os.uptime() * 1000,
  probe = process.kill,
  reused = recycled,
) {
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (!stat) return;
  const { pid } = JSON.parse(fs.readFileSync(file));
  if (!Number.isSafeInteger(pid) || pid <= 0) throw Error('Controleer de appstatus');
  if (stat.mtimeMs >= boot - 5000) {
    let alive = true;
    try {
      probe(pid, 0);
    } catch (e) {
      if (e.code === 'ESRCH') alive = false;
      else if (e.code !== 'EPERM') throw e;
    }
    if (alive && !reused(pid, stat.mtimeMs)) throw Error('Desktopapp is al actief');
  }
  const current = fs.statSync(file, { throwIfNoEntry: false });
  if (!current) return;
  if (current.ino !== stat.ino || current.mtimeMs !== stat.mtimeMs)
    throw Error('Appstatus veranderd');
  fs.unlinkSync(file);
}

module.exports = checkLock;
