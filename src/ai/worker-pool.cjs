// GPU work is serialized. A second, CPU-only lane is enabled on larger machines.
const os = require('node:os');
function lanes() {
  return os.availableParallelism() >= 8 &&
    os.totalmem() >= 23 * 2 ** 30 &&
    os.freemem() >= 9 * 2 ** 30
    ? 2
    : 1;
}
function create(capacity = lanes) {
  const queue = [],
    used = new Set();
  function pump() {
    while (queue.length && used.size < capacity()) {
      const lane = used.has(0) ? 1 : 0,
        item = queue.shift();
      item.signal.removeEventListener('abort', item.cancel);
      if (item.signal.aborted) {
        item.reject(item.signal.reason);
        continue;
      }
      used.add(lane);
      Promise.resolve()
        .then(() => item.run(lane))
        .then(item.resolve, item.reject)
        .finally(() => {
          used.delete(lane);
          pump();
        });
    }
  }
  function submit(run, signal) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const item = { run, resolve, reject, signal };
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
