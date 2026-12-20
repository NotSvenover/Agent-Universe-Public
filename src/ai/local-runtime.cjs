const os = require('node:os'),
  path = require('node:path'),
  cp = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');
const workers = require('./worker-pool.cjs');
const GiB = 1024 ** 3;
function budget(total, free, cores, disk) {
  const pressure = disk != null && disk >= 90;
  const low = free < Math.max(3, Math.min(6, total * 0.15));
  return {
    capacity: !pressure && cores >= 8 && total >= 23 && free >= 11 ? 2 : 1,
    idle: low ? 0 : free < 8 ? 30000 : free < 16 ? 90000 : 180000,
    pressure,
    low,
  };
}
function sample() {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return Promise.resolve(null);
  const exe = path.join(
    process.env.SystemRoot,
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  const command =
    'Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk -Filter "Name=\'_Total\'" | Select-Object -ExpandProperty PercentIdleTime';
  return new Promise((resolve) =>
    cp.execFile(
      exe,
      ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, timeout: 3500 },
      (err, out) => {
        const idle = Number(out.trim());
        resolve(
          err || !out.trim() || !Number.isFinite(idle)
            ? null
            : Math.max(0, Math.min(100, 100 - idle)),
        );
      },
    ),
  );
}
function create({
  probe = sample,
  now = Date.now,
  resources = () => [os.totalmem() / GiB, os.freemem() / GiB, os.availableParallelism()],
  spawn = (cpu) =>
    cp.fork(
      path.join(require('../core/root.cjs'), 'providers/local.mjs'),
      ['--reuse', ...(cpu ? ['--cpu'] : [])],
      { execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true },
    ),
} = {}) {
  const cache = new Map();
  let disk = null,
    checked = -Infinity,
    pending,
    loads = 0,
    hits = 0;
  const policy = () => budget(...resources(), disk);
  const pool = workers.create(
    () => policy().capacity,
    (n) => cache.get(n)?.key,
  );
  function drop(w) {
    if (cache.get(w.lane) === w) cache.delete(w.lane);
    clearTimeout(w.timer);
    if (!w.child.killed) w.child.kill();
  }
  function trim() {
    const { idle, capacity } = policy();
    for (const w of cache.values())
      if (!w.busy && (w.lane >= capacity || !idle || now() - w.last >= idle)) drop(w);
  }
  async function refresh() {
    if (now() - checked < 15000) return;
    if (!pending)
      pending = Promise.resolve()
        .then(probe)
        .catch(() => null)
        .then((value) => {
          disk = value;
          checked = now();
          pending = null;
          trim();
        });
    await pending;
  }
  function invoke(lane, cpu, message, signal) {
    signal.throwIfAborted();
    let w = cache.get(lane);
    if (w && (w.key !== message.key || !w.child.connected)) {
      drop(w);
      w = null;
    }
    if (!w) {
      const child = spawn(cpu);
      w = { key: message.key, child, lane, busy: true };
      cache.set(lane, w);
      loads++;
      child.on('error', () => w.fail?.(Error('Lokaal model kon niet starten.')));
      child.once('exit', () => {
        clearTimeout(w.timer);
        if (cache.get(lane) === w) cache.delete(lane);
        w.fail?.(Error('Lokaal model gestopt tijdens het laden of antwoorden.'));
      });
    } else hits++;
    clearTimeout(w.timer);
    w.busy = true;
    return new Promise((resolve, reject) => {
      const done = (err, data) => {
        if (!w.busy) return;
        w.busy = false;
        w.fail = null;
        signal.removeEventListener('abort', cancel);
        w.child.removeListener('message', receive);
        if (err) {
          drop(w);
          reject(err);
          return;
        }
        w.last = now();
        w.timer = setInterval(trim, 5000);
        w.timer.unref();
        trim();
        resolve(data);
      };
      const cancel = () => done(signal.reason);
      const receive = (data) =>
        data?.output ? done(null, data) : done(Error('Leeg antwoord van lokaal model.'));
      w.fail = done;
      signal.addEventListener('abort', cancel, { once: true });
      w.child.once('message', receive);
      try {
        w.child.send(message, (err) => {
          if (err) done(err);
        });
      } catch (e) {
        done(e);
      }
    });
  }
  async function submit(key, signal, run) {
    signal.throwIfAborted();
    await refresh();
    return pool.submit(
      async (lane) => {
        await refresh();
        signal.throwIfAborted();
        const state = policy();
        if (cache.has(lane) && cache.get(lane).key !== key) drop(cache.get(lane));
        if (state.low || state.pressure) trim();
        if (state.pressure && cache.get(lane)?.key !== key) await sleep(2500, null, { signal });

        return run(lane, policy());
      },
      signal,
      key,
    );
  }
  return {
    stats: () => ({
      ...pool.stats(),
      automatic: true,
      loads,
      hits,
      resident: cache.size,
      disk: now() - checked < 30000 ? disk : null,
      idleSeconds: policy().idle / 1000,
    }),
    ollama: (key, signal, fn) =>
      submit('ollama:' + key, signal, (_, state) => fn(state.idle ? state.idle / 1000 + 's' : 0)),
    generate: (message, signal) =>
      submit(message.key, signal, async (lane) => {
        try {
          return await invoke(lane, lane !== 0, message, signal);
        } catch (e) {
          signal.throwIfAborted();
          if (lane !== 0 || policy().low || policy().pressure) throw e;
          return invoke(lane, true, message, signal);
        }
      }),
    trim,
    close: () => {
      for (const w of cache.values()) drop(w);
    },
  };
}
module.exports = { budget, create };
