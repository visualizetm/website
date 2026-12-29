import { useEffect, useReducer } from 'react';
import AlertTriangle from '@untitled-ui/icons-react/build/esm/AlertTriangle';
import ArrowDown from '@untitled-ui/icons-react/build/esm/ArrowDown';
import ArrowLeft from '@untitled-ui/icons-react/build/esm/ArrowLeft';
import ArrowRight from '@untitled-ui/icons-react/build/esm/ArrowRight';
import ArrowUp from '@untitled-ui/icons-react/build/esm/ArrowUp';
import Bell01 from '@untitled-ui/icons-react/build/esm/Bell01';
import Briefcase01 from '@untitled-ui/icons-react/build/esm/Briefcase01';
import Calendar from '@untitled-ui/icons-react/build/esm/Calendar';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import CheckCircle from '@untitled-ui/icons-react/build/esm/CheckCircle';
import CheckSquare from '@untitled-ui/icons-react/build/esm/CheckSquare';
import ChevronDown from '@untitled-ui/icons-react/build/esm/ChevronDown';
import ChevronLeft from '@untitled-ui/icons-react/build/esm/ChevronLeft';
import ChevronRight from '@untitled-ui/icons-react/build/esm/ChevronRight';
import ChevronSelectorVertical from '@untitled-ui/icons-react/build/esm/ChevronSelectorVertical';
import ChevronUp from '@untitled-ui/icons-react/build/esm/ChevronUp';
import Clock from '@untitled-ui/icons-react/build/esm/Clock';
import ClipboardCheck from '@untitled-ui/icons-react/build/esm/ClipboardCheck';
import Copy01 from '@untitled-ui/icons-react/build/esm/Copy01';
import CreditCard01 from '@untitled-ui/icons-react/build/esm/CreditCard01';
import CurrencyDollar from '@untitled-ui/icons-react/build/esm/CurrencyDollar';
import Download01 from '@untitled-ui/icons-react/build/esm/Download01';
import Eye from '@untitled-ui/icons-react/build/esm/Eye';
import EyeOff from '@untitled-ui/icons-react/build/esm/EyeOff';
import File02 from '@untitled-ui/icons-react/build/esm/File02';
import File06 from '@untitled-ui/icons-react/build/esm/File06';
import Folder from '@untitled-ui/icons-react/build/esm/Folder';
import Grid01 from '@untitled-ui/icons-react/build/esm/Grid01';
import Home02 from '@untitled-ui/icons-react/build/esm/Home02';
import Image01 from '@untitled-ui/icons-react/build/esm/Image01';
import InfoCircle from '@untitled-ui/icons-react/build/esm/InfoCircle';
import LayersThree01 from '@untitled-ui/icons-react/build/esm/LayersThree01';
import LayoutLeft from '@untitled-ui/icons-react/build/esm/LayoutLeft';
import Link01 from '@untitled-ui/icons-react/build/esm/Link01';
import LinkExternal01 from '@untitled-ui/icons-react/build/esm/LinkExternal01';
import MessageCircle01 from '@untitled-ui/icons-react/build/esm/MessageCircle01';
import Phone from '@untitled-ui/icons-react/build/esm/Phone';
import PhoneCall01 from '@untitled-ui/icons-react/build/esm/PhoneCall01';
import RefreshCw01 from '@untitled-ui/icons-react/build/esm/RefreshCw01';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import Star01 from '@untitled-ui/icons-react/build/esm/Star01';
import Sun from '@untitled-ui/icons-react/build/esm/Sun';
import Upload01 from '@untitled-ui/icons-react/build/esm/Upload01';
import User01 from '@untitled-ui/icons-react/build/esm/User01';
import WifiOff from '@untitled-ui/icons-react/build/esm/WifiOff';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';

/*
 * An icon by its name, or a component (portal next). ICON_SET is what a screen can draw at once. It starts with the ones the client
 * app's first page draws, so a client's phone does not download every icon the CRM has before it can show Home; src/ui/icons.jsx is
 * the whole set, and the CRM and the Call Room add it before they draw (addIcons). A name that is not here yet asks for the whole set
 * and keeps the icon's room until it comes, so nothing moves and nothing stays blank. scripts/client-styles-test.mjs reads the names
 * the client's first page uses and fails on one that is not in this list.
 */
export const ICON_SET = {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bell01, Briefcase01, Calendar, Check, CheckCircle, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, ChevronSelectorVertical, ChevronUp, Clock, ClipboardCheck, Copy01, CreditCard01, CurrencyDollar, Download01, Eye, EyeOff, File02, File06, Folder, Grid01, Home02, Image01, InfoCircle, LayersThree01, LayoutLeft, Link01, LinkExternal01, MessageCircle01, Phone, PhoneCall01, RefreshCw01, Plus, Star01, Sun, Upload01, User01, WifiOff, XClose,
};
const waiting = new Set();
let all = null;
export function addIcons(more) { Object.assign(ICON_SET, more); waiting.forEach(again => again()); }
/** Every icon there is, asked for once. */
export const loadIcons = () => (all ||= import('./icons').then(m => addIcons(m.ICONS), () => { all = null; }));

/** Resolve an icon prop: a semantics name string, a component, or nothing. */
export function iconFor(icon) {
  if (!icon) return null;
  if (typeof icon === 'string') return ICON_SET[icon] || null;
  return icon;
}

/** Render helper: <Icon icon="Zap" size={14} /> or size="var(--v-icon-md)".
 *  SVG width/height attributes cannot hold a CSS var, so token sizes go on
 *  the style (which wins over the attributes) with a numeric attribute fallback. */
const TOKEN_PX = { 'var(--v-icon-sm)': 14, 'var(--v-icon-md)': 18, 'var(--v-icon-lg)': 24 };
export function Icon({ icon, size = 'var(--v-icon-sm)', className, style, ...rest }) {
  const Cmp = iconFor(icon);
  if (!Cmp) return typeof icon === 'string' && icon ? <Later icon={icon} size={size} className={className} style={style} {...rest} /> : null;
  const px = typeof size === 'number' ? size : TOKEN_PX[size] || 16;
  const css = typeof size === 'number' ? style : { width: size, height: size, ...style };
  return <Cmp width={px} height={px} className={className} style={css} aria-hidden="true" {...rest} />;
}

/* A name that is not here yet: the same room, empty, until the whole set is. A name nobody has draws nothing. */
function Later(props) {
  const [asked, again] = useReducer(n => n + 1, 0);
  useEffect(() => { waiting.add(again); let on = true; loadIcons().then(() => { if (on) again(); }); return () => { on = false; waiting.delete(again); }; }, []);
  if (iconFor(props.icon)) return <Icon {...props} />;
  const px = typeof props.size === 'number' ? props.size : TOKEN_PX[props.size] || 16;
  return asked ? null : <svg width={px} height={px} className={props.className} style={typeof props.size === 'number' ? props.style : { width: props.size, height: props.size, ...props.style }} aria-hidden="true" />;
}
