import { Children, useEffect, useRef, useState } from 'react';
import { durationMs, motionReduced } from './motion';
/**
 * Stagger: sequential entrance for a list. The first `cap` children step in
 * --v-stagger apart; everything after arrives with the last stepped child, so
 * a list of 50 finishes in cap x stagger + enter. Plays once per mount, never
 * on re-render; children added later render settled.
 * @param {object} props
 * @param {number} [props.cap=8]
 * @param {number} [props.offset=0] stagger steps to wait before the first child (reading order across columns)
 * @param {string} [props.as='div'] wrapper tag (pass 'contents'-style layout via className)
 * @param {string} [props.className] applied to the wrapper (use Stack/Grid classes or your own)
 * @param {boolean} [props.play=true] false renders settled from the first frame (a read only preview shows what is there, never mid entrance)
 */
/* Under Reduce motion (the OS setting or the in-app switch, mirrored on <html>) the entrance never starts, so no first frame
   is sampled on the 0.01ms keyframe's faded start. Read on the first render, before .lay-root's tokens may be in the DOM. */
const reducedAtMount = () => {
  if (typeof window === 'undefined') return false;
  try {
    return motionReduced() || document.documentElement.getAttribute('data-v-motion') === 'reduce'
      || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
};
export default function Stagger({ cap = 8, offset = 0, as: Tag = 'div', className = '', style, play = true, children, ...rest }) {
  const [playing, setPlaying] = useState(() => play && !reducedAtMount());
  const played = useRef(!playing);
  useEffect(() => {
    if (played.current) return undefined;
    played.current = true;
    const total = durationMs('--v-dur-enter') + (cap + offset) * durationMs('--v-stagger') + 50;
    const t = setTimeout(() => setPlaying(false), total);
    return () => clearTimeout(t);
  }, [cap, offset]);
  const items = Children.toArray(children);
  return (
    <Tag className={`v-stagger${playing ? ' is-playing' : ''} ${className}`.trim()} style={style} {...rest}>
      {items.map((child, i) => (
        <div key={child.key ?? i} className="v-stagger-item" style={playing ? { animationDelay: `calc(${Math.min(i, cap) + offset} * var(--v-stagger))` } : undefined}>{child}</div>
      ))}
    </Tag>
  );
}
export const staggerStyles = `
  .v-stagger { min-width: 0; }
  .v-stagger-item { min-width: 0; }
  .v-stagger.is-playing > .v-stagger-item { animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
`;
