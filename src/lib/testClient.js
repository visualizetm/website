/* The test client in the browser (desktop job, Part 7): one lead with `isTest: true`, and everything made for it, works for real and
 * counts nowhere. api/_lib/testClient.js is the server's half (NOT_TEST, the stamp).
 *
 *   isTest(row)     a lead, a project, a post, a quote, a form, a doc or a concept set is the test client's.
 *   realOnly(rows)  a list without them: what every number, badge, total, board, table, calendar and list picker reads.
 *
 * AdminApp makes the two lists once; a page takes the one it needs and never filters for itself. */
export const isTest = (row) => !!row && typeof row === 'object' && row.isTest === true;
export const realOnly = (rows) => (!Array.isArray(rows) ? [] : rows.some(isTest) ? rows.filter(r => !isTest(r)) : rows); // the same array when there is none, so nothing redraws
