import { useEffect, useRef, useState } from 'react';
import Check from '@untitled-ui/icons-react/build/esm/Check';
import Camera01 from '@untitled-ui/icons-react/build/esm/Camera01';
import Plus from '@untitled-ui/icons-react/build/esm/Plus';
import Send01 from '@untitled-ui/icons-react/build/esm/Send01';
import XClose from '@untitled-ui/icons-react/build/esm/XClose';
import { COPY } from '../../shared/copy';
import { Empty, Sheet, radioKeys } from './parts';
import { ideaProgress, shortDate } from '../../lib/plannerView';
import { SUGGESTION_GOALS } from '../../shared/semantics';
import { cloudinaryEnabled, uploadToCloudinary, ACCEPT_ATTR } from '../../lib/cloudinary';

/* Ideas (Planner v2, part 1 H; Less Clutter; portal next, milestone 3). Suggest an idea opens the sheet; Your ideas is what they sent,
 * each with the four step line (Sent, Seen, In the plan, Made) and one sentence. */

const PHOTO_MAX = 3;
const SUBJECT_MAX = 120;

/** The button that opens the sheet, the same on Posts and on Your ideas. */
export const SuggestButton = ({ onClick }) => <button type="button" className="pl-btn pl-btn--secondary pl-btn--full pl-suggest" onClick={onClick}><Plus width={16} height={16} aria-hidden="true" />{COPY.planner.ideaSheet.open}</button>;

/* Suggest an idea: a sheet with the keyboard already up. The box, Post or Video as one choice, up to three photos, Send to Rob. The
 * same `suggest` write as the old composer (a subject from the first line, the rest as details, goal other). A send that failed keeps
 * every word, and in the portal so does closing it: `draft` is what it opens with, `onDraft` is told every change ({ kind, text, photos }).
 * `onPhotos` stands in for the upload in Rob's preview, which adds nothing. */
export function IdeaSheet({ onSend, onClose, onPhotos = null, draft = null, onDraft = null, practice = false }) {
  const I = COPY.planner.ideas;
  const S = COPY.planner.ideaSheet;
  const [kind, setKind] = useState(draft?.kind || 'post');
  const [text, setText] = useState(draft?.text || '');
  const [photos, setPhotos] = useState(draft?.photos || []);
  const keep = useRef(onDraft); keep.current = onDraft;
  useEffect(() => { keep.current?.({ kind, text, photos }); }, [kind, text, photos]);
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
  const body = text.trim();
  const send = async () => {
    if (!body || busy || uploading) return;
    const first = body.split('\n')[0].trim();
    const subject = first.slice(0, SUBJECT_MAX);
    const details = body === subject ? '' : body.slice(0, 1000);
    setBusy(true); setError('');
    const r = await onSend({ kind, subject, goal: 'other', details, preferredDate: '', link: '', photos });
    setBusy(false);
    if (r === true) onClose();
    else if (r !== 'preview') setError(r === 400 ? I.needSubject : r === 429 ? I.tooMany : COPY.planner.toast.failed);
  };
  const sendIt = <button type="button" className="pl-btn pl-btn--lg pl-btn--full pl-send-idea" onClick={send} disabled={!body || busy || uploading} aria-busy={busy ? 'true' : undefined}><Send01 width={18} height={18} aria-hidden="true" />{busy ? S.sending : S.send}</button>;
  return (
    <Sheet title={S.title} onClose={onClose} busy={busy} className="pl-ideasheet" foot={practice ? <><p className="tw-pline" role="note">{COPY.clientApp.tour.wontSend}</p>{sendIt}</> : sendIt}>
      <label className="v-sr-only" htmlFor="pl-idea-text">{S.title}</label>
      <div className="pl-textbox"><textarea id="pl-idea-text" ref={boxRef} className="pl-textarea pl-idea-text" rows={5} maxLength={1000} value={text} placeholder={S.placeholder} onChange={(e) => { setText(e.target.value.slice(0, 1000)); if (error) setError(''); }} /></div>
      <div className="pl-chips" role="radiogroup" aria-label={S.what} onKeyDown={radioKeys}>
        {['post', 'video'].map(k => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`pl-chip${kind === k ? ' is-on' : ''}`} onClick={() => setKind(k)}>
            {kind === k && <Check width={16} height={16} aria-hidden="true" />}{S.kinds[k]}
          </button>
        ))}
      </div>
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
      {!practice && (cloudinaryEnabled || onPhotos) && photos.length < PHOTO_MAX && (
        <button type="button" className="pl-btn pl-btn--secondary pl-addphotos" onClick={() => (onPhotos ? onPhotos() : fileRef.current?.click())} disabled={uploading} aria-busy={uploading ? 'true' : undefined}>
          <Camera01 width={16} height={16} aria-hidden="true" />{uploading ? I.uploading : S.addPhotos}
        </button>
      )}
      <input ref={fileRef} type="file" accept={ACCEPT_ATTR} multiple hidden onChange={(e) => { pickFiles(e.target.files); e.target.value = ''; }} />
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
      <ol className={`pl-ideasteps${prog.state === 'declined' ? ' is-declined' : ''}`} aria-label={I.where}>
        {prog.steps.map(st => <li key={st.id} className={`pl-ideastep${st.done ? ' is-done' : ''}`}><span className="pl-ideastep-bar" aria-hidden="true" /><span className="pl-ideastep-l">{I.steps[st.id]}{st.done && <span className="v-sr-only">, done</span>}</span></li>)}
      </ol>
      <p className="pl-idea-line">{line}</p>
      {/* What an older idea was for: the sheet does not ask any more, so a new one says its own words and nothing else. */}
      {goal && s.goal !== 'other' && <p className="pl-muted">{[I.kinds[s.kind] || I.kinds.post, goal.label].join(', ')}</p>}
    </li>
  );
}

/** Your ideas: what they sent and where each one is, then Suggest an idea (`onAdd`; none where nothing may be written). */
export default function IdeasScreen({ suggestions, onAdd = null }) {
  return (
    <>
      {suggestions.length
        ? <ul className="pl-rows pl-ideas">{suggestions.map(s => <Idea key={s.id} s={s} />)}</ul>
        : <Empty {...COPY.planner.ideasNone} kind="ideas" />}
      {onAdd && <SuggestButton onClick={onAdd} />}
    </>
  );
}
