/*
 * The bar at the bottom of a focused screen (Ask for a change, Approve). It draws in the shell's own slot, outside the page's
 * entrance, because a fixed bar inside a moving box is not fixed to the screen. One bar at a time; the slot is there only on a
 * focused screen, and on a computer it sticks under the 640px column. `note` is one line over the buttons, where a yes is final.
 */
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

export const BarSlotCtx = createContext(null);
export default function ScreenBar({ label = 'Actions', className = '', note = '', children }) {
  const slot = useContext(BarSlotCtx);
  if (!slot) return null;
  return createPortal(<div className={`pa-bar ${className}`.trim()} role="region" aria-label={label}>{note && <p className="pa-bar-note">{note}</p>}{children}</div>, slot);
}
