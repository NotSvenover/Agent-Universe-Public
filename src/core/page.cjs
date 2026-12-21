const fs = require('node:fs'),
  path = require('node:path');
const root = require('./root.cjs');

// Build a single local page with no external assets, in dependency order.
const styles = [
  'app/app',
  'network/panel',
  'brain/memory',
  'updates/update',
  'workspace/files',
  'network/studio',
];
const panels = ['network/panel', 'updates/update', 'workspace/files'];
const scripts = [
  'app/answer',
  'app/app',
  'network/panel',
  'brain/scene',
  'brain/memory',
  'updates/update',
  'workspace/files',
  'network/studio',
];
scripts.push('app/eerste-start');
scripts.push('app/panelen');
styles.push('app/panelen');
styles.push('app/eerste-start');
panels.push('app/eerste-start');
styles.push('workspace/roblox');
panels.push('workspace/roblox');
scripts.push('workspace/roblox');

scripts.push('app/chat2');
styles.push('app/chat2');
function render() {
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const css = styles.map((name) => '<style>\n' + read('ui/' + name + '.css') + '\n</style>');
  const markup = panels.map((name) => read('ui/' + name + '.html'));
  markup.push('<template id="uvLaunchTemplate">' + read('ui/updates/launch.html') + '</template>');
  const geometry = read('ui/brain/cortex.b64').replace(/\s/g, '');
  const code = ['<script type="application/octet-stream" id="cortex">' + geometry + '</script>'];
  for (const name of [
    'src/usage/eta.cjs',
    'src/chat/project-edit.cjs',
    ...scripts.map((n) => 'ui/' + n + '.js'),
  ]) {
    code.push('<script>\n' + read(name) + '\n</script>');
  }
  return read('ui/app/index.html')
    .replace('<!-- styles -->', () => css.join('\n'))
    .replace('<!-- panels -->', () => markup.join('\n'))
    .replace('<!-- scripts -->', () => code.join('\n'));
}
module.exports = { render };
