const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createInterface } = require('node:readline');

// Lees het pad van Roblox zelf. Voer de inhoud van het .bat-bestand niet uit.
async function launcher() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA)
    throw Error('Deze koppeling gebruikt Roblox Studio voor Windows.');
  const home = path.join(process.env.LOCALAPPDATA, 'Roblox');
  const bat = path.join(home, 'mcp.bat');
  if (!fs.existsSync(bat)) throw Error('Open Roblox Studio, schakel MCP in en probeer opnieuw.');
  const source = fs.readFileSync(bat, 'utf8');
  const file = [...source.matchAll(/if exist "([^"]+StudioMCP\.exe)"/gi)]
    .map((m) => m[1])
    .find(
      (f) =>
        /^version-[0-9a-f]+\\StudioMCP\.exe$/i.test(
          path.relative(path.join(home, 'Versions'), f),
        ) && fs.existsSync(f),
    );
  if (!file) throw Error('StudioMCP.exe ontbreekt. Werk Studio bij en controleer MCP.');
  const exe = fs.realpathSync(file);
  const shell = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const command =
    "$s=Get-AuthenticodeSignature -LiteralPath $env:UV_CHECK_STUDIO; if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch '^CN=Roblox Corporation(,|$)'){exit 1}";
  try {
    await promisify(execFile)(shell, ['-NoProfile', '-NonInteractive', '-Command', command], {
      windowsHide: true,
      env: {
        ...process.env,
        PSModulePath: path.join(path.dirname(shell), 'Modules'),
        UV_CHECK_STUDIO: exe,
      },
      timeout: 15000,
    });
  } catch {
    throw Error('De digitale handtekening van Roblox kon niet worden bevestigd.');
  }
  return exe;
}
async function connect() {
  const file = await launcher();
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/TOKEN|SECRET|KEY|PASSWORD|ANTHROPIC|OPENAI_|CLAUDE_|CODEX_/i.test(name),
    ),
  );
  const child = spawn(file, [], { windowsHide: true, env, stdio: ['pipe', 'pipe', 'ignore'] });
  const waiting = new Map();
  let seq = 0,
    ended = false;
  function close() {
    if (ended) return;
    ended = true;
    for (const entry of waiting.values()) {
      clearTimeout(entry.timer);
      entry.reject(Error('Verbinding gestopt. Controleer Studio vóór een nieuwe poging.'));
    }
    waiting.clear();
    child.stdin.end();
    const fallback = setTimeout(() => {
      if (child.exitCode === null) child.kill();
    }, 2000);
    fallback.unref();
  }
  child.once('error', close);
  child.once('exit', close);
  child.stdin.on('error', close);
  function send(data) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...data }) + '\n');
  }
  createInterface({ input: child.stdout }).on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.method && msg.id != null) {
      send(
        msg.method === 'ping'
          ? { id: msg.id, result: {} }
          : { id: msg.id, error: { code: -32601, message: 'Unsupported' } },
      );
      return;
    }
    const task = waiting.get(msg.id);
    if (!task) return;
    waiting.delete(msg.id);
    clearTimeout(task.timer);
    if (msg.error) task.reject(Error('Studio weigert de stap. Controleer machtigingen en invoer.'));
    else task.resolve(msg.result);
  });
  function request(method, params = {}) {
    if (ended) return Promise.reject(Error('Verbind opnieuw met Studio.'));
    return new Promise((resolve, reject) => {
      const id = ++seq,
        timer = setTimeout(close, method === 'tools/call' ? 90000 : 16000);
      waiting.set(id, { resolve, reject, timer });
      send({ method, id, params });
    });
  }
  try {
    const hello = await request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'Agent-Universe', version: '1.0.0' },
    });
    if (!hello?.capabilities?.tools) throw Error('Studio meldt geen gereedschap.');
    send({ method: 'notifications/initialized', params: {} });
    const tools = [];
    let cursor;
    do {
      const page = await request('tools/list', cursor ? { cursor } : {});
      tools.push(...page.tools);
      cursor = page.nextCursor;
      if (tools.length > 500) throw Error('Onverwacht veel Studio-functies.');
    } while (cursor);
    const call = (name, args) => request('tools/call', { name, arguments: args });
    return { tools, call, close, alive: () => !ended };
  } catch (e) {
    close();
    throw e;
  }
}
module.exports = { connect, launcher };
