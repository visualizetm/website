import { Pill } from '../ui';
import { COPY } from '../shared/copy';
import { isTest } from '../lib/testClient';

/* The word on a row about the test client (desktop job, Part 7), where its rows still show: search, Docs, Requests, Drafts, Recently
 * deleted and the record's header. `row` is the lead, or anything made for it; `full` says Test client. */
export default function TestTag({ row, full = false }) {
  return isTest(row) ? <Pill tone="neutral" label={full ? COPY.testClient.title : COPY.testClient.tag} size="sm" icon={false} variant="outline" className="v-test-tag" /> : null;
}
