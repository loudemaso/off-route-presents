// One limiter is shared by the entire batch, not multiplied per photo.
export function createLimiter(limit) {
  let active = 0;
  const waiting = [];
  function drain() {
    while (active < limit && waiting.length) {
      const { task, resolve, reject } = waiting.shift();
      active++;
      Promise.resolve().then(task).then(resolve, reject).finally(() => {
        active--;
        drain();
      });
    }
  }
  return (task) => new Promise((resolve, reject) => {
    waiting.push({ task, resolve, reject });
    drain();
  });
}

// Stop assigning work on failure, but settle all already-running work before
// exposing Retry. A retry must never race an earlier transfer of the same photo.
export async function runBounded(values, limit, task) {
  let next = 0, failure;
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (!failure && next < values.length) {
      const value = values[next++];
      try { await task(value, () => Boolean(failure)); }
      catch (error) { failure ||= error; }
    }
  }));
  if (failure) throw failure;
}

export async function transferChunks(item, request, slot, onProgress) {
  item.received ||= new Set();
  const count = Math.ceil(item.file.size / item.chunkSize);
  const report = () => onProgress([...item.received].reduce((bytes, index) =>
    bytes + Math.min(item.chunkSize, item.file.size - index * item.chunkSize), 0));
  report();
  await runBounded(Array.from({ length: count }, (_, i) => i)
    .filter((i) => !item.received.has(i)), 2, (index, stopped) => slot(async () => {
      if (stopped()) return;
      const offset = index * item.chunkSize;
      await request(`chunks/chunk?id=${item.session}&index=${index}`, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream" },
        body: item.file.slice(offset, offset + item.chunkSize),
      });
      item.received.add(index);
      report();
    }));
}
