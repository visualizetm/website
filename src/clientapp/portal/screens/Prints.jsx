import { COPY } from '../../../shared/copy';
import { usePortal } from '../parts';
import You from '../You';
import { Gone } from './Gone';

/* Order more prints (/prints, under You). First version: You's own order card, with its confirm and its thirty seconds to undo. */
const C = COPY.clientApp.screens;
const ONLY = ['reorder'];
export default function Prints() {
  const { byId } = usePortal();
  return byId.reorder ? <You only={ONLY} /> : <Gone icon="Printer" line={C.noPrints} />;
}
