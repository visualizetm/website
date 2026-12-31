/* A double click is one press. Where a press takes its row or its task away, the next one slides under the pointer, and the second
 * click would land on something nobody meant. A key press has no detail, so the keyboard always works. */
export const once = (fn) => (e) => { if (!(e?.detail > 1)) fn?.(e); };
