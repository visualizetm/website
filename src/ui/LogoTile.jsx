import { useEffect, useState } from 'react';
import { initialsOf } from './Avatar';
/**
 * LogoTile: a client's logo in a rounded tile (Less Clutter: the Clients grid, the client record, Home's Recent row), or their
 * initials when there is no logo or it does not load. The caller passes a URL that has already been through safeHref.
 * Sizes: 'sm' 40px, 'md' 64px, 'lg' 80px square; `fill` is a 4:3 tile as wide as its column (the grid). With no logo the tile is
 * dashed and shows the initials, and `hint` ("Add a logo") under them when given.
 * States: loading (a quiet surface until the image has loaded), loaded, failed (falls back to the initials), empty (dashed).
 * @param {object} props
 * @param {string} [props.src]
 * @param {string} props.name   whose logo it is: the alt text and the initials
 * @param {'sm'|'md'|'lg'} [props.size='md']
 * @param {boolean} [props.fill=false]
 * @param {string} [props.hint]
 */
export default function LogoTile({ src, name = '', size = 'md', fill = false, hint, className = '' }) {
  const [state, setState] = useState(src ? 'loading' : 'empty');
  useEffect(() => { setState(src ? 'loading' : 'empty'); }, [src]);
  const showImg = !!src && state !== 'failed';
  return (
    <span className={`v-logo-tile img-fit v-logo-tile--${fill ? 'fill' : size}${showImg ? '' : ' is-empty'}${state === 'loaded' ? ' is-loaded' : ''} ${className}`.trim()} data-logo={showImg ? 'image' : 'initials'}>
      {showImg
        ? <img src={src} alt={`${name} logo`} loading="lazy" decoding="async" onLoad={() => setState('loaded')} onError={() => setState('failed')} />
        : <span className="v-logo-tile-in"><span className="v-logo-tile-ini" aria-hidden="true">{initialsOf(name)}</span>{hint && <span className="v-logo-tile-hint">{hint}</span>}</span>}
    </span>
  );
}

export const logoTileStyles = `
  .v-logo-tile { position: relative; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; overflow: hidden; background: var(--v-surface-2); border: 1px solid var(--v-border); color: var(--v-text-2); }
  .v-logo-tile--sm { width: 40px; height: 40px; border-radius: var(--v-radius-md); }
  .v-logo-tile--md { width: 64px; height: 64px; border-radius: var(--v-radius-lg); }
  .v-logo-tile--lg { width: 80px; height: 80px; border-radius: var(--v-radius-lg); }
  .v-logo-tile--fill { display: flex; width: 100%; aspect-ratio: 4 / 3; border-radius: var(--v-radius-tile, 18px); }
  .v-logo-tile img { width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity var(--v-dur-base) var(--v-ease-out); }
  .v-logo-tile.is-loaded img { opacity: 1; }
  .v-logo-tile.is-empty { border-style: dashed; border-color: var(--v-border-strong); background: transparent; }
  .v-logo-tile-in { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-1); padding: var(--v-space-2); text-align: center; }
  .v-logo-tile-ini { font-family: var(--v-font-display); font-weight: var(--v-weight-bold); font-size: var(--v-text-lg); line-height: 1; letter-spacing: 0; }
  .v-logo-tile--sm .v-logo-tile-ini { font-size: var(--v-text-sm); }
  .v-logo-tile--fill .v-logo-tile-ini { font-size: var(--v-text-3xl); }
  .v-logo-tile-hint { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
`;
