const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');
module.exports = (dir) => {
  function file(name) {
    if (!['gemini', 'device', 'openrouter'].includes(name)) throw Error('Onbekend sleuteltype');
    return path.join(dir, name + '.dpapi');
  }
  function crypt(input, protect) {
    const cmd =
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference="Stop"; Add-Type -AssemblyName System.Security; $x=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
      (protect ? 'Protect' : 'Unprotect') +
      '($x,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))';
    const r = spawnSync(
      path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', cmd],
      { windowsHide: true, timeout: 12000, input, encoding: 'utf8' },
    );
    if (r.status !== 0 || !r.stdout.trim()) throw Error('Windows kon de sleutel niet verwerken.');
    return r.stdout.trim();
  }
  function read(name) {
    if (!fs.existsSync(file(name))) return '';
    return Buffer.from(crypt(fs.readFileSync(file(name), 'utf8'), false), 'base64').toString();
  }
  function write(name, value) {
    const f = file(name);
    if (!value) {
      fs.rmSync(f, { force: true });
      return;
    }
    fs.writeFileSync(f + '.tmp', crypt(Buffer.from(value).toString('base64'), true));
    fs.renameSync(f + '.tmp', f);
  }
  return { read, write };
};
module.exports.scrub = (text) =>
  text.replace(
    /(?:AQ\.[\w-]{30,}|AIza[\w-]{30,}|gh[pousr]_[\w]{24,}|github_pat_[\w]{25,}|sk-[\w-]{24,})/g,
    '[sleutel verwijderd]',
  );
