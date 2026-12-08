/* A list's segment (Less Clutter): at most three views of the list, one chosen. Until Rob picks one it sits on the first view that
 * has rows, so a list never opens on an empty view while another holds something. Pure. */
export const firstWithRows = (ids, counts) => (ids || []).find(id => (counts?.[id] || 0) > 0) || (ids || [])[0] || '';
/** The segment a list shows: the one picked, while it is still one the list offers; else the first with rows. */
export const segmentOf = (picked, ids, counts, extra = []) => ([...ids, ...extra].includes(picked) ? picked : firstWithRows(ids, counts));
