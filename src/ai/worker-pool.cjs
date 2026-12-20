// GPU work is serialized. A second, CPU-only lane is enabled on larger machines.
const os = require('node:os');
function lanes() {
  return os.availableParallelism() >= 8 &&
    os.totalmem() >= 23 * 2 ** 30 &&
    os.freemem() >= 9 * 2 ** 30
    ? 2
    : 1;
}
function create(capacity = lanes, warm = () => null) {
  const queue = [],
    used = new Map();
  let streak = 0;
  function pump() {
    while (queue.length && used.size < capacity()) {
      const free = [0, 1].filter((n) => !used.has(n));
      const first = queue.findIndex((item) => !item.key || ![...used.values()].includes(item.key));
      if (first < 0) return;
      const hit =
        streak >= 2
          ? -1
          : queue.findIndex(
              (item) =>
                item.key &&
                ![...used.values()].includes(item.key) &&
                free.some((n) => warm(n) === item.key),
            );
      const index = hit < 0 ? first : hit;
      streak = index === first ? 0 : streak + 1;
      const item = queue.splice(index, 1)[0];
      const lane = free.find((n) => item.key && warm(n) === item.key) ?? free[0];
      item.signal.removeEventListener('abort', item.cancel);
      if (item.signal.aborted) {
        item.reject(item.signal.reason);
        continue;
      }
      used.set(lane, item.key);
      Promise.resolve()
        .then(() => item.run(lane))
        .then(item.resolve, item.reject)
        .finally(() => {
          used.delete(lane);
          pump();
        });
    }
  }
  function submit(run, signal, key) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const item = { run, resolve, reject, signal, key };
      item.cancel = () => {
        const pos = queue.indexOf(item);
        if (pos >= 0) queue.splice(pos, 1);
        reject(signal.reason);
        pump();
      };
      queue.push(item);
      signal.addEventListener('abort', item.cancel, { once: true });
      pump();
    });
  }
  return {
    submit,
    stats: () => ({ running: used.size, waiting: queue.length, capacity: capacity() }),
  };
}
module.exports = { create, lanes };
