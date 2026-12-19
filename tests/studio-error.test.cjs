const test = require('node:test');
const assert = require('node:assert/strict');
const { commandError } = require('../src/projects/studio-error.cjs');
const { create } = require('../src/projects/roblox.cjs');
const code = '\n'.repeat(23) + 'local missing=nil\nmissing.Name="Work"';
const error =
  "sabuiltin_Assistant.rbxm.Assistant.Packages._Index.AssistantUI.AssistantUI.Tools.ExecuteLuauTool:285: sabuiltin_Assistant.rbxm.Assistant.Packages._Index.AssistantUI.AssistantUI.Util.CommandExecution:80: AssistantCommand:25: attempt to index nil with 'Name'";
test('the AssistantCommand line wins over the two wrapper lines without storing a payload', () => {
  const issue = commandError(error, code);
  assert.match(issue.message, /regel 25.*Name/);
  assert.doesNotMatch(issue.message, /ExecuteLuauTool|missing/);
  assert.equal(issue.commandFault.line, 25);
  assert.equal(issue.commandFault.key, 'Name');
  assert.match(issue.commandFault.source, /25\|missing.Name/);
  assert.doesNotMatch(JSON.stringify(issue), /missing/);
  assert.equal(commandError(error, 'return 42').commandFault, undefined);
  assert.equal(
    commandError(error, code + '\nlocal password = "do not show this"').commandFault,
    undefined,
  );
  assert.equal(commandError('Network closed', code), null);
});
test('only an actual Studio command error receives a diagnostic, never a normal result or timeout', async (t) => {
  let result;
  const api = create({
    models: () => [],
    connect: async () => ({
      tools: [{ name: 'execute_luau', inputSchema: { properties: { studio_id: {}, code: {} } } }],
      alive: () => true,
      close() {},
      async call(name) {
        if (name === 'list_roblox_studios')
          return { structuredContent: [{ id: 'a', mode: 'Edit', name: 'Place' }] };
        if (result instanceof Error) throw result;
        return result;
      },
    }),
  });
  await api.action({ key: 'connect' });
  t.after(() => api.disconnect());
  const send = async () => {
    const { proposal } = await api.action({
      key: 'tool',
      items: { studio: 'a', mode: 'build', name: 'execute_luau', args: { code } },
    });
    return api.action({ key: 'decide', id: proposal.ticket, approved: true, direct: true });
  };
  for (const isError of [true, false]) {
    result = { isError, content: [{ type: 'text', text: error }] };
    await assert.rejects(send(), (e) => e.commandFault?.line === 25);
  }
  result = {
    content: [
      { type: 'text', text: 'return log AssistantCommand:25: attempt to index nil with "Name"' },
    ],
  };
  assert.match((await send()).result, /return log/);
  result = Error('timeout');
  await assert.rejects(send(), (e) => !e.commandFault && e.message === 'timeout');
});
