import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageShell, ScrollArea, Stack, Row, Card, Button, IconButton, Chip, Input, Textarea, Select, Toggle, Pill, Sheet, Icon, EmptyState, ErrorState, SkeletonBlock, SkeletonText, SegmentedControl, useToast, useConfirm, useMediaQuery } from '../ui';
import { useTopBar } from '../shell/ShellContext';
import { usePushRel } from '../shell/nav-history';
import { apiFetch } from '../shared/api';
import { previewPath } from '../lib/adminPaths';
import { normalizeBrandColor, luminance } from '../shared/color';
import { LAYOUT_CAPS, TAB_ICONS, TAB_ICON_GLYPH, buttonActionOf, CARD_LABEL } from '../shared/portalBlocks';
import { portalFirstName } from '../shared/portalModules';
import { portalCardsNow } from '../lib/portal';
import { formsApi } from '../lib/formsApi';
import { useAutoSave } from '../lib/useAutoSave';
import { SaveChip, saveBarStyles } from '../components/SaveBar';
import ImageField from '../components/ImageField';
import PickTasksLink from '../components/PickTasksLink';
import { COPY } from '../shared/copy';
import {
  accountOf, linkable, businessDraft, mainDraft, saveBody, draftKey, canAddTab, addTab, renameTab, deleteTab, canAddBlock, newBlock, addBlock,
  updateBlock, removeBlock, moveBlock, setAction, blockRow, blockGroups, actionOptions, cardOptions, lookFields, swatchesFor, templatesFor,
  fromTemplate, asTemplate, previewRel, stepsSet, stepAdd, stepRemove, stepLineSet, stepLinesOf, blockHidden,
  tipsOnOf, setTipsOn, hasOwnTips, resetTips, stockTipKey, tabIsLong,
} from '../lib/portalBuilder';

/* The portal builder (/clients/:id/portal, a sub screen of the record; docs/PORTAL-DESIGN.md, "The builder"). Rob builds every
 * portal on a client's account from blocks: the Main portal (two or more businesses), and each business's own. One draft for the
 * portal on screen, saved by itself (useAutoSave and the SaveChip) through call-leads' `action: 'portal'` ops, where
 * sanitizeLayout is the schema; the pure edits are src/lib/portalBuilder.js. The account itself (Add a business, Show it, take it
 * off) writes at once, with a toast. Nothing here sends: the client sees a change the next time the app opens.
 * A computer shows the client's app beside the builder (the read only preview, /preview/portal/:id, following the portal and the
 * tab on screen after each save); a phone opens it from Preview in the top bar. */
const C = COPY.portalBuilder;
const B = COPY.clientApp.built.builder; // Start open and the note on a long tab (portal next)
const TIPS = COPY.clientApp.tips; // the stock tips her app shows (inline forms job), the Tip field's placeholder
const FIX_LABEL = { review: C.fixReview, files: C.fixFiles, form: C.fixForm, call: C.fixCall };
/* Preview exact job: a Steps block's line per step (Rob's words; the lead may move these into COPY.portalBuilder). */
const STEP_LINE_MAX = LAYOUT_CAPS.stepLine || 160;
const STEP_LINE = { label: 'What happens in this step', hint: (n) => `Optional. They see it when they tap this step. ${n} of ${STEP_LINE_MAX}` };
const CALL = '/api/admin/call-leads';
const SPLIT = '(min-width: 1100px)';

function Badge({ look, size = 40 }) {
  const hex = normalizeBrandColor(look?.color).hex;
  const light = hex ? luminance(hex) > 0.18 : false;
  return <span className={`ptb-badge${hex ? ' has-c' : ''}${light ? ' is-light' : ''}`} style={{ '--ptb-size': `${size}px`, ...(hex ? { '--ptb-c': hex } : {}) }} aria-hidden="true">{look?.initials || 'V'}</span>;
}

function BuilderSkeleton() {
  return (
    <Stack gap={4} aria-busy="true">
      <Card><SkeletonText lines={2} /><SkeletonBlock height={56} /><SkeletonBlock height={56} /></Card>
      <Card><SkeletonText lines={1} /><SkeletonBlock height={44} /></Card>
      <Card><SkeletonText lines={1} /><SkeletonBlock height={64} /><SkeletonBlock height={64} /><SkeletonBlock height={64} /></Card>
    </Stack>
  );
}

/* ---- Sheets ---- */

/** Show tips and Reset tips (inline forms job): the portal's switch, and every block's own tip back to the standard one. */
function TipsControls({ on, onTips, canReset, onReset }) {
  return (
    <>
      <Toggle label={C.tipsOn} description={on ? C.tipsOnLine : C.tipsOffLine} checked={on} onChange={onTips} className="ptb-tips" data-edit="tips-on" />
      <Button variant="ghost" icon="RefreshCw01" onClick={onReset} disabled={!canReset} className="ptb-reset-tips" data-edit="reset-tips">{C.resetTips}</Button>
    </>
  );
}

function DetailsSheet({ open, onClose, which, biz, draft, setDraft, onShown, onUnlink, home, tips }) {
  if (which === 'main') {
    return (
      <Sheet open={open} onClose={onClose} title={C.headerText} footer={<Button full onClick={onClose}>{C.done}</Button>}>
        <Stack gap={3}>
          <Input label={C.greet} value={draft.greet} maxLength={LAYOUT_CAPS.greet} placeholder={`Hi ${portalFirstName(home) || 'there'}`} onChange={(e) => setDraft(d => ({ ...d, greet: e.target.value }))} className="ptb-greet" />
          <Textarea label={C.intro} rows={2} value={draft.intro} maxLength={LAYOUT_CAPS.intro} placeholder={C.introPh} onChange={(e) => setDraft(d => ({ ...d, intro: e.target.value }))} className="ptb-intro" />
          {tips && <TipsControls {...tips} />}
        </Stack>
      </Sheet>
    );
  }
  if (!biz) return null;
  const f = lookFields(biz.lead, draft.look);
  const setLook = (p) => setDraft(d => ({ ...d, look: { ...d.look, ...p } }));
  const swatches = swatchesFor(biz.lead);
  return (
    <Sheet open={open} onClose={onClose} title={C.details} footer={<Button full onClick={onClose}>{C.done}</Button>}>
      <Stack gap={3}>
        {!biz.home && <Toggle label={C.showIt} description={biz.shown ? C.showOn : C.showOff} checked={biz.shown} onChange={onShown} className="ptb-shown" />}
        <Row gap={3} align="center"><Badge look={{ ...f.badge, initials: draft.look.initials || f.placeholder.initials, color: draft.look.color || f.badge.color }} size={48} /><span className="ptb-muted">{C.badgeLine}</span></Row>
        <Input label={C.name} value={f.short} maxLength={LAYOUT_CAPS.short} placeholder={f.placeholder.short} onChange={(e) => setLook({ short: e.target.value })} className="ptb-short" />
        <Input label={C.status} value={f.status} maxLength={LAYOUT_CAPS.status} placeholder={f.placeholder.status} onChange={(e) => setLook({ status: e.target.value })} className="ptb-status" />
        <Input label={C.initials} value={f.initials} maxLength={LAYOUT_CAPS.initials} placeholder={f.placeholder.initials} onChange={(e) => setLook({ initials: e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() })} className="ptb-initials" />
        <div className="ptb-swatches" role="radiogroup" aria-label={C.color}>
          <span className="v-field-label ptb-label" aria-hidden="true">{C.color}</span>
          <div className="ptb-swatch-row">
            {swatches.map((hex, i) => (
              <button key={hex} type="button" role="radio" aria-checked={draft.look.color === hex} aria-label={i >= 6 ? C.brandColor : `${C.color} ${i + 1}`} title={i >= 6 ? C.brandColor : hex}
                className={`ptb-swatch${draft.look.color === hex ? ' is-on' : ''}`} style={{ '--ptb-c': hex }} onClick={() => setLook({ color: draft.look.color === hex ? '' : hex })}>
                {draft.look.color === hex && <Icon icon="Check" size="var(--v-icon-sm)" />}
              </button>
            ))}
          </div>
        </div>
        {tips && <TipsControls {...tips} />}
        {!biz.home && <Button variant="ghost" icon="Trash01" onClick={onUnlink} className="ptb-unlink">{C.unlink}</Button>}
      </Stack>
    </Sheet>
  );
}

function TabSheet({ open, onClose, tab, canDelete, onSet, onDelete }) {
  if (!tab) return null;
  return (
    <Sheet open={open} onClose={onClose} title={C.renameTab} footer={<Button full onClick={onClose}>{C.done}</Button>}>
      <Stack gap={3}>
        <Input label={C.tabName} value={tab.name} maxLength={LAYOUT_CAPS.tabName} onChange={(e) => onSet({ name: e.target.value })} className="ptb-tabname" />
        <div role="radiogroup" aria-label={C.tabIcon} className="ptb-icons">
          <span className="v-field-label ptb-label" aria-hidden="true">{C.tabIcon}</span>
          <div className="ptb-icon-row">
            {TAB_ICONS.map(i => (
              <button key={i} type="button" role="radio" aria-checked={tab.icon === i} aria-label={i} title={i} className={`ptb-icon${tab.icon === i ? ' is-on' : ''}`} onClick={() => onSet({ icon: i })}>
                <Icon icon={TAB_ICON_GLYPH[i]} size="var(--v-icon-md)" />
              </button>
            ))}
          </div>
        </div>
        <Button variant="ghost" icon="Trash01" disabled={!canDelete} onClick={onDelete} className="ptb-tab-del">{C.deleteTab}</Button>
        {!canDelete && <p className="ptb-muted">{C.lastTab}</p>}
      </Stack>
    </Sheet>
  );
}

/* The Steps block (portal fixes, M2): each label on its own line, two to eight, and the step they are on. Under each label, one
   optional line (preview exact job): what happens in that step, which they read when they tap it; it moves with its step. */
function StepsEdit({ b, onSet }) {
  const steps = Array.isArray(b.steps) ? b.steps : [];
  const lines = stepLinesOf(b);
  const set = (p) => onSet(stepsSet(b, p));
  return (
    <fieldset className="ptb-steps" data-edit="steps">
      <legend className="v-field-label">{C.stepsLabel}</legend>
      {steps.map((st, i) => (
        <div key={i} className="ptb-step">
          <Row gap={2} className="ptb-step-row">
            <Input label={C.stepN(i + 1)} value={st} maxLength={LAYOUT_CAPS.step} onChange={(e) => set({ steps: steps.map((x, j) => (j === i ? e.target.value : x)) })} className="ptb-step-in" />
            {steps.length > 2 && <IconButton icon="Trash01" label={C.stepRemove(i + 1)} title={C.stepRemove(i + 1)} variant="ghost" onClick={() => onSet(stepRemove(b, i))} />}
          </Row>
          <Textarea label={STEP_LINE.label} rows={2} value={lines[i] || ''} maxLength={STEP_LINE_MAX} hint={STEP_LINE.hint((lines[i] || '').length)} onChange={(e) => onSet(stepLineSet(b, i, e.target.value))} className="ptb-step-line" data-edit="step-line" />
        </div>
      ))}
      {steps.length < LAYOUT_CAPS.steps && <Button variant="ghost" icon="Plus" onClick={() => onSet(stepAdd(b))} className="ptb-step-add">{C.stepAdd}</Button>}
      <Select label={C.stepNow} value={String(b.current || 0)} onChange={(e) => set({ current: Number(e.target.value) })} options={steps.map((st, i) => ({ id: String(i), label: `${i + 1}. ${st || C.stepN(i + 1)}` }))} className="ptb-step-now" />
    </fieldset>
  );
}

/* Inline forms job (docs/FORMS-CONTRACT.md, "Placed in her app"): a form block's form is open to them in their app as soon as the
 * layout saves; placing sends nothing. Let them know is the one push, and only after its confirm (formsApi.notify). */
function PlacedFormLine({ formId }) {
  const P = COPY.placedForm;
  const toast = useToast();
  const [confirm, confirmEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const tell = async () => {
    if (busy || !(await confirm({ title: P.confirmTitle, body: P.confirmBody, confirmLabel: P.confirmYes }))) return;
    setBusy(true);
    const r = await formsApi.notify(formId);
    setBusy(false);
    if (!r.ok) { toast.error(r.data?.error || P.failed); return; }
    toast.success(r.data?.delivered ? P.sent : P.noDevice);
  };
  return (
    <Stack gap={2} align="start" className="ptb-placed" data-placed="line">
      <p className="ptb-muted">{P.line}</p>
      <Button variant="secondary" icon="Bell01" onClick={tell} loading={busy} data-placed="notify">{P.notify}</Button>
      {confirmEl}
    </Stack>
  );
}

function BlockSheet({ open, onClose, block, which, forms, formsState, businesses, onSet, onRemove, hidden = null, onFix, inline = false, taskBiz = '' }) {
  if (!block) return null;
  const b = block;
  const act = b.type === 'button' ? buttonActionOf(b.action) : null;
  const hasTitle = b.type !== 'text' && b.type !== 'divider';
  const hasWords = b.type !== 'heading' && b.type !== 'divider' && b.type !== 'steps';
  const titlePh = b.type === 'card' ? CARD_LABEL[b.ref] || '' : b.type === 'form' ? (forms.find(f => f.id === b.ref)?.title || '') : '';
  const stock = TIPS[stockTipKey(b, forms)] || '';
  return (
    <Wrap inline={inline} open={open} onClose={onClose} title={blockRow(b).kind}>
      <Stack gap={3} className="ptb-block-form">
        {hidden && <div className="ptb-hidden" role="status" data-hidden="true"><p className="ptb-hidden-t">{C.hiddenUntil(hidden.why)}</p>{hidden.fix && <Button variant="secondary" size="sm" onClick={() => onFix?.(hidden.fix)} data-fix={hidden.fix}>{FIX_LABEL[hidden.fix]}</Button>}</div>}
        {b.type === 'card' && <Select label={C.whichCard} value={b.ref} onChange={(e) => onSet({ ref: e.target.value })} options={cardOptions()} className="ptb-card-ref" />}
        {b.type === 'form' && (formsState === 'error' ? <ErrorState title={C.formsError} description={C.tryAgain} />
          : forms.length ? <Select label={C.whichForm} value={b.ref} onChange={(e) => onSet({ ref: e.target.value })} options={[{ id: '', label: C.pickForm }, ...forms.map(f => ({ id: f.id, label: f.title || 'Untitled form' }))]} className="ptb-form-ref" />
            : <p className="ptb-muted">{formsState === 'loading' ? C.formsLoading : C.noForms}</p>)}
        {b.type === 'form' && !hidden && b.ref && forms.some(f => f.id === b.ref) && <PlacedFormLine formId={b.ref} />}
        {b.type === 'form' && <Toggle label={B.startOpen} description={b.startOpen ? B.startOpenOn : B.startOpenOff} checked={b.startOpen === true} onChange={(on) => onSet({ startOpen: on })} className="ptb-start-open" data-edit="start-open" />}
        {b.type === 'steps' && <StepsEdit b={b} onSet={onSet} />}
        {b.type === 'tasks' && <Toggle label={C.showRobTasks} description={b.hideRob ? C.showRobOff : C.showRobOn} checked={!b.hideRob} onChange={(on) => onSet({ hideRob: !on })} className="ptb-show-rob" data-edit="show-rob" />}
        {b.type === 'tasks' && <PickTasksLink biz={taskBiz} />}
        {b.type === 'picture' && <div className="v-field"><span className="v-field-label">{C.picture}</span><ImageField value={b.url} label={C.picture} placeholder="https://res.cloudinary.com/..." onSave={(v) => onSet({ url: v })} /></div>}
        {hasTitle && <Input label={C.titleSees} value={b.title} maxLength={LAYOUT_CAPS.title} placeholder={titlePh} hint={b.type === 'card' || b.type === 'form' ? C.titleKeep : undefined} onChange={(e) => onSet({ title: e.target.value })} className="ptb-title" />}
        {hasWords && <Textarea label={C.wordsUnder} rows={3} value={b.text} maxLength={LAYOUT_CAPS.text} onChange={(e) => onSet({ text: e.target.value })} className="ptb-text" />}
        {b.type !== 'divider' && <Input label={C.tipField} value={b.tip || ''} maxLength={LAYOUT_CAPS.tip} placeholder={stock || C.tipNone} hint={C.tipHint(String(b.tip || '').length, LAYOUT_CAPS.tip)} onChange={(e) => onSet({ tip: e.target.value })} className="ptb-tip" data-edit="tip" />}
        {b.type === 'button' && (
          <>
            <Input label={C.buttonWords} value={b.label} maxLength={LAYOUT_CAPS.label} placeholder={act?.word || ''} onChange={(e) => onSet({ label: e.target.value })} className="ptb-label-in" />
            <Select label={C.whenTap} value={b.action} onChange={(e) => onSet(setAction(b, e.target.value))} options={actionOptions(which)} className="ptb-action" />
            {(act?.needs === 'url' || act?.needs === 'url?') && <Input label={act.needs === 'url' ? C.link : C.linkOptional} type="url" value={b.url} maxLength={LAYOUT_CAPS.url} placeholder="https://..." hint={act.needs === 'url?' ? C.calendlyHint : undefined} onChange={(e) => onSet({ url: e.target.value })} className="ptb-url" />}
            {act?.needs === 'phone?' && <Input label={C.phoneOptional} type="tel" value={b.ref} maxLength={20} placeholder={C.phonePh} onChange={(e) => onSet({ ref: e.target.value })} className="ptb-phone" />}
            {act?.needs === 'form' && (forms.length ? <Select label={C.whichForm} value={b.ref} onChange={(e) => onSet({ ref: e.target.value })} options={[{ id: '', label: C.pickForm }, ...forms.map(f => ({ id: f.id, label: f.title || 'Untitled form' }))]} className="ptb-form-ref" /> : <p className="ptb-muted">{formsState === 'loading' ? C.formsLoading : C.noForms}</p>)}
            {act?.needs === 'business' && <Select label={C.whichBusiness} value={b.ref} onChange={(e) => onSet({ ref: e.target.value })} options={[{ id: '', label: C.pickBusiness }, ...businesses.map(x => ({ id: x.id, label: x.look.short }))]} className="ptb-biz-ref" />}
          </>
        )}
        <Button variant="ghost" icon="Trash01" onClick={onRemove} className="ptb-remove">{C.removeBlock}</Button>
      </Stack>
    </Wrap>
  );
}
/** A block's editor: a sheet on a phone, the panel under its row in the middle pane on a computer (portal fixes, M4). */
function Wrap({ inline, open, onClose, title, children }) {
  if (!inline) return <Sheet open={open} onClose={onClose} title={title} footer={<Button full onClick={onClose}>{C.done}</Button>}>{children}</Sheet>;
  return (
    <div className="ptb-inline" role="region" aria-label={title} data-inline-editor="">
      <Row gap={2} align="center" justify="between"><h3 className="ptb-h">{title}</h3><Button variant="secondary" size="sm" icon="Check" onClick={onClose} className="ptb-inline-done">{C.done}</Button></Row>
      {children}
    </div>
  );
}

/* The live preview (portal fixes, M4): the client's app in a frame, Phone (390 by 844) or Computer (1280 by 800), scaled down to
   fit the pane and never up, following the portal and the tab on screen. It is the read only preview, so nothing in it writes. */
const DEVICES = { phone: { w: 390, h: 844 }, computer: { w: 1280, h: 800 } };
function PreviewFrame({ src, title, rel, device, onDevice, empty }) {
  const host = useRef(null);
  const [scale, setScale] = useState(1);
  const d = DEVICES[device] || DEVICES.phone;
  useEffect(() => {
    const el = host.current; if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const fit = () => { const r = el.getBoundingClientRect(); setScale(Math.min(1, r.width / d.w, r.height / d.h) || 1); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [d.w, d.h]);
  return (
    <div className="ptb-pv">
      <SegmentedControl label={C.previewSize} value={device} onChange={onDevice} size="sm" options={[{ id: 'phone', label: C.phone }, { id: 'computer', label: C.computer }]} className="ptb-pv-switch" />
      <div className="ptb-pv-host" ref={host} data-device={device}>
        {empty || <div className="ptb-pv-box" style={{ width: `${d.w * scale}px`, height: `${d.h * scale}px` }}>
          <iframe src={src} title={title} className="ptb-frame ptb-pv-frame" data-preview={rel} data-device={device} style={{ width: `${d.w}px`, height: `${d.h}px`, transform: `scale(${scale})` }} />
        </div>}
      </div>
    </div>
  );
}

function AddBlockSheet({ open, onClose, which, full, templates, onAdd, onTemplate }) {
  const groups = blockGroups(which);
  return (
    <Sheet open={open} onClose={onClose} title={C.addBlock} tall>
      <Stack gap={4} className="ptb-add">
        {full && <p className="ptb-muted" role="status">{C.full}</p>}
        {groups.map(g => (
          <section key={g.id} aria-labelledby={`ptb-g-${g.id}`}>
            <h3 className="ptb-group-h" id={`ptb-g-${g.id}`}>{g.label}</h3>
            <div className="ptb-grid">
              {g.types.map(t => (
                <button key={t.id} type="button" className="ptb-tile" disabled={full} data-add={t.id} onClick={() => onAdd(t.id)}>
                  <span className="ptb-tile-ic"><Icon icon={t.icon} size="var(--v-icon-md)" /></span>
                  <span className="ptb-tile-t">{t.label}</span>
                  <span className="ptb-tile-l">{t.line}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {templates.length > 0 && (
          <section aria-labelledby="ptb-g-tpl">
            <h3 className="ptb-group-h" id="ptb-g-tpl">{C.templates}</h3>
            <div className="ptb-grid">
              {templates.map(t => (
                <button key={t.id} type="button" className="ptb-tile" data-template={t.id} onClick={() => onTemplate(t)}>
                  <span className="ptb-tile-ic"><Icon icon="LayoutAlt01" size="var(--v-icon-md)" /></span>
                  <span className="ptb-tile-t">{t.name}</span>
                  <span className="ptb-tile-l">{C.templateLine(t.layout.tabs.length, t.layout.tabs.reduce((n, x) => n + x.blocks.length, 0))}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </Stack>
    </Sheet>
  );
}

function AddBusinessSheet({ open, onClose, candidates, onPick, onCreate, busy }) {
  const [how, setHow] = useState('pick');
  const [q, setQ] = useState('');
  const [business, setBusiness] = useState('');
  const [name, setName] = useState('');
  const list = useMemo(() => { const s = q.trim().toLowerCase(); return candidates.filter(l => !s || `${l.business || ''} ${l.askFor || ''}`.toLowerCase().includes(s)).slice(0, 12); }, [candidates, q]);
  return (
    <Sheet open={open} onClose={onClose} title={C.addBusiness} tall
      footer={how === 'new' ? <Button full loading={busy} disabled={!business.trim()} onClick={() => onCreate({ business: business.trim(), name: name.trim() })} className="ptb-create">{C.addIt}</Button> : undefined}>
      <Stack gap={3}>
        <SegmentedControl label={C.addBusiness} value={how} onChange={setHow} options={[{ id: 'pick', label: C.pickOne }, { id: 'new', label: C.makeOne }]} />
        {how === 'pick' ? (
          <>
            <Input label={C.find} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={C.findPh} className="ptb-find" />
            {list.length ? (
              <ul className="ptb-pick" aria-label={C.pickOne}>
                {list.map(l => (
                  <li key={l._id}><button type="button" className="ptb-pick-row" disabled={busy} onClick={() => onPick(l)} data-pick={l._id}>
                    <span className="ptb-pick-t">{l.business || l.askFor || 'Unnamed'}</span>
                    <span className="ptb-muted">{[l.askFor, l.stage].filter(Boolean).join(', ')}</span>
                  </button></li>
                ))}
              </ul>
            ) : <p className="ptb-muted">{q.trim() ? C.noMatch(q.trim()) : C.noCandidates}</p>}
          </>
        ) : (
          <>
            <Input label={C.businessName} value={business} maxLength={120} onChange={(e) => setBusiness(e.target.value)} placeholder="Thomas Trucking" className="ptb-new-biz" />
            <Input label={C.contactName} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={C.contactPh} className="ptb-new-name" />
            <p className="ptb-muted">{C.newLine}</p>
          </>
        )}
      </Stack>
    </Sheet>
  );
}

function TemplateSheet({ open, onClose, onSave, busy }) {
  const [name, setName] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title={C.saveTemplate} footer={<Button full loading={busy} disabled={!name.trim()} onClick={() => onSave(name.trim())} className="ptb-tpl-save">{C.save}</Button>}>
      <Input label={C.templateName} value={name} maxLength={LAYOUT_CAPS.templateName} onChange={(e) => setName(e.target.value)} placeholder={C.templatePh} className="ptb-tpl-name" />
      <p className="ptb-muted">{C.templateCopy}</p>
    </Sheet>
  );
}

/* ---- The page ---- */

export default function AdminPortalBuilder({ leadId = '', leads = [], projects = [], posts = [], sets = [], loading = false, error = '', onRetry, leadOps, onBack }) {
  const toast = useToast();
  const [confirm, confirmEl] = useConfirm();
  const split = useMediaQuery(SPLIT);
  const [device, setDevice] = useState('phone'); // the preview's size: phone or computer
  const acct = useMemo(() => accountOf(leads, leadId), [leads, leadId]);
  const home = acct?.home || null;
  const [sel, setSel] = useState('');
  const which = sel === 'main' ? 'main' : 'business';
  const biz = acct?.businesses.find(b => b.id === sel) || null;
  const selLead = which === 'main' ? home : biz?.lead || null;
  /* Pick tasks (inline forms job): the Portal tasks page opens on this business when the account shows two or more. */
  const taskBiz = which === 'business' && biz?.shown && (acct?.businesses || []).filter(b => b.shown).length > 1 ? String(biz.id) : '';
  /* The portal on screen: the Main portal first when there is one, else the business the record is (or the home). */
  useEffect(() => {
    if (!acct) return;
    if (sel === 'main' ? acct.hasMain : acct.businesses.some(b => b.id === sel)) return;
    setSel(acct.focus !== String(home._id) ? acct.focus : acct.hasMain ? 'main' : String(home._id));
  }, [acct, sel, home]);

  /* One draft, the portal on screen's; `base` is what was last saved (or read). */
  const [draft, setDraft] = useState(null);
  const [draftSel, setDraftSel] = useState(''); // whose draft it is: a switch draws the skeleton until the new one is read
  const [base, setBase] = useState('');
  const [saving, setSaving] = useState(false);
  const [tabId, setTabId] = useState('');
  const draftFor = useCallback((s) => (s === 'main' ? mainDraft(home) : businessDraft(acct?.businesses.find(b => b.id === s)?.lead)), [home, acct]);
  const loadedFor = useRef('');
  useEffect(() => {
    if (!sel || !acct || loadedFor.current === sel) return;
    loadedFor.current = sel;
    const d = draftFor(sel);
    setDraft(d); setDraftSel(sel); setBase(draftKey(d)); setTabId(d.layout.tabs[0]?.id || '');
  }, [sel, acct, draftFor]);
  const dirty = !!draft && draftSel === sel && draftKey(draft) !== base;
  const [previewKey, setPreviewKey] = useState(0);
  const save = useCallback(async ({ quiet } = {}) => {
    if (!draft || !home || !draftSel) return true;
    const dw = draftSel === 'main' ? 'main' : 'business';
    const id = dw === 'main' ? String(home._id) : draftSel;
    const sent = draft;
    setSaving(true);
    const r = await apiFetch(CALL, { method: 'PATCH', body: saveBody(id, dw, sent) });
    setSaving(false);
    if (!r.ok) { if (!quiet) toast.error(r.data?.error || C.notSaved); return false; }
    setBase(draftKey(sent));
    const target = dw === 'main' ? home : acct?.businesses.find(b => b.id === draftSel)?.lead;
    if (target) leadOps?.applyLocal?.(target._id, { portal: { ...(target.portal || {}), ...(dw === 'main' ? { main: r.data.main } : { layout: r.data.layout, look: r.data.look }) } });
    setDraft(d => (d && d === sent ? { ...d, custom: true } : d));
    setPreviewKey(k => k + 1);
    return true;
  }, [draft, draftSel, home, acct, leadOps, toast]);
  const status = useAutoSave({ dirty, saving, save, watch: draft });
  const flush = async () => (dirty ? save() : true);
  const pick = async (s) => { if (s === sel) return; await flush(); loadedFor.current = ''; setSel(s); };
  const leave = async () => { await flush(); onBack?.(); };

  /* The forms of the record on screen, for a form block and a form button. */
  const [forms, setForms] = useState({ list: [], state: 'idle' });
  const formsLead = selLead ? String(selLead._id) : '';
  useEffect(() => {
    if (!formsLead) return undefined;
    let on = true;
    setForms({ list: [], state: 'loading' });
    formsApi.list(formsLead).then(r => { if (on) setForms(r.ok ? { list: (r.data?.forms || []).filter(f => f.status !== 'closed').map(f => ({ id: String(f.id || f._id), title: f.title, status: f.status || 'draft', kind: f.kind === 'ask' ? 'ask' : '' })), state: 'ready' } : { list: [], state: 'error' }); });
    return () => { on = false; };
  }, [formsLead]);
  /* My saved portals. */
  const [templates, setTemplates] = useState([]);
  useEffect(() => { let on = true; apiFetch(`${CALL}?portalTemplates=1`, { fresh: true }).then(r => { if (on && r.ok) setTemplates(r.data?.templates || []); }); return () => { on = false; }; }, []);

  const [sheet, setSheet] = useState(''); // details | tab | block | add | biz | template | preview
  const [blockId, setBlockId] = useState('');
  const [busy, setBusy] = useState('');
  const close = () => setSheet('');

  const layout = draft?.layout || { tabs: [] };
  const tab = layout.tabs.find(t => t.id === tabId) || layout.tabs[0] || null;
  const tid = tab?.id || '';
  const edit = (fn) => setDraft(d => ({ ...d, layout: fn(d.layout) }));
  /* Tips (inline forms job): the switch and Reset tips are edits to the draft like any other, so the autosave writes them. */
  const tipsProps = draft ? {
    on: tipsOnOf(which, draft), canReset: hasOwnTips(draft.layout),
    onTips: (on) => setDraft(d => setTipsOn(which, d, on)),
    onReset: () => { const before = draft.layout; edit(l => resetTips(l)); toast.undo(C.resetTipsDone, () => edit(() => before), { seconds: 6 }); },
  } : null;
  const block = tab?.blocks.find(b => b.id === blockId) || null;
  const liveCards = useMemo(() => (selLead && which === 'business' ? portalCardsNow(selLead, { projects: projects.filter(p => String(p.leadId) === String(selLead._id)), posts, sets }).filter(Boolean).map(c => c.id) : null), [selLead, which, projects, posts, sets]);
  /* Unready blocks (portal fixes, M2): the one fix for what keeps a block off their side. A form opens the block's own sheet on its
     picker; the review link and a Drive folder live on the record; a call is booked from the Calendar's New meeting. */
  const pushRel = usePushRel();
  const fixBlock = async (b, fix) => {
    if (fix === 'form') { setBlockId(b.id); setSheet('block'); return; }
    await flush();
    if (fix === 'call') pushRel('/calendar');
    else if (selLead) pushRel(`/clients/${encodeURIComponent(String(selLead._id))}`);
  };

  /* ---- The account's writes (at once, each with a toast) ---- */
  const op = async (body, ok) => {
    const r = await apiFetch(CALL, { method: 'PATCH', body: { action: 'portal', id: String(home._id), ...body } });
    if (!r.ok) { toast.error(r.data?.error || C.notSaved); return null; }
    await leadOps?.reload?.();
    if (ok) ok(r.data);
    return r.data;
  };
  const setShown = async (on) => {
    if (!biz) return;
    setBusy('shown');
    const done = await op({ op: 'shown', leadId: biz.id, shown: on });
    setBusy('');
    if (done) toast.undo(on ? C.shownNow(biz.look.short) : C.hiddenNow(biz.look.short), () => op({ op: 'shown', leadId: biz.id, shown: !on }), { seconds: 6 });
  };
  const unlink = async () => {
    if (!biz || biz.home) return;
    if (!(await confirm({ title: C.unlinkQ(biz.look.short), body: C.unlinkBody, danger: true, confirmLabel: C.unlinkYes }))) return;
    const gone = biz;
    const done = await op({ op: 'unlink', leadId: gone.id });
    if (!done) return;
    close(); loadedFor.current = ''; setSel('');
    toast.undo(C.unlinked(gone.look.short), () => op({ op: 'link', leadId: gone.id }), { seconds: 6 });
  };
  const link = async (body) => {
    setBusy('link');
    const done = await op({ op: 'link', ...body });
    setBusy('');
    if (!done) return;
    close();
    toast.success(C.linked);
    if (done.leadId) { await flush(); loadedFor.current = ''; setSel(String(done.leadId)); }
  };

  /* ---- Blocks and tabs (into the draft; the autosave writes them) ---- */
  const addOne = (type) => {
    if (!canAddBlock(layout, tid)) return;
    const b = newBlock(type, type === 'form' && forms.list[0] ? { ref: forms.list[0].id } : {});
    edit(l => addBlock(l, tid, b));
    close();
    setBlockId(b.id); setSheet('block');
  };
  const applyTemplate = (t) => {
    const before = draft.layout;
    const next = fromTemplate(t);
    edit(() => next); setTabId(next.tabs[0]?.id || ''); close();
    toast.undo(C.templateUsed(t.name), () => { edit(() => before); setTabId(before.tabs[0]?.id || ''); }, { seconds: 8 });
  };
  const removeOne = () => {
    if (!block) return;
    const before = draft.layout; const name = blockRow(block).title;
    edit(l => removeBlock(l, tid, block.id)); close();
    toast.undo(C.removed(name), () => edit(() => before), { seconds: 6 });
  };
  const newTab = () => { if (!canAddTab(layout)) return; const next = addTab(layout); edit(() => next); setTabId(next.tabs[next.tabs.length - 1].id); setSheet('tab'); };
  const dropTab = () => {
    if (!tab || layout.tabs.length <= 1) return;
    const before = draft.layout; const name = tab.name;
    edit(l => deleteTab(l, tid)); setTabId(layout.tabs.find(t => t.id !== tid)?.id || ''); close();
    toast.undo(C.tabGone(name), () => { edit(() => before); setTabId(tid); }, { seconds: 6 });
  };
  const resetDefault = async () => {
    if (!(await confirm({ title: C.resetQ, body: C.resetBody, confirmLabel: C.resetYes }))) return;
    const id = which === 'main' ? String(home._id) : sel;
    const r = await apiFetch(CALL, { method: 'PATCH', body: { action: 'portal', op: 'reset', id, which: which === 'main' ? 'main' : 'business' } });
    if (!r.ok) { toast.error(C.notSaved); return; }
    await leadOps?.reload?.();
    const d = which === 'main' ? { ...draft, layout: r.data.layout, custom: false } : { ...draft, layout: { tabs: r.data.layout.tabs }, custom: false };
    setDraft(d); setBase(draftKey(d)); setTabId(d.layout.tabs[0]?.id || ''); setPreviewKey(k => k + 1);
    toast.success(C.resetDone);
  };
  const saveTemplate = async (name) => {
    setBusy('template');
    const list = asTemplate(name, which, layout, templates);
    const r = await apiFetch(CALL, { method: 'PATCH', body: { action: 'portal', op: 'templates', templates: list } });
    setBusy('');
    if (!r.ok) { toast.error(C.notSaved); return; }
    setTemplates(r.data?.templates || list); close();
    toast.success(C.templateSaved(name));
  };

  /* ---- The preview ---- */
  const rel = acct && draft ? previewRel(acct, sel, layout, tid, draft.custom) : null;
  const canPreview = !!home?.portal?.token && rel !== null;
  const src = canPreview ? `${previewPath('portal', home._id)}${rel}` : '';

  const first = portalFirstName(home) || home?.business || 'They';
  const ready = !loading && !!acct && !!draft && draftSel === sel;
  useTopBar({
    title: C.title,
    back: onBack ? leave : undefined,
    actions: ready && !split ? [{ id: 'preview', label: C.preview, icon: 'Eye', onClick: () => setSheet('preview'), disabled: !canPreview }] : undefined,
  });

  const previewTitle = C.previewOf(which === 'main' ? C.main : biz?.look.short || '');
  const previewEl = (
    <PreviewFrame key={`${src}:${previewKey}`} src={src} title={previewTitle} rel={rel} device={device} onDevice={setDevice}
      empty={canPreview ? null : <EmptyState icon="Eye" title={home?.portal?.token ? C.hiddenPreview : C.noLink} description={home?.portal?.token ? C.hiddenPreviewLine : C.noLinkLine} />} />
  );
  /* A computer (1100 and up): three panes, her app list and the tabs (300), the blocks with the editor under the selected row (440),
     and the live preview. A phone or a narrow window: one column, the editor in a sheet, Preview in the top bar. */
  const page = (inner, mid = null) => (
    <PageShell className="aa-main aa-main--wide ptb-page sb-host" data-portal-builder="">
      {split && ready && mid ? (
        <div className="ptb-wrap is-split" data-panes="3">
          <ScrollArea bare className="ptb-pane ptb-pane--left"><div className="ptb-root" data-v-enter="">{inner}</div></ScrollArea>
          <ScrollArea bare className="ptb-pane ptb-pane--mid"><div className="ptb-root" data-v-enter="">{mid}</div></ScrollArea>
          <aside className="ptb-preview" aria-label={C.preview}>{previewEl}</aside>
        </div>
      ) : (
        <div className="ptb-wrap">
          <ScrollArea wide="form" className="ptb-scroll"><div className="ptb-root" data-v-enter="">{inner}{mid}</div></ScrollArea>
        </div>
      )}
      {ready && <SaveChip status={status} />}
      {confirmEl}
      <style>{saveBarStyles}{pbStyles}</style>
    </PageShell>
  );
  if (loading) return page(<BuilderSkeleton />);
  if (!acct && error) return page(<Card><ErrorState title={C.loadError} description={C.loadErrorLine} onRetry={onRetry} /></Card>);
  if (!acct) return page(<EmptyState icon="User01" title={COPY.empty['portalBuilder.missing'].title} description={COPY.empty['portalBuilder.missing'].description} action={onBack ? { label: 'Back', onClick: onBack } : undefined} />);
  if (!ready) return page(<BuilderSkeleton />);

  const rows = tab ? tab.blocks : [];
  const tplList = templatesFor(templates, which);
  const custom = draft.custom;
  const blocksCard = (
      <Card className="ptb-card ptb-blocks" aria-labelledby="ptb-blocks-h">
        <h2 className="ptb-h" id="ptb-blocks-h">{C.blocksHead(tab?.name || '', rows.length)}</h2>
        {rows.length === 0 ? <p className="ptb-muted ptb-empty">{COPY.empty['portalBuilder.blocks'].title}</p> : (
          <ol className="ptb-rows">
            {rows.map((b, i) => {
              const r = blockRow(b, { liveCards, forms: forms.list, businesses: acct.businesses });
              return (
                <Fragment key={b.id}>
                <li className={`ptb-row${split && sheet === 'block' && blockId === b.id ? ' is-on' : ''}`} data-block={b.id} data-type={b.type}>
                  <span className="ptb-row-ic" aria-hidden="true"><Icon icon={r.icon} size="var(--v-icon-md)" /></span>
                  <span className="ptb-row-t">
                    <span className="ptb-row-name">{r.title}</span>
                    <span className="ptb-muted">{r.kind}</span>
                    {(r.needs || r.hidden) && <span className={`ptb-row-note${r.needs ? ' is-needs' : ''}`} data-hidden={r.hidden && !r.needs ? 'true' : undefined}>{r.needs || C.hiddenUntil(r.hidden.why)}</span>}
                  </span>
                  {!r.needs && r.hidden?.fix && <Button variant="secondary" size="sm" onClick={() => fixBlock(b, r.hidden.fix)} className="ptb-row-fix" data-fix={r.hidden.fix}>{FIX_LABEL[r.hidden.fix]}</Button>}
                  <button type="button" className="ptb-row-open v-stretch" onClick={() => { setBlockId(b.id); setSheet('block'); }} aria-label={C.editBlock(r.title)} />
                  <span className="ptb-row-moves">
                    <IconButton icon="ChevronUp" label={C.moveUp(r.title)} title={C.up} disabled={i === 0} onClick={() => edit(l => moveBlock(l, tid, b.id, -1))} className="ptb-up" />
                    <IconButton icon="ChevronDown" label={C.moveDown(r.title)} title={C.down} disabled={i === rows.length - 1} onClick={() => edit(l => moveBlock(l, tid, b.id, 1))} className="ptb-down" />
                  </span>
                </li>
                {split && sheet === 'block' && blockId === b.id && block && (
                  <li className="ptb-row-edit"><BlockSheet inline open onClose={close} block={block} which={which} forms={forms.list} formsState={forms.state} businesses={acct.businesses} taskBiz={taskBiz}
                    hidden={blockHidden(block, { liveCards, forms: forms.list })} onFix={(fix) => (fix === 'form' ? document.querySelector('.ptb-form-ref select, select.ptb-form-ref')?.focus() : fixBlock(block, fix))}
                    onSet={(set) => edit(l => updateBlock(l, tid, block.id, set))} onRemove={removeOne} /></li>
                )}
                </Fragment>
              );
            })}
          </ol>
        )}
        {/* Advice on a long tab, never a limit (portal next). */}
        <p className="ptb-muted ptb-long" role="status" data-note="long-tab" hidden={!tabIsLong(layout, tid)}>{tabIsLong(layout, tid) ? B.many : ''}</p>
        <Button full icon="Plus" onClick={() => setSheet('add')} className="ptb-addblock">{C.addBlock}</Button>
      </Card>
  );
  const leftPane = (
    <Stack gap={4}>
      <Card className="ptb-card ptb-portals" aria-labelledby="ptb-portals-h">
        <h2 className="ptb-h" id="ptb-portals-h">{C.portals(home.business || first)}</h2>
        <ul className="ptb-list">
          {acct.hasMain && (
            <li><button type="button" className={`ptb-prow${sel === 'main' ? ' is-on' : ''}`} aria-current={sel === 'main' ? 'true' : undefined} onClick={() => pick('main')} data-portal="main">
              <span className="ptb-badge ptb-badge--main" aria-hidden="true"><Icon icon="Grid01" size="var(--v-icon-md)" /></span>
              <span className="ptb-prow-t"><span className="ptb-prow-name">{C.main}</span><span className="ptb-muted">{C.mainLine}</span></span>
            </button></li>
          )}
          {acct.businesses.map(b => (
            <li key={b.id}><button type="button" className={`ptb-prow${sel === b.id ? ' is-on' : ''}`} aria-current={sel === b.id ? 'true' : undefined} onClick={() => pick(b.id)} data-portal={b.id}>
              <Badge look={b.look} />
              <span className="ptb-prow-t"><span className="ptb-prow-name">{b.look.short}</span><span className="ptb-muted">{b.look.status || (b.home ? C.homeLine : C.linkedLine)}</span></span>
              <Pill tone={b.shown ? 'booked' : 'neutral'} label={b.shown ? C.showing : C.hidden} size="sm" icon={false} variant="soft" className="ptb-prow-pill" />
            </button></li>
          ))}
        </ul>
        <Button variant="secondary" icon="Plus" full onClick={() => setSheet('biz')} className="ptb-addbiz">{C.addBusiness}</Button>
      </Card>

      <section className="ptb-editing" aria-labelledby="ptb-editing-h">
        <Row gap={3} align="center" justify="between" wrap>
          <div className="ptb-editing-t"><h2 className="ptb-h" id="ptb-editing-h">{C.editing}</h2><p className="ptb-editing-name">{which === 'main' ? C.main : biz?.look.short}</p></div>
          <Button variant="secondary" icon={which === 'main' ? 'Edit02' : 'Settings01'} onClick={() => setSheet('details')} className="ptb-details">{which === 'main' ? C.headerText : C.details}</Button>
        </Row>
      </section>

      <Card className="ptb-card ptb-tabs" aria-labelledby="ptb-tabs-h">
        <Row gap={2} align="center" justify="between"><h2 className="ptb-h" id="ptb-tabs-h">{C.tabsHead(layout.tabs.length, LAYOUT_CAPS.tabs)}</h2>
          {tab && <Button variant="ghost" size="sm" icon="Pencil01" onClick={() => setSheet('tab')} className="ptb-rename">{C.rename}</Button>}</Row>
        <div className="ptb-chips" role="group" aria-label={C.tabsLabel}>
          {layout.tabs.map(t => <Chip key={t.id} label={t.name} icon={TAB_ICON_GLYPH[t.icon]} selected={t.id === tid} onClick={() => setTabId(t.id)} data-tab={t.id} />)}
          <button type="button" className="ptb-addtab" onClick={newTab} disabled={!canAddTab(layout)} title={canAddTab(layout) ? C.addTab : C.tabsFull}><Icon icon="Plus" size={13} />{C.tabChip}</button>
        </div>
        {layout.tabs.length < 2 && <p className="ptb-muted">{C.oneTab}</p>}
      </Card>


      <div className="ptb-foot">
        <p className="ptb-saved" role="status">{status === 'saved' ? C.savedLine(first) : status === 'failed' ? C.failedLine : C.savingLine}</p>
        <Row gap={2} wrap>
          <Button variant="ghost" icon="Save01" onClick={() => setSheet('template')} className="ptb-astemplate">{C.saveTemplate}</Button>
          {custom && <Button variant="ghost" icon="RefreshCw01" onClick={resetDefault} className="ptb-reset">{C.reset}</Button>}
        </Row>
      </div>

      <DetailsSheet open={sheet === 'details'} onClose={close} which={which} biz={biz} draft={draft} setDraft={setDraft} home={home} onShown={setShown} onUnlink={unlink} tips={tipsProps} />
      <TabSheet open={sheet === 'tab'} onClose={close} tab={tab} canDelete={layout.tabs.length > 1} onSet={(set) => edit(l => renameTab(l, tid, set))} onDelete={dropTab} />
      <BlockSheet open={!split && sheet === 'block' && !!block} onClose={close} block={block} which={which} forms={forms.list} formsState={forms.state} businesses={acct.businesses} taskBiz={taskBiz}
        hidden={block ? blockHidden(block, { liveCards, forms: forms.list }) : null} onFix={(fix) => (fix === 'form' ? document.querySelector('.ptb-form-ref select, select.ptb-form-ref')?.focus() : fixBlock(block, fix))}
        onSet={(set) => edit(l => updateBlock(l, tid, block.id, set))} onRemove={removeOne} />
      <AddBlockSheet open={sheet === 'add'} onClose={close} which={which} full={!canAddBlock(layout, tid)} templates={tplList} onAdd={addOne} onTemplate={applyTemplate} />
      <AddBusinessSheet open={sheet === 'biz'} onClose={close} candidates={linkable(leads, home)} busy={busy === 'link'} onPick={(l) => link({ leadId: String(l._id) })} onCreate={(v) => link({ create: v })} />
      <TemplateSheet open={sheet === 'template'} onClose={close} busy={busy === 'template'} onSave={saveTemplate} />
      {!split && (
        <Sheet open={sheet === 'preview'} onClose={close} title={C.preview} tall className="ptb-preview-sheet">
          {previewEl}
        </Sheet>
      )}
    </Stack>
  );
  return split ? page(leftPane, <Stack gap={4}>{blocksCard}</Stack>) : page(<Stack gap={4}>{leftPane}{blocksCard}</Stack>);
}

const pbStyles = `
  .ptb-wrap { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .ptb-wrap.is-split { display: grid; grid-template-columns: 300px minmax(0, 440px) minmax(280px, 1fr); grid-template-rows: minmax(0, 1fr); gap: var(--v-space-4); }
  .ptb-pane { min-height: 0; }
  .ptb-pane .ptb-root { grid-template-columns: minmax(0, 1fr); }
  .ptb-pane .v-card { min-width: 0; }
  .ptb-pane--left .ptb-prow { flex-wrap: wrap; }
  .ptb-pane--left .ptb-prow-t { flex: 1 1 120px; }
  .ptb-pane--mid .ptb-row { flex-wrap: wrap; }
  .ptb-pane--mid .ptb-row-t { flex: 1 1 180px; }
  .ptb-pane .ptb-root { padding-top: var(--v-space-4); }
  .ptb-row.is-on { border-color: var(--v-red); }
  .ptb-row-edit { list-style: none; }
  .ptb-inline { display: grid; gap: var(--v-space-3); padding: var(--v-space-4); border-radius: var(--v-radius-md); background: var(--v-surface-1); border: 1px solid var(--v-border-strong); animation: v-enter var(--v-dur-enter) var(--v-ease-out) both; }
  @media (prefers-reduced-motion: reduce) { .ptb-inline { animation: none; } }
  .ptb-pv { display: flex; flex-direction: column; gap: var(--v-space-3); min-height: 0; min-width: 0; width: 100%; height: 100%; padding: var(--v-space-3); box-sizing: border-box; }
  .ptb-pv-switch { align-self: center; }
  .ptb-pv-host { flex: 1 1 auto; min-height: 0; min-width: 0; width: 100%; display: flex; align-items: flex-start; justify-content: center; overflow: hidden; }
  .ptb-pv-box { position: relative; flex: 0 0 auto; overflow: hidden; border-radius: var(--v-radius-lg); border: 1px solid var(--v-border); background: var(--v-bg); }
  .ptb-pv-frame { position: absolute; top: 0; left: 0; max-width: none; max-height: none; transform-origin: 0 0; border: 0; }
  .ptb-preview-sheet .ptb-pv { height: 76dvh; padding: 0; }
  .ptb-root { display: grid; gap: var(--v-space-4); padding-bottom: var(--v-space-8); }
  .ptb-preview { align-self: stretch; min-height: 0; margin: var(--v-space-4) 0; border-radius: var(--v-radius-lg); overflow: hidden; background: var(--v-surface-1); display: flex; }
  .ptb-preview > * { flex: 1 1 auto; }
  .ptb-frame { width: 100%; height: 100%; border: 0; display: block; background: var(--v-bg); }
  .ptb-card { display: grid; gap: var(--v-space-3); }
  .ptb-h { margin: 0; font-size: var(--v-text-md); line-height: var(--v-lh-md); font-weight: var(--v-weight-semibold); }
  .ptb-muted { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); }
  .ptb-label { display: block; margin-bottom: var(--v-space-2); color: var(--v-text-2); font-size: var(--v-text-sm); font-weight: var(--v-weight-medium); }
  .ptb-list, .ptb-rows, .ptb-pick { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--v-space-2); }
  .ptb-badge { flex: 0 0 auto; width: var(--ptb-size, 40px); height: var(--ptb-size, 40px); border-radius: var(--v-radius-md); display: inline-flex; align-items: center; justify-content: center; background: var(--v-surface-3); color: var(--v-text); font-weight: var(--v-weight-bold); font-size: var(--v-text-xs); letter-spacing: 0.02em; }
  .ptb-badge.has-c { background: var(--ptb-c); color: var(--v-text-on-red); }
  .ptb-badge.is-light { color: var(--v-text-inverse); }
  .ptb-badge--main { color: var(--v-text-2); }
  .ptb-prow { width: 100%; min-height: 64px; display: flex; align-items: center; gap: var(--v-space-3); padding: var(--v-space-2) var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font: inherit; text-align: left; cursor: pointer; transition: background var(--v-dur-fast) var(--v-ease-out), border-color var(--v-dur-fast) var(--v-ease-out), transform var(--v-dur-fast) var(--v-ease-out); }
  .ptb-prow:hover { border-color: var(--v-border-strong); background: var(--v-surface-3); }
  .ptb-prow:active { transform: scale(0.98); }
  .ptb-prow.is-on { border-color: var(--v-red); box-shadow: inset 0 0 0 1px var(--v-red); }
  .ptb-prow-t { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
  .ptb-prow-name { font-weight: var(--v-weight-semibold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .ptb-prow-pill { flex: 0 0 auto; align-self: flex-start; margin-top: var(--v-space-1); }
  .ptb-editing-t { min-width: 0; }
  .ptb-editing-name { margin: 2px 0 0; font-size: var(--v-text-2xl); line-height: var(--v-lh-2xl); font-weight: var(--v-weight-bold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .ptb-chips { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .ptb-chips .v-chip { min-height: 44px; }
  .ptb-addtab { min-height: 44px; display: inline-flex; align-items: center; gap: var(--v-space-1); padding: 0 var(--v-space-3); border: 1px dashed var(--v-border-strong); border-radius: var(--v-radius-pill); background: transparent; color: var(--v-text-2); font: inherit; font-size: var(--v-text-sm); cursor: pointer; }
  .ptb-addtab:hover:not(:disabled) { color: var(--v-text); border-color: var(--v-text-2); }
  .ptb-addtab:disabled { opacity: 0.5; cursor: default; }
  .ptb-row { position: relative; display: flex; align-items: center; gap: var(--v-space-3); min-height: 64px; padding: var(--v-space-2) var(--v-space-2) var(--v-space-2) var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .ptb-row:hover { border-color: var(--v-border-strong); }
  .ptb-row:has(.ptb-row-open:active) { transform: scale(0.98); }
  .ptb-row-ic { flex: 0 0 auto; width: 36px; height: 36px; border-radius: var(--v-radius-sm); display: inline-flex; align-items: center; justify-content: center; background: var(--v-surface-3); color: var(--v-text-2); }
  .ptb-row-t { flex: 1 1 96px; min-width: 0; display: grid; gap: 2px; }
  .ptb-row { flex-wrap: wrap; }
  .ptb-row-name { font-weight: var(--v-weight-semibold); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
  .ptb-row-note { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .ptb-row-note.is-needs { color: var(--v-status-callback-text); }
  .ptb-row-open { border: 0; background: transparent; cursor: pointer; border-radius: inherit; }
  .ptb-row-fix { position: relative; z-index: 2; flex: 0 0 auto; }
  .ptb-hidden { display: flex; flex-wrap: wrap; align-items: center; gap: var(--v-space-2); padding: var(--v-space-3); border-radius: var(--v-radius-md); background: var(--v-surface-2); }
  .ptb-hidden-t { margin: 0; flex: 1 1 180px; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); }
  .ptb-steps { display: flex; flex-direction: column; gap: var(--v-space-2); margin: 0; padding: 0; border: 0; min-width: 0; }
  .ptb-step { display: grid; gap: var(--v-space-2); }
  .ptb-step + .ptb-step { padding-top: var(--v-space-2); border-top: 1px solid var(--v-border); }
  .ptb-step-row { align-items: flex-end; }
  .ptb-step-row > :first-child { flex: 1 1 auto; min-width: 0; }
  .ptb-row-moves { position: relative; z-index: 2; flex: 0 0 auto; display: flex; gap: var(--v-space-1); }
  .ptb-row-moves .v-ibtn:disabled { opacity: 0.35; }
  .ptb-foot { display: grid; gap: var(--v-space-2); }
  .ptb-saved { margin: 0; color: var(--v-text-2); font-size: var(--v-text-sm); }
  .ptb-swatch-row, .ptb-icon-row { display: flex; flex-wrap: wrap; gap: var(--v-space-2); }
  .ptb-swatch { width: 44px; height: 44px; border-radius: var(--v-radius-pill); border: 2px solid transparent; background: var(--ptb-c); color: var(--v-text); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .ptb-swatch.is-on { border-color: var(--v-text); }
  .ptb-icon { width: 44px; height: 44px; border-radius: var(--v-radius-md); border: 1px solid var(--v-border); background: var(--v-surface-2); color: var(--v-text-2); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .ptb-icon.is-on { border-color: var(--v-red); color: var(--v-text); background: var(--v-surface-3); }
  .ptb-group-h { margin: 0 0 var(--v-space-2); font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-text-2); font-weight: var(--v-weight-semibold); }
  .ptb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--v-space-2); }
  .ptb-tile { min-height: 96px; display: grid; align-content: start; gap: var(--v-space-1); padding: var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font: inherit; text-align: left; cursor: pointer; transition: border-color var(--v-dur-fast) var(--v-ease-out), transform var(--v-dur-fast) var(--v-ease-out); }
  .ptb-tile:hover:not(:disabled) { border-color: var(--v-border-strong); background: var(--v-surface-3); }
  .ptb-tile:active:not(:disabled) { transform: scale(0.98); }
  .ptb-tile:disabled { opacity: 0.5; cursor: default; }
  .ptb-tile-ic { color: var(--v-text-2); }
  .ptb-tile-t { font-weight: var(--v-weight-semibold); }
  .ptb-tile-l { font-size: var(--v-text-xs); line-height: var(--v-lh-xs); color: var(--v-text-2); }
  .ptb-pick-row { width: 100%; min-height: 56px; display: grid; gap: 2px; padding: var(--v-space-2) var(--v-space-3); border: 1px solid var(--v-border); border-radius: var(--v-radius-md); background: var(--v-surface-2); color: var(--v-text); font: inherit; text-align: left; cursor: pointer; }
  .ptb-pick-row:hover:not(:disabled) { border-color: var(--v-border-strong); }
  .ptb-pick-t { font-weight: var(--v-weight-semibold); overflow-wrap: anywhere; }
  .ptb-prow:focus-visible, .ptb-tile:focus-visible, .ptb-pick-row:focus-visible, .ptb-swatch:focus-visible, .ptb-icon:focus-visible, .ptb-addtab:focus-visible { outline: 2px solid var(--v-border-focus); outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { .ptb-prow, .ptb-tile { transition: none; } .ptb-prow:active, .ptb-tile:active, .ptb-row:has(.ptb-row-open:active) { transform: none; } }
`;
