// Constrain local generation to shapes understood by the Studio parser.
// A format only guides decoding. Permissions, validation and dispatch stay
// with the pinned session, and no model chooses a window or data model.
const string = { type: 'string' };
const object = (properties) => ({ type: 'object', properties });
const edits = {
  type: 'array',
  minItems: 1,
  maxItems: 4,
  items: object({ old_string: string, new_string: string }),
};
const finished = object({ done: { const: true }, summary: string, open: string });
const wrap = (choices) => ({
  type: 'studio-proposal',
  schema: choices.length === 1 ? choices[0] : { oneOf: choices },
});
function receipt() {
  return wrap([finished, object({ done: { const: false } })]);
}
function proposal(tools, { allowFinish = false, read = true } = {}) {
  const formats = [];
  if (allowFinish) formats.push(finished);
  function add(name, args, reading = false) {
    const t = tools.find((tool) => tool.name === name);
    const props = t?.schema?.properties;
    if (!props?.studio_id || !!t.read !== reading || (reading && !read)) return;
    if (Object.keys(args).some((key) => !Object.hasOwn(props, key))) return;
    if (
      t.schema.required?.some(
        (key) => !['studio_id', 'datamodel_type'].includes(key) && !Object.hasOwn(args, key),
      )
    )
      return;
    formats.push(object({ tool: { const: name }, args: object(args) }));
  }
  add('script_read', { target_file: string }, true);
  add('search_game_tree', { path: string }, true);
  add('inspect_instance', { path: string }, true);
  add('multi_edit', { file_path: string, edits });
  add('multi_edit', {
    file_path: string,
    className: { enum: ['Script', 'LocalScript', 'ModuleScript'] },
    edits,
  });
  add('execute_luau', { code: string });
  add('start_stop_play', { is_start: { type: 'boolean' } });
  if (!formats.length || (formats.length === 1 && allowFinish)) return false;
  return wrap(formats);
}
module.exports = { proposal, receipt };
