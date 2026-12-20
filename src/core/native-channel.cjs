// Private parent/child channel. The desktop worker never opens a listening socket.
const { Readable } = require('node:stream');
const { EventEmitter } = require('node:events');
async function dispatch(handler, url, request) {
  const { path, method, headers = {}, body } = request;
  if (
    !['GET', 'POST'].includes(method) ||
    !(path === url.pathname || path.startsWith(url.pathname + '/')) ||
    /[?#\\]/.test(path)
  )
    throw Error('Ongeldige app-aanvraag');
  const req = Readable.from(body?.length ? [body] : []);
  req.url = path;
  req.method = method;
  req.headers = { host: url.host, origin: url.origin };
  for (const k of ['content-type', 'if-none-match', 'x-library-version', 'x-project', 'x-filename'])
    if (headers[k]) req.headers[k] = headers[k];
  req.headers['content-length'] = String(body?.length || 0);
  const res = new EventEmitter();
  const response = { status: 200, headers: {} };
  res.setHeader = (k, v) => {
    response.headers[k.toLowerCase()] = String(v);
  };
  res.end = (value) => {
    if (res.writableEnded) return;
    res.writableEnded = res.writableFinished = true;
    response.status = res.statusCode || 200;
    response.body = Buffer.from(value || '');
    res.emit('finish');
    res.emit('close');
  };
  await handler(req, res);
  if (!res.writableEnded) throw Error('Geen antwoord ontvangen');
  return response;
}
function serve(handler, url, busy) {
  process.on('disconnect', () => process.exit());
  process.on('message', async (message) => {
    const { id } = message;
    try {
      if (typeof message.body === 'string') message.body = Buffer.from(message.body, 'base64');
      const reply = message.check ? { busy: busy() } : await dispatch(handler, url, message);
      if (reply.body) reply.body = reply.body.toString('base64');
      if (process.connected) process.send({ id, reply });
    } catch {
      if (process.connected) process.send({ id, error: true });
    }
  });
  process.send({ ready: true });
}
module.exports = { dispatch, serve };
