import { useEffect, useRef, useState } from 'react';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Camera01 from '@untitled-ui/icons-react/build/esm/Camera01';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';
import Send01 from '@untitled-ui/icons-react/build/esm/Send01';
import { COPY } from '../../shared/copy';
import { Empty, Sheet } from './parts';
import { ideaProgress, shortDate } from '../../lib/plannerView';
import { SUGGESTION_GOALS } from '../../shared/semantics';
import { cloudinaryEnabled, uploadToCloudinary, ACCEPT_ATTR } from '../../lib/cloudinary';

/* Ideas (Planner v2, part 1 H; Less Clutter). The composer is the + now (IdeaSheet); Your ideas is their ideas as flat rows, each
 * with the four step line (Sent, Seen, In the plan, Made) and one sentence. */

const PHOTO_MAX = 3;
const SUBJECT_MAX = 120;

/* Suggest an idea (Less Clutter: the + beside the tabs): a sheet over the current screen with the keyboard already up. X, "Your idea"
 * and a send button in its head; the box; then Add photos and Post or Video as one choice. The same `suggest` write as the old
 * composer (a subject from the first line, the rest as details, goal other). */
export function IdeaSheet({ onSend, onClose }) {
  const I = COPY.planner.ideas;
  const S = COPY.planner.ideaSheet;
  const [kind, setKind] = useState('post');
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const boxRef = useRef(null);
  useEffect(() => { const t = setTimeout(() => boxRef.current?.focus(), 80); return () => clearTimeout(t); }, []);
  const pickFiles = async (files) => {
    const list = Array.from(files || []).slice(0, Math.max(0, PHOTO_MAX - photos.length));
    if (!list.length) return;
    setUploading(true); setError('');
    const got = [];
    for (const f of list) {
      const r = await uploadToCloudinary(f);
      if (r.url) got.push(r.url);
      else { setError(`${I.uploadFailed} ${r.error || ''}`.trim()); break; }
    }
    setPhotos(p => [...p, ...got].slice(0, PHOTO_MAX));
    setUploading(false);
  };
  const send = async () => {
    const body = text.trim();
    if (!body) { setError(I.needSubject); boxRef.current?.focus(); return; }
    const first = body.split('\n')[0].trim();
    const subject = first.slice(0, SUBJECT_MAX);
    const details = body === subject ? '' : body.slice(0, 1000);
    setBusy(true); setError('');
    const r = await onSend({ kind, subject, goal: 'other', details, preferredDate: '', link: '', photos });
    setBusy(false);
    if (r === true) onClose();
    else setError(r === 400 ? I.needSubject : r === 429 ? I.tooMany : COPY.planner.toast.failed);
  };
  return (
    <Sheet title={S.title} onClose={onClose} busy={busy} className="pl-ideasheet" confirm={{ label: S.send, onClick: send, disabled: uploading, icon: <Send01 width={20} height={20} aria-hidden="true" /> }}>
      <label className="v-sr-only" htmlFor="pl-idea-text">{S.title}</label>
      <textarea id="pl-idea-text" ref={boxRef} className="pl-textarea pl-idea-text" rows={5} maxLength={1000} value={text} placeholder={S.placeholder} onChange={(e) => { setText(e.target.value.slice(0, 1000)); if (error) setError(''); }} />
      {photos.length > 0 && (
        <div className="pl-photos" role="group" aria-label={S.addPhotos}>
          {photos.map((u, i) => (
            <span key={u} className="pl-photo">
              <img src={u} alt="" width={64} height={64} loading="lazy" decoding="async" />
              <button type="button" className="pl-photo-x" onClick={() => setPhotos(p => p.filter((_, j) => j !== i))} aria-label={I.removePhoto(i + 1)}><XClose width={14} height={14} aria-hidden="true" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="pl-idea-foot">
        {cloudinaryEnabled && photos.length < PHOTO_MAX && (
          <button type="button" className="pl-btn pl-btn--secondary" onClick={() => fileRef.current?.click()} disabled={uploading} aria-busy={uploading ? 'true' : undefined}>
            <Camera01 width={16} height={16} aria-hidden="true" />{uploading ? I.uploading : S.addPhotos}
          </button>
        )}
        <div className="pl-chips" role="radiogroup" aria-label={S.what}>
          {['post', 'video'].map(k => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={`pl-chip${kind === k ? ' is-on' : ''}`} onClick={() => setKind(k)}>
              {kind === k && <Check width={14} height={14} aria-hidden="true" />}{S.kinds[k]}
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept={ACCEPT_ATTR} multiple hidden onChange={(e) => { pickFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {error && <p className="pl-formerr" role="alert">{error}</p>}
    </Sheet>
  );
}

function Idea({ s }) {
  const I = COPY.planner.ideas;
  const prog = ideaProgress(s);
  const goal = SUGGESTION_GOALS.find(g => g.id === s.goal);
  const line = prog.state === 'declined' ? (s.note || I.line.declined) : I.line[prog.state];
  return (
    <li className="pl-idea">
      <div className="pl-card-head">
        <p className="pl-idea-subject">{s.subject}</p>
        <span className="pl-muted">{shortDate(String(s.createdAt || '').slice(0, 10))}</span>
      </div>
      <div className="pl-pills">
        <span className="pl-pill pl-pill--outline">{I.kinds[s.kind] || I.kinds.post}</span>
        {goal && s.goal !== 'other' && <span className="pl-pill pl-pill--outline">{goal.label}</span>}
      </div>
      <ol className={`pl-ideasteps${prog.state === 'declined' ? ' is-declined' : ''}`} aria-label={I.where}>
        {prog.steps.map(st => <li key={st.id} className={`pl-ideastep${st.done ? ' is-done' : ''}`}><span className="pl-ideastep-bar" aria-hidden="true" /><span className="pl-ideastep-l">{I.steps[st.id]}{st.done && <span className="v-sr-only">, done</span>}</span></li>)}
      </ol>
      <p className="pl-idea-line">{line}</p>
    </li>
  );
}

/* Your ideas (Less Clutter: a row on Settings, its own focused page): what they sent and where each one is. The composer is the + now. */
export default function IdeasScreen({ suggestions }) {
  return suggestions.length
    ? <ul className="pl-rows pl-ideas">{suggestions.map(s => <Idea key={s.id} s={s} />)}</ul>
    : <Empty {...COPY.planner.ideasNone} kind="ideas" />;
}
