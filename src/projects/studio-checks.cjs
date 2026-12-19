// Runtime expectations are plain data. They stay fixed between repair rounds.
// Test programs are constant. They consume normalized observations as data.
const { privateText } = require('./project-files.cjs');
const short = (s, max = 80) => {
  if (
    typeof s !== 'string' ||
    !s.trim() ||
    s.length > max ||
    /[\x00-\x1f]/.test(s) ||
    privateText(s)
  )
    throw Error('Gebruik een korte, openbare testnaam of waarde.');
  return s.trim();
};
function path(value, roots) {
  const s = short(value, 185);
  if (!/^[\w][\w -]*(?:\.[\w][\w -]*)+$/.test(s) || !roots.includes(s.split('.')[0]))
    throw Error('Ongeldig testpad.');
  return s;
}
const scalar = (value) => {
  if ((typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean')
    return value;
  return short(value);
};
function expect(rule) {
  const field = short(rule?.field);
  if (!/^\w+(?:\.\w+)*$/.test(field)) throw Error('Ongeldig veld voor controle.');
  if (rule.equals != null) return { field, equals: scalar(rule.equals) };
  if (rule.contains) return { field, contains: short(rule.contains) };
  if (!Number.isFinite(rule.atLeast)) throw Error('Verwachte uitkomst ontbreekt.');
  return { field, atLeast: rule.atLeast };
}

function normalize(item) {
  const name = short(item?.name);
  const kind = item.kind;
  const seconds = Math.min(8, Math.max(0.5, Number(item.seconds) || 2));
  if (kind === 'source') return { name, kind, action: short(item.action, 48) };
  if (kind === 'exists' || kind === 'button') {
    const base = {
      name,
      kind,
      path: path(item.path, ['Workspace', 'PlayerGui', 'Character', 'ReplicatedStorage']),
      seconds,
    };
    if (kind === 'button') base.text = short(item.text);
    return base;
  }
  if (kind !== 'event' || !Array.isArray(item.rules) || !item.rules.length || item.rules.length > 6)
    throw Error('Onbekende spelcontrole.');
  const result = {
    name,
    kind,
    path: path(item.path, ['ReplicatedStorage']),
    seconds,
    rules: item.rules.map(expect),
  };
  if (Number.isFinite(item.minSeconds) && item.minSeconds > 0 && item.minSeconds < seconds)
    result.minSeconds = item.minSeconds;
  if (item.stand) result.stand = path(item.stand, ['Workspace']);
  if (item.send) {
    const { args } = item.send;
    if (
      !Array.isArray(args) ||
      !args.length ||
      typeof args[0] !== 'string' ||
      args.length > 4 ||
      !/^[a-zA-Z][\w -]{1,39}$/.test(String(args[0])) ||
      /admin|purchase|buy|delete|grant|execute|publish|teleport|datastore|save|trade|robux|moderate|kick|ban/i.test(
        args[0],
      )
    )
      throw Error('Ongeldige bediening voor een speelsessie.');
    result.send = { path: path(item.send.path, ['ReplicatedStorage']), args: args.map(scalar) };
  }
  return result;
}

function request(value) {
  if (value == null) return null;
  if (
    !Array.isArray(value.paths) ||
    value.paths.length < 1 ||
    value.paths.length > 6 ||
    !Array.isArray(value.checks) ||
    value.checks.length > 12
  )
    throw Error('Kies 1 tot 6 scripts en maximaal 12 controles.');
  const paths = [
    ...new Set(
      value.paths.map((s) =>
        path(s, [
          'Workspace',
          'ServerScriptService',
          'ReplicatedStorage',
          'StarterGui',
          'StarterPlayer',
          'StarterPack',
        ]),
      ),
    ),
  ];
  const checks = value.checks.map(normalize);
  if (checks.reduce((n, c) => n + (c.seconds || 0), 0) > 24)
    throw Error('Splits de speltest in twee kortere proeven.');
  return { paths, checks };
}

// Discover named player interfaces on ordinary builds without running model
// output as test code. Never treat a completed test run as proof of all goals.
function discover(scripts) {
  const checks = [];
  for (const { text } of scripts) {
    for (const [, name] of text.matchAll(
      /\b(?:local\s+)?([A-Za-z_]\w*)\s*=\s*Instance\.new\(\s*["']ScreenGui["']/g,
    )) {
      const match = text.match(
        new RegExp('\\b' + name + '\\.Name\\s*=\\s*["\\x27]([\\w -]+)["\\x27]'),
      );
      if (
        match &&
        match[1].length < 48 &&
        /^\w/.test(match[1]) &&
        !checks.some((c) => c.path.endsWith('.' + match[1]))
      )
        checks.push(
          normalize({
            kind: 'exists',
            name: 'Interface geladen · ' + match[1],
            path: 'PlayerGui.' + match[1],
            seconds: 3,
          }),
        );
      if (checks.length >= 3) return checks;
    }
  }
  return checks;
}

function build(checks, scripts) {
  const cases = [{ kind: 'ready', name: 'Speler en scherm geladen', seconds: 6 }];
  const staticResults = [];
  for (const check of checks) {
    if (check.kind === 'source') {
      const pass = scripts.some((s) =>
        [
          ...s.text
            .replace(/--\[\[[\s\S]*?\]\]|--[^\n]*/g, '')
            .matchAll(/:FireServer\s*\(\s*["']([\w -]+)["']/g),
        ].some(([, name]) => name === check.action),
      );
      staticResults.push({ name: check.name, pass });
    } else cases.push(check);
  }
  const input = JSON.stringify(JSON.stringify(cases.map(({ name, ...test }) => test)));
  return {
    program: probe.replace('__CASES__', () => input),
    summarize({ output, errors }) {
      const match = String(output).match(/UV_CHECKS=(\[(?:true|false|,|\s)+\])/);
      if (!match) throw Error('Geen geldig testverslag van de Studio-speler.');
      const results = JSON.parse(match[1]);
      if (results.length !== cases.length || results.some((x) => typeof x !== 'boolean'))
        throw Error('Onvolledig testverslag.');
      const rawDistances = String(output).match(/UV_OFFSETS=(\[[\d,\s-]+\])/);
      const offsets = rawDistances ? JSON.parse(rawDistances[1]) : [];
      if (
        cases.some((c) => c.stand) &&
        (offsets.length !== cases.length ||
          offsets.some((n) => !Number.isInteger(n) || n < -1 || n > 1000000))
      )
        throw Error('Geen geldige positiecontrole van de testspeler.');
      return [
        ...staticResults,
        ...cases.map(({ name, stand }, i) => {
          if (stand && (offsets[i] < 0 || offsets[i] > 40)) {
            const detail =
              offsets[i] < 0
                ? 'Testspeler kon het gekozen punt niet bereiken.'
                : 'Testspeler stond ' +
                  (offsets[i] / 10).toLocaleString('nl-NL') +
                  ' studs van het gevraagde startpunt. Controleer of de beweging van de speler wordt overschreven.';
            return { name, pass: false, detail, positionCheck: true };
          }
          return { name, pass: results[i] };
        }),
        {
          name: 'Geen scriptfouten bij de geteste scripts',
          pass: errors.length === 0,
          ...(errors.length ? { detail: errors.join('\n').slice(0, 600) } : {}),
        },
      ];
    },
  };
}
module.exports = { request, discover, build };

const probe = String.raw`-- This constant program runs only in the Client data model of a local Play
-- session. It observes objects and the game's own controls. It cannot change
-- scripts, select another place or persist code.
local RunService = game:GetService("RunService")
assert(RunService:IsStudio() and RunService:IsClient() and RunService:IsRunning(), "Play Client required")
local json = game:GetService("HttpService")
local cases = json:JSONDecode(__CASES__)
local players = game:GetService("Players")
local player = players.LocalPlayer
local started = os.clock()
local results = {}
local offsets = {}
local function find(path)
    local current = game
    for part in string.gmatch(path, "[^%.]+") do
        if current == game and part == "PlayerGui" then
            current = player and player:FindFirstChildOfClass("PlayerGui")
        elseif current == game and part == "Character" then
            current = player and player.Character
        else
            current = current:FindFirstChild(part)
        end
        if not current then return nil end
    end
    return current
end
local function matches(value, rule)
    if rule.equals ~= nil then return value == rule.equals end
    if rule.contains then return type(value) == "string" and string.find(string.lower(value), string.lower(rule.contains), 1, true) ~= nil end
    return type(value) == "number" and value >= rule.atLeast
end
local function stateMatches(data, rules)
    for _,rule in ipairs(rules) do
        local value = data
        for key in string.gmatch(rule.field, "[^%.]+") do
            if type(value) ~= "table" then return false end
            value = value[key]
        end
        if not matches(value,rule) then return false end
    end
    return true
end
local function probe(case)
    if case.kind == "ready" then
        player = players.LocalPlayer
        return player and player.Character and player.Character:FindFirstChild("HumanoidRootPart") and player:FindFirstChildOfClass("PlayerGui") ~= nil
    end
    if case.kind == "exists" then return find(case.path) ~= nil end
    if case.kind == "button" then
        local root = find(case.path)
        if not root then return false end
        if root:IsA("ScreenGui") and not root.Enabled then return false end
        local function visible(item)
            while item and item ~= root do
                if item:IsA("GuiObject") and not item.Visible then return false end
                item = item.Parent
            end
            return true
        end
        for _,item in ipairs(root:GetDescendants()) do
            if item:IsA("TextButton") and visible(item) and item.Active and item.AbsoluteSize.X > 0 and item.AbsoluteSize.Y > 0 and string.find(string.lower(item.Text),string.lower(case.text),1,true) then return true end
        end
    end
    return false
end
for i,case in ipairs(cases) do
    local connection
    offsets[i] = -1
    local observed = false
    local deadline = math.min(started + 32, os.clock() + case.seconds)
    local ok,passed = pcall(function()
        if case.kind == "event" then
            local event = find(case.path)
            if not event or not event:IsA("RemoteEvent") then return false end
            if case.stand then
                local anchor = find(case.stand)
                while not anchor and os.clock() < deadline - 0.4 do
                    task.wait(0.06)
                    anchor = find(case.stand)
                end
                if not anchor or not anchor:IsA("BasePart") or not player.Character then return false end
                -- Start above the surface, matching its initial speed. The game,
                -- not this test, must carry the player after the move.
                local offset = CFrame.new(0,anchor.Size.Y/2+3.1,0)
                player.Character:PivotTo(anchor.CFrame * offset)
                local body = player.Character:FindFirstChild("HumanoidRootPart")
                if body then body.AssemblyLinearVelocity = anchor.AssemblyLinearVelocity end
                task.wait(0.25)
                -- A moving platform or spawn script may have snapped the player back.
                -- Do not count an event from the wrong location as a successful test.
                local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
                if not root or not anchor:IsDescendantOf(workspace) then return false end
                local distance = (root.Position - (anchor.CFrame * offset).Position).Magnitude
                offsets[i] = math.min(1000000,math.floor(distance*10+0.5))
                if offsets[i] > 40 then return false end
            end
            local activeAt = os.clock() + (case.minSeconds or 0)
            connection = event.OnClientEvent:Connect(function(payload)
                if os.clock() >= activeAt and stateMatches(payload,case.rules) then observed = true end
            end)
            if case.send then
                local input = find(case.send.path)
                if not input or not input:IsA("RemoteEvent") then return false end
                input:FireServer(table.unpack(case.send.args))
            end
        end
        repeat
            if observed or probe(case) then return true end
            task.wait(0.06)
        until os.clock() >= deadline
        return observed
    end)
    if connection then connection:Disconnect() end
    results[i] = ok and passed == true
    if i == 1 and results[i] then task.wait(0.85) end
end
return "UV_CHECKS=" .. json:JSONEncode(results) .. " UV_OFFSETS=" .. json:JSONEncode(offsets)`;
