import { forwardRef } from 'react';
import { Icon } from './icons';
/**
 * Fab: the one round action broken out beside the tab bar (Less Clutter, rule 2). 64px, red, a plus unless another icon is given.
 * It is a plain button: the shell decides what it does on each tab (src/shell/QuickAdd.jsx) and may hand it to a Menu as the trigger.
 * States: rest, hover, pressed (it sinks a little), focus (the ring), disabled.
 * @param {object} props
 * @param {string} props.label           the accessible name ("New lead", "Add")
 * @param {string|Function} [props.icon='Plus']
 * @param {Function} [props.onClick]
 * @param {boolean} [props.disabled]
 */
const Fab = forwardRef(function Fab({ label, icon = 'Plus', onClick, disabled = false, className = '', ...rest }, ref) {
  return (
    <button ref={ref} type="button" className={`v-fab ${className}`.trim()} aria-label={label} onClick={onClick} disabled={disabled} {...rest}>
      <Icon icon={icon} size="var(--v-icon-lg)" />
    </button>
  );
});
export default Fab;

export const fabStyles = `
  .v-fab {
    flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center;
    width: var(--v-fab, 64px); height: var(--v-fab, 64px); padding: 0; border: 0; border-radius: var(--v-radius-pill);
    background: var(--v-red-hover); color: var(--v-text-on-red); box-shadow: var(--v-glass-shadow), var(--v-glow-red); cursor: pointer;
    -webkit-tap-highlight-color: transparent; touch-action: manipulation;
    transition: transform var(--v-dur-fast) var(--v-ease-out), background var(--v-dur-fast) var(--v-ease-out);
  }
  .v-fab:hover:not(:disabled) { background: var(--v-red); }
  .v-fab:active:not(:disabled) { background: var(--v-red-highlight); transform: scale(0.96); }
  .v-fab:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 3px; }
  .v-fab:disabled { opacity: 0.5; cursor: default; }
`;
