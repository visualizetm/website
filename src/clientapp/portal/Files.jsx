import { useState } from 'react';
import { Button, Icon, SegmentedControl } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor } from '../../shared/color';
import { saveMedia } from '../../lib/share';
import { COPY } from '../../shared/copy';
import { folderName, isImageUrl } from '../../lib/portalApp';
import { usePortal, usePrimary, Section, TabEmpty, copyText } from './parts';

/* Files (portal revamp 2): one card. Locked until paid in full (the gate runs on the server: before then the door sends names and
 * no link, so a locked file's one button is a dimmed Soon), the Drive folder first, then every file, the brand kit (a colour
 * copies its hex, the fonts, the logo through Save to photos, src/lib/share.js) and the documents, each a row with a type tile, its
 * name, one meta line and at most one button. A filter (All plus the categories her files really have: the folders by name,
 * Brand kit, Documents) shows only when there are two categories or more. */
const C = COPY.clientApp.portal;
const KIND = { doc: 'Doc', pdf: 'PDF', sheet: 'Sheet', drive: 'Drive', link: 'Link' };
const KIND_ICON = { drive: 'Folder', link: 'Link01' };

/** One row: a tile, a name, a meta line, one button (or none). */
function FileRow({ row }) {
  return (
    <li className="pa-frow" data-file-row={row.kind} data-cat={row.cat} data-group={row.group || undefined}>
      {row.hex
        ? <span className="pa-ftile pa-swatch-chip" style={{ '--pa-swatch': row.hex }} aria-hidden="true" />
        : <span className={`pa-ftile${row.locked ? ' is-off' : ''}`} aria-hidden="true"><Icon icon={row.icon} size={18} /></span>}
      <span className="pa-row-text">
        <span className={`pa-row-title${row.hex ? ' pa-swatch-hex' : ''}`}>{row.title}</span>
        {row.meta && <span className="pa-row-line">{row.meta}</span>}
      </span>
      {row.action}
    </li>
  );
}

export default function Files({ only = null }) {
  const { byId, client, openSheet, toast } = usePortal();
  const mayPrimary = usePrimary(); // one filled button per screen (portal UX fixes)
  const [filter, setFilter] = useState('all');
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const files = show('files') && byId.files && !byId.files.locked ? byId.files : null;
  const kit = show('brand_kit') ? byId.brand_kit : null;
  const docs = show('documents') && Array.isArray(byId.documents?.items) ? byId.documents.items : [];
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  if (!only && !files && !kit && !docs.length) return <TabEmpty icon="Folder" title={C.filesEmpty} />;
  if (!files && !kit && !docs.length) return null;
  const unlocked = !!files?.unlocked;
  const drive = unlocked ? safeHref(files?.drive) : '';
  const colors = Array.isArray(kit?.colors) ? kit.colors.map(c => ({ ...c, hex: normalizeBrandColor(c.hex).hex })).filter(c => c.hex) : [];
  const fonts = Array.isArray(kit?.fonts) ? kit.fonts : [];
  const logo = safeHref(kit?.logoUrl);
  const saveLogo = async () => {
    const r = await saveMedia({ url: logo, name: `${String(client.business || 'logo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-logo` });
    if (r.outcome === 'shared' || r.outcome === 'downloaded') toast.success('Your logo is saved.');
    else if (r.outcome !== 'cancelled' && r.href) window.open(r.href, '_blank', 'noopener');
  };
  const copyHex = async (hex) => { const ok = await copyText(hex); toast[ok ? 'success' : 'info'](ok ? `${hex} copied.` : `The colour is ${hex}.`); };
  const openBtn = (href, label) => <Button size="md" variant="secondary" href={href} target="_blank" rel="noreferrer" aria-label={`${isImageUrl(href) ? 'View' : 'Open'} ${label}`}>{isImageUrl(href) ? 'View' : 'Open'}</Button>;

  /* The rows, each in its category; folders that read as the same name share one category. */
  const rows = [];
  for (const g of files?.groups || []) {
    const cat = `f:${folderName(g.group)}`;
    (g.items || []).forEach((it, i) => {
      const href = unlocked && it.url ? safeHref(it.url) : '';
      rows.push({ key: `${g.group}-${i}`, kind: 'file', cat, group: g.group, title: it.label, meta: folderName(g.group), icon: !unlocked ? 'Lock01' : href && isImageUrl(href) ? 'Image01' : 'File06', locked: !href,
        action: href ? openBtn(href, it.label) : <Button size="md" variant="secondary" className="pa-soon" disabled aria-label={`${it.label}: ${unlocked ? 'not ready yet' : 'unlocks when you are paid in full'}`}>Soon</Button> });
    });
  }
  if (kit) {
    if (logo) rows.push({ key: 'logo', kind: 'logo', cat: 'kit', title: 'Your logo', meta: 'Brand kit', icon: 'Image01', action: <Button size="md" variant="secondary" icon="Download01" onClick={saveLogo} aria-label="Save your logo">Save</Button> });
    for (const c of colors) rows.push({ key: `c-${c.hex}`, kind: 'color', cat: 'kit', title: c.hex, hex: c.hex, meta: c.name || 'Brand colour', action: <Button size="md" variant="secondary" icon="Copy01" onClick={() => copyHex(c.hex)} aria-label={`Copy ${c.name ? `${c.name}, ` : ''}${c.hex}`}>Copy</Button> });
    for (const f of fonts) rows.push({ key: `t-${f}`, kind: 'font', cat: 'kit', title: f, meta: 'Font', icon: 'Type01', action: null });
  }
  for (const d of docs) {
    const href = safeHref(d.url);
    rows.push({ key: `d-${d.id || d.url}`, kind: 'doc', cat: 'docs', title: d.label, meta: KIND[d.kind] || 'Link', icon: KIND_ICON[d.kind] || 'File06', action: href ? openBtn(href, d.label) : null });
  }
  const cats = [];
  for (const r of rows) if (!cats.some(c => c.id === r.cat)) cats.push({ id: r.cat, label: r.cat === 'kit' ? 'Brand kit' : r.cat === 'docs' ? 'Documents' : r.cat.slice(2), count: 0 });
  for (const c of cats) c.count = rows.filter(r => r.cat === c.id).length;
  const view = cats.length > 1 && cats.some(c => c.id === filter) ? filter : 'all';
  const listed = view === 'all' ? rows : rows.filter(r => r.cat === view);
  const id = only ? `files-${only.join('-')}` : 'files';
  return (
    <div className="pa-stack" data-page="files">
      <Section id={id} title={!only || files ? 'Your files' : kit ? 'Brand kit' : 'Documents'} mod={['files', 'brand_kit', 'documents']}>
        {files && !unlocked && (
          <div className="pa-flock" data-files-locked="true">
            <span className="pa-ftile is-off" aria-hidden="true"><Icon icon="Lock01" size={18} /></span>
            <span className="pa-row-text"><span className="pa-row-title">{C.locked}</span>{files.line && <span className="pa-row-line">{files.line}</span>}</span>
            {pay && <Button size="md" variant={mayPrimary ? 'primary' : 'secondary'} icon="CreditCard01" onClick={() => openSheet('pay')}>Pay {pay.amountText}</Button>}
          </div>
        )}
        {unlocked && files.line && <p className="pa-line">{files.line}</p>}
        {cats.length > 1 && (
          <SegmentedControl className="pa-filter" label="Show files" value={view} onChange={setFilter}
            options={[{ id: 'all', label: 'All', count: rows.length }, ...cats.map(c => ({ id: c.id, label: c.label, count: c.count }))]} />
        )}
        <ul className="pa-list" data-filter={view}>
          {drive && view === 'all' && <FileRow row={{ kind: 'drive', cat: 'drive', title: 'Everything, in one folder', meta: 'Your Drive folder', icon: 'Folder', action: openBtn(drive, 'your Drive folder') }} />}
          {listed.map(r => <FileRow key={r.key} row={r} />)}
        </ul>
      </Section>
    </div>
  );
}
