/* Move to another business (portal fixes, M2): the pure half of the form editor's Move action. The server (api/_routes/forms.js,
 * PATCH ?a=move) checks every rule again; this only decides whether the menu shows it and what it lists.
 *   canMoveForm: a draft never sent, with no answers
 *   moveTargets: the other businesses of the same account (the home and the businesses it lists), never the form's own record */
export function canMoveForm(form, answers = 0) {
  if (!form || typeof form !== 'object') return false;
  return (form.status || 'draft') === 'draft' && !form.sentAt && !(Number(answers) > 0);
}

export function moveTargets(leads, leadId) {
  const all = Array.isArray(leads) ? leads.filter(l => l && !l.deleted) : [];
  const me = all.find(l => String(l._id) === String(leadId));
  if (!me) return [];
  const homeId = String(me.portal?.homeId || me._id);
  const home = all.find(l => String(l._id) === homeId);
  if (!home) return [];
  const listed = Array.isArray(home.portal?.businesses) ? home.portal.businesses.map(String) : [];
  const ids = [homeId, ...listed.filter(x => x !== homeId)];
  return ids
    .filter(id => id !== String(leadId))
    .map(id => all.find(l => String(l._id) === id))
    .filter(l => l && (String(l._id) === homeId || String(l.portal?.homeId || '') === homeId))
    .map(l => ({ id: String(l._id), business: String(l.business || 'Untitled business') }));
}
