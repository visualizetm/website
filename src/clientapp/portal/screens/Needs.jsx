import { usePortal } from '../parts';
import Tasks from '../Tasks';
import Blocks from '../blocks';

/* Needs you (/needs, over Home; /tasks is its old name). First version: their list and mine, exactly as the Tasks screen draws
 * them; on All businesses, everything waiting across the businesses. The one list of docs/portal-approved/SPEC.md section 4 comes
 * with Home. */
const ALL = [{ id: 'needs', type: 'needs' }];
export default function Needs() {
  const { data } = usePortal();
  return data?.account ? <Blocks blocks={ALL} /> : <Tasks />;
}
