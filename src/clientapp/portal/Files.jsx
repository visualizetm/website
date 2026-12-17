import { Button, Icon } from '../../ui';
import { safeHref } from '../../lib/safeUrl';
import { normalizeBrandColor } from '../../shared/color';
import { saveMedia } from '../../lib/share';
import { COPY } from '../../shared/copy';
import { folderName } from '../../lib/portalApp';
import { usePortal, Section, RowLink, TabEmpty, copyText } from './parts';

/* Files (portal revamp): locked until paid in full (the gate runs on the server: before then the door sends names and no
 * link), the folders with their files, the brand kit (a swatch copies its hex, the fonts, the logo through Save to photos,
 * src/lib/share.js) and the documents. */
const C = COPY.clientApp.portal;
const KIND = { doc: 'Doc', pdf: 'PDF', sheet: 'Sheet', drive: 'Drive', link: 'Link' };

export default function Files({ only = null }) {
  const { byId, client, openSheet, toast, readOnly } = usePortal();
  const show = (...ids) => !only || ids.some(i => only.includes(i)); // a card block shows one module's section (portal builder)
  const files = byId.files && !byId.files.locked ? byId.files : null;
  const kit = byId.brand_kit; const docs = Array.isArray(byId.documents?.items) ? byId.documents.items : [];
  const pay = byId.pay && !byId.pay.locked ? byId.pay : null;
  if (!only && !files && !kit && !docs.length) return <TabEmpty icon="Folder" title={C.filesEmpty} line={C.filesEmptyLine} />;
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
  return (
    <div className="pa-stack">
      {show('files') && files && !unlocked && (
        <Section id="locked" title={C.locked}>
          <p className="pa-line">{files.line}</p>
          {pay && !readOnly && <div className="pa-actions"><Button icon="CreditCard01" onClick={() => openSheet('pay')}>Pay {pay.amountText}</Button></div>}
        </Section>
      )}
      {show('files') && files && (
        <Section id="folders" title="Your files" mod="files">
          {unlocked && files.line && <p className="pa-line">{files.line}</p>}
          {drive && <RowLink href={drive} icon="Folder" title="Everything, in one folder" line="Your Drive folder" trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} />}
          {(files.groups || []).map(g => (
            <div key={g.group} className="pa-folder" data-group={g.group}>
              <h3 className="pa-folder-h"><Icon icon="Folder" size="var(--v-icon-sm)" />{folderName(g.group)}</h3>
              <ul className="pa-list">
                {(g.items || []).map((it, i) => {
                  const href = unlocked && it.url ? safeHref(it.url) : '';
                  return <li key={`${g.group}-${i}`}>{href ? <RowLink href={href} icon="File06" title={it.label} trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} /> : <RowLink icon={unlocked ? 'File06' : 'Lock01'} title={it.label} line={unlocked ? '' : 'Locked'} />}</li>;
                })}
              </ul>
            </div>
          ))}
        </Section>
      )}
      {show('brand_kit') && kit && (
        <Section id="kit" title="Brand kit" mod="brand_kit">
          {colors.length > 0 && (
            <ul className="pa-swatches" aria-label="Brand colours, tap one to copy it">
              {colors.map(c => <li key={c.hex}><button type="button" className="pa-swatch" style={{ '--pa-swatch': c.hex }} onClick={async () => { const ok = await copyText(c.hex); toast[ok ? 'success' : 'info'](ok ? `${c.hex} copied.` : `The colour is ${c.hex}.`); }} aria-label={`Copy ${c.name ? `${c.name}, ` : ''}${c.hex}`}><span className="pa-swatch-chip" aria-hidden="true" /><span className="pa-swatch-hex">{c.hex}</span>{c.name && <span className="pa-row-line">{c.name}</span>}</button></li>)}
            </ul>
          )}
          {fonts.length > 0 && <p className="pa-line"><Icon icon="Type01" size="var(--v-icon-sm)" /> Fonts: {fonts.join(' and ')}</p>}
          {logo && <div className="pa-actions"><Button variant="secondary" icon="Download01" onClick={saveLogo}>Save your logo</Button></div>}
        </Section>
      )}
      {show('documents') && docs.length > 0 && (
        <Section id="docs" title="Documents" mod="documents">
          <ul className="pa-list">{docs.map(d => <li key={d.id || d.url}><RowLink href={d.url} icon="File06" title={d.label} line={KIND[d.kind] || 'Link'} trailing={<Icon icon="LinkExternal01" size="var(--v-icon-sm)" />} /></li>)}</ul>
        </Section>
      )}
    </div>
  );
}
