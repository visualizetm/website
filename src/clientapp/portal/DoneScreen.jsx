/* LOCAL STUB, never committed: the Home builder's file replaces it. */
import { Button, Icon } from '../../ui';
export default function DoneScreen({ title, line = '', icon = 'Check', onHome }) {
  return <div className="pa-stack" data-stub="done"><Icon icon={icon} /><h2>{title}</h2><p>{line}</p><Button full onClick={onHome}>Back to Home</Button></div>;
}
