import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, EmptyState, ErrorState, SkeletonBlock, useDelayedLoading, useToast } from '../../ui';
import DocReader, { SectionStrip } from '../docs/DocReader';
import { useShell } from '../../shell/ShellContext';
import { fetchDoc, typeLabel, editedLabel } from '../../lib/docs';
import { readSize, tickBlock } from '../../lib/docRead';
import { createSaver, release, takeover } from '../../lib/docSave';
import { openRefTarget } from '../../lib/docRefs';

/* The doc beside the list on a computer: the doc page's own reading view (DocReader and its section strip), with Edit, which opens the doc
 * page. A tick is the same write the doc page makes, through the same saver (src/lib/docSave.js), so leaving saves first and text a closed
 * editor could not save shows here and keeps trying. The caller gives it key={id}: one doc, one saver. */
export default function DocLook({ id, lead, leadsLoading, projects = [], sets = [], docsApi, onEdit }) {
  const toast = useToast();
  const shell = useShell();
  const ops = docsApi.ops;
  const [load, setLoad] = useState({ state: 'loading', doc: null });
  const [failed, setFailed] = useState(false);
  const saver = useRef(null);
  const live = useRef(null); live.current = load.doc;
  const showSkel = useDelayedLoading(load.state === 'loading');
  const fetchIt = useCallback(async () => {
    setLoad({ state: 'loading', doc: null });
    const r = await fetchDoc(id);
    if (!r.ok) { setLoad({ state: r.status === 404 ? 'missing' : 'error', doc: null }); return; }
    const back = takeover(id);
    setLoad({ state: 'ready', doc: { ...r.data.item, ...(back || {}) }, back });
  }, [id]);
  useEffect(() => { fetchIt(); }, [fetchIt]);
  useEffect(() => {
    if (load.state !== 'ready') return undefined;
    const s = createSaver({
      onStatus: (st) => setFailed(st === 'failed'),
      save: async (p) => { const r = await ops.patch(id, p); if (r.ok) return true; if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) { toast.error(r.error || 'That did not save.'); return 'rejected'; } return false; },
    });
    saver.current = s;
    if (load.back) s.dirty(load.back);
    return () => { release(id, s); saver.current = null; };
  }, [load.state, load.back, id, ops]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctx = useMemo(() => ({ lead: lead || {}, projects: projects.filter(p => String(p.leadId) === String(lead?._id)), sets: sets.filter(s => String(s.leadId) === String(lead?._id)) }), [lead, projects, sets]);
  const onTick = (blockId) => {
    const d = live.current; const blocks = tickBlock(d.blocks, blockId);
    live.current = { ...d, blocks };
    setLoad(l => ({ ...l, doc: { ...l.doc, blocks } }));
    saver.current?.dirty({ title: d.title || 'Untitled', type: d.type || 'general', blocks });
  };
  if (load.state === 'loading') return showSkel ? <DocLook.Skeleton /> : <div aria-busy="true" />;
  if (load.state === 'missing') return <EmptyState icon="File02" title="This doc is not here" description="It may have been purged from Recently Deleted." />;
  if (load.state === 'error') return <ErrorState title="The doc did not load" description="Nothing was lost. Try again." onRetry={fetchIt} />;
  const { doc } = load;
  const blocks = doc.blocks || [];
  return (
    <div className="wp-body dl-look">
      <div>
        <div className="wp-head"><h2 className="dr-title">{doc.title || 'Untitled'}</h2><Button icon="Edit02" onClick={async () => { await saver.current?.flush(); onEdit(doc); }} className="dl-edit">Edit</Button></div>
        <p className="wp-under">{[lead ? lead.business : leadsLoading ? '' : 'Client not found', typeLabel(doc.type), editedLabel(doc).toLowerCase()].filter(Boolean).join(', ')}</p>
        {failed && <p className="dl-failed" role="status">Not saved, retrying</p>}
      </div>
      <SectionStrip blocks={blocks} />
      {blocks.length ? <DocReader blocks={blocks} ctx={ctx} onTick={onTick} openRef={(b) => openRefTarget(b.ref, { ctx, lead, shell, openProject: docsApi.openProject })} size={readSize()} /> : <p className="wp-pick">Nothing written yet.</p>}
    </div>
  );
}
DocLook.Skeleton = function DocLookSkeleton() {
  return (
    <div className="wp-body" aria-busy="true" aria-hidden="true">
      <div><div className="wp-head"><SkeletonBlock width="60%" height={32} /><SkeletonBlock width={85} height={44} radius="var(--v-radius-md)" /></div><SkeletonBlock width="50%" height={20} /></div>
      {[90, 100, 70, 95, 60].map((w, i) => <SkeletonBlock key={i} width={`${w}%`} height={24} />)}
    </div>
  );
};
export const docLookStyles = `
  .dl-look .wp-head > .v-btn { flex-shrink: 0; }
  .dl-look .dr-title { font-size: var(--v-text-2xl); text-wrap: pretty; }
  .dl-look .dr-strip { margin: 0; padding-inline: 0; }
  .dl-failed { margin: var(--v-space-1) 0 0; font-size: var(--v-text-sm); line-height: var(--v-lh-sm); color: var(--v-status-danger-text); }
`;
