import { Children, useEffect, useRef, useState } from 'react';
import { durationMs } from './motion';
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
export default function Stagger({ cap = 8, offset = 0, as: Tag = 'div', className = '', style, play = true, children, ...rest }) {
  const [playing, setPlaying] = useState(play);
  const played = useRef(!play);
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
