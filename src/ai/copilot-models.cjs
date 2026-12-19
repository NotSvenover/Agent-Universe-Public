// An Auto entitlement is one model slot. Only include additional variants explicitly
// marked as no-cost by the signed-in Copilot SDK, never names from other accounts.
const title = 'GitHub Copilot',
  prefix = title + ' · ';
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,80}$/;
function freeSlot(m) {
  if (
    !idPattern.test(m?.id || '') ||
    m.customModel ||
    m.utility ||
    (m.policy && m.policy.state !== 'enabled')
  )
    return false;
  if (m.id === 'auto') return true;
  const b = m.billing,
    t = b?.tokenPrices;
  if (b?.multiplier != null && b.multiplier !== 0) return false;
  if (!t) return b?.multiplier === 0;
  return (
    t.inputPrice === 0 &&
    t.outputPrice === 0 &&
    Object.entries(t).every(([k, v]) => !k.endsWith('Price') || v === 0) &&
    !t.longContext
  );
}
function choices(account) {
  if (!account?.chat) return [];
  const ids = account.noCostModels ?? (account.models || ['auto']).filter((x) => x === 'auto');
  return [
    ...new Set(
      ids
        .filter((id) => typeof id === 'string' && idPattern.test(id))
        .map((id) => (id === 'auto' ? title : prefix + id)),
    ),
  ];
}
function idFor(name) {
  if (name === title) return 'auto';
  if (typeof name !== 'string' || !name.startsWith(prefix)) return null;
  const id = name.slice(prefix.length);
  return idPattern.test(id) && id !== 'auto' ? id : null;
}
function capacity(q) {
  return (
    !!q &&
    (q.isUnlimitedEntitlement ||
      (q.hasQuota !== false &&
        q.remainingPercentage !== 0 &&
        (!q.entitlementRequests || q.usedRequests < q.entitlementRequests)))
  );
}
function flags(name, account) {
  if (!capacity(account?.chat)) throw Error('GitHub Copilot heeft geen chattegoed beschikbaar.');
  const id = idFor(name);
  if (!id || !choices(account).includes(name))
    throw Error('Copilot-model is niet gratis beschikbaar voor deze aanmelding.');
  return ['--model', id];
}
module.exports = { choices, freeSlot, idFor, flags, capacity };
