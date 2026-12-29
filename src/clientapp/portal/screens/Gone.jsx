import { Card } from '../../../ui';
import { COPY } from '../../../shared/copy';
import { EmptyLine } from '../parts';

/* A screen opened for one thing that is not there any more: answered already, or taken back. One line; Back is in the bar. */
const C = COPY.clientApp.screens;
export function Gone({ icon = 'CheckCircle', line = C.gone }) {
  return <Card className="pa-sec" data-gone="true"><EmptyLine icon={icon} line={line} /></Card>;
}
