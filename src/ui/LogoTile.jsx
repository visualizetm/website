import { useState } from 'react';
import { logoFit, logoSrc } from '../lib/clientLogo';
import { initialsOf } from './Avatar';
/**
 * LogoTile: a client's logo in a rounded tile (Less Clutter: the Clients grid and table, the client record, Home's Recent row), or
 * their initials when there is no logo or it does not load. One tile for every client: the same ground, border and radius with a
 * logo or without, and only the logo changes. The caller passes a URL that has already been through safeHref.
 * The whole logo always shows, centered, at the size logoFit gives it, so every logo carries the same weight.
 * Sizes: 'sm' 40px, 'md' 64px, 'lg' 80px square; `fill` is a 4:3 tile as wide as its column (the grid). `hint` ("Add a logo") sits
 * under the initials when given.
 * States: loading (the quiet tile until the image has loaded), loaded, failed (the trimmed file, then the original, then the
 * initials), empty (the initials). The tile's own size never depends on the logo, so nothing moves when one loads.
 * @param {object} props
 * @param {string} [props.src]
 * @param {string} props.name   whose logo it is: the alt text and the initials
 * @param {'sm'|'md'|'lg'} [props.size='md']
 * @param {boolean} [props.fill=false]
 * @param {string} [props.hint]
 */
export default function LogoTile(props) {
  return <Tile key={props.src} {...props} />; // another logo starts over
}

function Tile({ src, name = '', size = 'md', fill = false, hint, className = '' }) {
  const [url, setUrl] = useState(() => logoSrc(src));
  const [natural, setNatural] = useState(null); // the loaded file's own [width, height]
  const fit = logoFit(...(natural || [0, 0]), fill ? 4 / 3 : 1);
  return (
    <span className={`v-logo-tile img-fit img-fit--contain v-logo-tile--${fill ? 'fill' : size}${natural ? ' is-loaded' : ''} ${className}`.trim()} data-logo={url ? 'image' : 'initials'}>
      {url
        ? <img src={url} alt={`${name} logo`} loading="lazy" decoding="async" style={{ width: `${fit.width * 100}%`, height: `${fit.height * 100}%` }}
          onLoad={(e) => setNatural([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])} onError={() => setUrl(url === src ? '' : src)} />
        : <span className="v-logo-tile-in"><span className="v-logo-tile-ini" aria-hidden="true">{initialsOf(name)}</span>{hint && <span className="v-logo-tile-hint">{hint}</span>}</span>}
    </span>
  );
}

export const logoTileStyles = `
  .v-logo-tile { position: relative; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; overflow: hidden; background: var(--v-surface-1); border: 1px solid var(--v-border); color: var(--v-text-2); }
  .v-logo-tile--sm { width: 40px; height: 40px; border-radius: var(--v-radius-md); }
  .v-logo-tile--md { width: 64px; height: 64px; border-radius: var(--v-radius-lg); }
  .v-logo-tile--lg { width: 80px; height: 80px; border-radius: var(--v-radius-lg); }
  .v-logo-tile--fill { display: flex; width: 100%; aspect-ratio: 4 / 3; border-radius: var(--v-radius-tile, 18px); }
  .v-logo-tile > img { position: absolute; inset: 0; margin: auto; object-fit: contain; opacity: 0; transition: opacity var(--v-dur-base) var(--v-ease-out); }
  .v-logo-tile.is-loaded img { opacity: 1; }
  .v-logo-tile-in { display: flex; flex-direction: column; align-items: center; gap: var(--v-space-1); padding: var(--v-space-2); text-align: center; }
  .v-logo-tile-ini { font-family: var(--v-font-display); font-weight: var(--v-weight-bold); font-size: var(--v-text-lg); line-height: 1; letter-spacing: 0; }
  .v-logo-tile--sm .v-logo-tile-ini { font-size: var(--v-text-sm); }
  .v-logo-tile--fill .v-logo-tile-ini { font-size: var(--v-text-3xl); }
  .v-logo-tile-hint { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-3); }
`;
