import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import { Menu, IconButton, Fab } from '../ui';
/**
 * Quick add, the + (Less Clutter). One component, two places:
 *   variant 'fab'  the round + beside the phone's tab bar. It is contextual: `action` is what the tab it sits on makes.
 *                  { label, onSelect } does it at once (Pipeline: Add a lead; Clients: New client; Today: the task composer);
 *                  { label, items } opens a short menu above the button (Home: New lead, New task, New quote, New doc, Start calling).
 *   variant 'bar'  the plus in a computer's top bar, where there is room for every New item in one menu (`action.items`).
 */
export default function QuickAdd({ action, variant = 'fab' }) {
  if (!action) return null;
  const menu = Array.isArray(action.items) && action.items.length > 0;
  const trigger = variant === 'fab'
    ? <Fab label={action.label} className="sh-fab" aria-haspopup={menu ? 'menu' : undefined} onClick={menu ? undefined : action.onSelect} />
    : <IconButton icon={Plus} label={action.label} variant="secondary" tooltip={false} className="sh-quickadd" onClick={menu ? undefined : action.onSelect} />;
  return menu ? <Menu label={action.label} align="end" items={action.items} trigger={trigger} className={variant === 'fab' ? 'sh-fab-menu' : ''} /> : trigger;
}
export const quickAddStyles = '';
