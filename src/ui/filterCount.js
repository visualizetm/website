/* How many filters are on: every chosen option of a multi choice group, and 1 for a single choice group that names its `base`
   (the option that means no filter, 'all') and sits on another. A single group with no base (Sort) never counts. */
export const filterCount = (groups, value) => (groups || []).reduce((n, g) => n + (g.single ? (g.base !== undefined && value?.[g.id] !== undefined && value[g.id] !== g.base ? 1 : 0) : (value?.[g.id] || []).length), 0);
