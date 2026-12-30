import { useContext } from 'react';
import { Button, Card, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor } from '../../shared/color';
import { saveMedia } from '../../lib/share';
import { CLIENT_COPY as COPY } from '../../shared/clientCopy';
import { fileGroups, folderName, isImageUrl } from '../../lib/portalApp';
import { usePortal, usePrimary, OverrideCtx, RowLink, TabEmpty, copyText } from './parts';
import { FoldCard, FoldRow, shortDay } from './pageParts';
import Tip from './Tip';
import { PayingLine } from './NextThing';
import { usePaying } from './paying';
import '../icons';

/* Files (portal next, SPEC 6). First a card of three they can open now: their logo leads it, always, so it is two taps from opening
 * the app and never under a scroll; then the newest. It is called Newest only when three rows carry a real day, else Your files.
 * While a project's files are locked, that card is next, with its Pay (the gate runs on the server: before then the door sends names
 * and no link, so a locked file says when it opens and has no button, and the card says what is left in all, which one payment may not be; a file paid for with no link yet has a dimmed Soon). A project paid already keeps its files open (fileGroups), so they are
 * above it; with nothing ready to open yet the locked card is the first thing here. Then every folder, closed, with its count: the
 * files by folder, Brand kit (a color copies its code, the logo saves through src/lib/share.js, the fonts by name) and Documents.
 * Last, the Drive folder. A block on a page I built draws its own folder through `only`. */
const C = COPY.clientApp.portal;
const P = COPY.clientApp.pages;
const KIND_ICON = { drive: 'Folder', link: 'Link01' };
const FIRST = 3;
/** A finished file that is their logo by its name: "Logo, full color", "Logo_pack". */
const saysLogo = (r) => r.kind === 'file' && /(^|[^a-z])logos?([^a-z]|$)/i.test(r.title || '');

/** One row: a tile, a name, a line, one button (or none). */
function FileRow({ row }) {
  return (
    <li className="pa-frow" data-file-row={row.kind} data-cat={row.cat} data-group={row.group || undefined}>
      {row.hex
        ? <span className="pa-ftile pa-swatch-chip" style={{ '--pa-swatch': row.hex }} aria-hidden="true" />
        : <span className={`pa-ftile${row.locked ? ' is-off' : ''}`} aria-hidden="true"><Icon icon={row.icon} size={18} /></span>}
      <span className="pa-row-text">
        <span className="pa-row-title">{row.title}</span>
        {row.line && <span className="pa-row-line">{row.line}</span>}
      </span>
      {row.action}
    </li>
  );
}
/** "Print Files" reads as a name here, not a title: "Print files". */
const sentence = (s) => s.charAt(0) + s.slice(1).toLowerCase();
const Act = ({ verb, what, ...rest }) => <Button size="md" variant="secondary" aria-label={`${verb} ${what}`} {...rest}>{verb}</Button>;

export default function Files({ only = null }) {
  const { byId, bizId, client, openSheet, toast } = usePortal();
  const mayPrimary = usePrimary(); // one filled button per screen (portal UX fixes)
  const ov = useContext(OverrideCtx);
  const mine = ov && ['files', 'brand_kit', 'documents'].includes(ov.ref) ? ov : null; // my own title and words on a page I built
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const files = show('files') && byId.files && !byId.files.locked ? byId.files : null;
  const kit = show('brand_kit') ? byId.brand_kit : null;
  const docs = show('documents') && Array.isArray(byId.documents?.items) ? byId.documents.items : [];
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  const paying = usePaying(pay, bizId);
  const owed = byId.invoices && byId.invoices.paid < byId.invoices.total ? byId.invoices.line : '';
  const tip = !only && !files ? <Tip id="files" kind="files" /> : null; // it says when the files come, so it goes once they are here
  if (!files && !kit && !docs.length) return only ? null : <div className="pa-stack pa-pg" data-page="files">{tip}<TabEmpty icon="Folder" title={C.filesEmpty} /></div>;
  const unlocked = !!files?.unlocked;
  const drive = safeHref(files?.drive); // the door sends it only for a project that is paid
  const colors = Array.isArray(kit?.colors) ? kit.colors.map(c => ({ ...c, hex: normalizeBrandColor(c.hex).hex.toUpperCase() })).filter(c => c.hex) : [];
  const fonts = Array.isArray(kit?.fonts) ? kit.fonts : [];
  const logo = safeHref(kit?.logoUrl);
  const saveLogo = async () => {
    const r = await saveMedia({ url: logo, name: `${String(client.business || 'logo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo` });
    if (r.outcome === 'shared' || r.outcome === 'downloaded') toast.success(P.logoSaved);
    else if (r.outcome !== 'cancelled' && r.href) window.open(r.href, '_blank', 'noopener');
  };
  const copyHex = async (hex) => { const ok = await copyText(hex); toast[ok ? 'success' : 'info'](ok ? P.copied(hex) : P.copyByHand(hex)); };
  const copyFont = async (name) => { const ok = await copyText(name); toast[ok ? 'success' : 'info'](ok ? P.copied(name) : P.fontByHand(name)); };
  const openBtn = (href, label) => <Act verb={P.open_} what={label} href={href} target="_blank" rel="noreferrer" />;

  /* The folders in order, each { id, title, rows }; two groups that read as the same name are one folder. */
  const folders = [];
  const into = (id, title, row) => { let f = folders.find(x => x.id === id); if (!f) { f = { id, title, rows: [] }; folders.push(f); } f.rows.push({ ...row, cat: id }); };
  fileGroups(files).forEach((g, gi) => {
    const own = sentence(folderName(g.group));
    const brand = g.open && own === P.brandFiles; // open brand files and the kit are one folder, Brand kit; locked, the kit stays apart and usable
    const name = brand ? P.kit : own;
    g.items.forEach(({ label, href }, i) => {
      into(brand ? 'kit' : `f:${name}`, name, { key: `${gi}-${g.group}-${i}`, kind: 'file', group: g.group, title: label, folder: name, icon: !g.open ? 'Lock01' : !brand && href && isImageUrl(href) ? 'Image01' : 'File06', locked: !href, ready: !!href, href, line: g.open ? '' : P.locked,
        action: href ? openBtn(href, label) : g.open ? <Button size="md" variant="secondary" className="pa-soon" disabled aria-label={`${label}: ${P.notReady}`}>{P.soon}</Button> : null });
    });
  });
  const has = (url) => folders.some(f => f.id === 'kit' && f.rows.some(r => r.href === url)); // the same picture is one row
  if (logo && !has(logo)) into('kit', P.kit, { key: 'logo', kind: 'logo', title: P.logo, folder: P.kit, icon: 'File06', ready: true, action: <Act verb={P.save} what={P.logo.toLowerCase()} onClick={saveLogo} /> });
  for (const c of colors) into('kit', P.kit, { key: `c-${c.hex}`, kind: 'color', title: c.hex, hex: c.hex, line: c.name || P.color, action: <Act verb={P.copy} what={c.name ? `${c.name}, ${c.hex}` : c.hex} onClick={() => copyHex(c.hex)} /> });
  for (const f of fonts) into('kit', P.kit, { key: `t-${f}`, kind: 'font', title: f, line: P.font, icon: 'Type01', action: <Act verb={P.copy} what={f} onClick={() => copyFont(f)} /> });
  for (const d of docs) {
    const href = safeHref(d.url);
    const day = shortDay(d.addedAt);
    into('docs', P.docs, { key: `d-${d.id || d.url}`, kind: 'doc', title: d.label, line: day ? P.added(day) : P.kinds[d.kind] || P.kinds.link, folder: P.docs, icon: KIND_ICON[d.kind] || 'File06', at: day ? String(d.addedAt) : '', ready: !!href, action: href ? openBtn(href, d.label) : null });
  }

  /* The first card: the logo, which is what they come for (the map, L9): the one I uploaded, else the finished file that says so. Then
     the newest by their real day, then what else is ready to open. It is only called Newest when three rows have a day. */
  const ready = folders.flatMap(f => f.rows).filter(r => r.ready);
  const dated = ready.filter(r => r.at).sort((a, b) => b.at.localeCompare(a.at));
  const newest = dated.length >= FIRST;
  const lead = ready.find(r => r.kind === 'logo') || ready.find(saysLogo) || null;
  const first = only ? [] : [...(lead ? [lead] : []), ...dated.filter(r => r !== lead), ...ready.filter(r => r !== lead && !r.at)].slice(0, FIRST);
  const locked = files && !unlocked && (
    <Card as="section" className="pa-sec" aria-labelledby="pa-flock-h" data-files-locked="true">
      <div className="pa-cu">
        <span className="pa-ftile is-off pa-cu-i" aria-hidden="true"><Icon icon="Lock01" size={22} /></span>
        <div><h2 className="pa-cu-t" id="pa-flock-h">{C.locked(first.length > 0)}</h2>{owed && <p className="pa-line" data-amount="left">{owed}</p>}</div>
      </div>
      <PayingLine pay={pay} />
      {pay && <Button size="lg" full variant={mayPrimary && !paying ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay')}>{P.pay(pay.amountText)}</Button>}
    </Card>
  );
  return (
    <div className={`pa-stack pa-pg${only ? '' : ' pa-pg--full'}`} data-page="files">
      {tip}
      {first.length > 0 && (
        <Card as="section" className="pa-sec" aria-labelledby="pa-newest-h" data-section="newest">
          <div className="pa-sec-head"><h2 className="pa-sec-h" id="pa-newest-h">{newest ? P.newest : P.files}</h2></div>
          <ul className="pa-list">{first.map(r => <FileRow key={r.key} row={{ ...r, line: r.line || r.folder }} />)}</ul>
        </Card>
      )}
      {locked}
      {folders.length > 0 && (
        <FoldCard label={mine?.title || (first.length && !newest ? P.folders : P.files)} data-section="folders">
          {mine?.ref === 'files' && mine.title && <h2 className="pa-sec-h pa-fold-title">{mine.title}</h2>}
          {mine?.text && <p className="pa-line pa-pre pa-fold-words">{mine.text}</p>}
          <ul className="pa-list">
            {folders.map(f => (
              <FoldRow key={f.id} as="li" icon="Folder" title={mine && mine.ref !== 'files' && mine.title ? mine.title : f.title} count={f.rows.length} unit={P.inside} data-folder={f.id}>
                <ul className="pa-list pa-infold">{f.rows.map(r => <FileRow key={r.key} row={r} />)}</ul>
              </FoldRow>
            ))}
          </ul>
        </FoldCard>
      )}
      {drive && (
        <Card as="section" className="pa-sec" aria-label={P.drive} data-section="drive">
          <RowLink href={drive} className="pa-trow pa-tallrow" icon="Folder" title={P.drive} line={P.driveLine} trailing={<Icon icon="LinkExternal01" size={18} className="pa-chev" />} />
        </Card>
      )}
      {files && unlocked && files.line && <p className="pa-line pa-endline">{files.line}</p>}
    </div>
  );
}
