/* The share page (portal fixes, M4): one column on a phone with 20px sides, a 480px card centred on a computer with the badge on
 * top, no sidebar, no tab bar. --v-* tokens only; the business colour (--pa-brand) drives the 4px strip and the badge. */
export const shareStyles = `
  .sh-root { min-height: 100vh; min-height: 100dvh; background: var(--v-ground); color: var(--v-text); font-family: var(--v-font-body); }
  .sh-strip { position: sticky; top: 0; z-index: 2; height: 4px; background: var(--pa-brand, var(--v-red)); }
  .sh-main { box-sizing: border-box; padding: calc(env(safe-area-inset-top, 0px) + var(--v-space-6)) 20px calc(env(safe-area-inset-bottom, 0px) + var(--v-space-8)); }
  .sh-root .sh-card { padding: var(--v-space-5); border: 0; border-radius: 20px; background: var(--v-surface-1); box-shadow: none; }
  .sh-screen { display: flex; flex-direction: column; gap: var(--v-space-5); }
  .sh-skel { display: flex; flex-direction: column; gap: var(--v-space-3); }
  .sh-head { display: flex; flex-direction: column; align-items: flex-start; gap: var(--v-space-2); }
  .sh-biz { margin: var(--v-space-2) 0 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); font-weight: var(--v-weight-semibold); }
  .sh-title { margin: 0; font-family: var(--v-font-display); font-size: 26px; line-height: 32px; letter-spacing: var(--v-ls-2xl); font-weight: var(--v-weight-bold); overflow-wrap: anywhere; }
  .sh-line { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); overflow-wrap: anywhere; }
  .sh-note { margin: 0; color: var(--v-text-3); font-size: var(--v-text-xs); line-height: var(--v-lh-xs); text-align: center; }
  .sh-form { display: flex; flex-direction: column; gap: var(--v-space-4); }
  .sh-foot { display: flex; flex-direction: column; gap: var(--v-space-2); margin-top: var(--v-space-2); }
  .sh-root .v-btn { border-radius: 14px; }
  .sh-sent { display: flex; flex-direction: column; gap: var(--v-space-3); text-align: left; }
  .sh-actions { display: flex; flex-direction: column; gap: var(--v-space-2); margin-top: var(--v-space-2); }

  /* The PIN: one real input stretched over four boxes, so the numeric keypad, paste and autofill all work. */
  .sh-pin-wrap { display: flex; flex-direction: column; gap: var(--v-space-2); }
  .sh-pin { position: relative; display: grid; grid-template-columns: repeat(4, 56px); gap: var(--v-space-3); justify-content: start; cursor: text; }
  .sh-pin-input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0; padding: 0; margin: 0; font-size: 16px; color: transparent; background: transparent; caret-color: transparent; }
  .sh-box { display: flex; align-items: center; justify-content: center; height: 64px; border-radius: 14px; background: var(--v-surface-2); border: 2px solid transparent; font-size: 26px; line-height: 1; font-weight: var(--v-weight-bold); color: var(--v-text); transition: border-color var(--v-dur-fast) var(--v-ease-out); }
  .sh-box.is-now { border-color: var(--v-border-focus); }
  .sh-pin:focus-within .sh-box.is-now { box-shadow: 0 0 0 2px var(--v-border-focus); }
  .sh-pin[data-error] .sh-box { border-color: var(--v-status-danger-solid); }
  .sh-pin-input:disabled ~ .sh-box { opacity: 0.6; }
  .sh-pin-err { margin: 0; min-height: var(--v-lh-sm); color: var(--v-status-danger-text); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }

  /* The badge (the portal's own rule, here without the portal's styles). */
  .sh-root .pa-badge { flex: 0 0 auto; width: var(--pa-mark, 40px); height: var(--pa-mark, 40px); border-radius: var(--v-radius-lg); display: inline-flex; align-items: center; justify-content: center; background: var(--v-surface-3); color: var(--v-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-md); letter-spacing: 0.02em; }
  .sh-root .pa-badge.pa-mark--brand { background: var(--pa-brand); }
  .sh-root .pa-badge.pa-mark--brand.is-light { color: var(--v-text-inverse); }

  @media (min-width: 1024px) {
    .sh-main { display: flex; justify-content: center; padding-top: var(--v-space-10); }
    .sh-root .sh-card { flex: 0 0 auto; width: 480px; max-width: 100%; padding: var(--v-space-6); }
  }
  @media (min-width: 768px) and (max-width: 1023px) { .sh-root .sh-card { max-width: 560px; margin: 0 auto; } }
  @media (prefers-reduced-motion: reduce) { .sh-box { transition: none; } }
`;
