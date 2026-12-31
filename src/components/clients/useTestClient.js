import { useState } from 'react';
import { useToast } from '../../ui';
import { COPY } from '../../shared/copy';
import { useShell } from '../../shell/ShellContext';
import { isTest } from '../../lib/testClient';

const T = COPY.testClient;

/* The three moves on the test client (desktop job, Part 7): make this record the one, start it fresh, turn it off. Each asks first in
 * words that say what goes, then is one PATCH (`action: 'test-reset'`, through the shell's leadOps.testReset, which reads everything
 * again after it). What the server refuses it says in Rob's words, and nothing here changes when it does. `confirm` is the screen's own. */
export default function useTestClient(confirm) {
  const shell = useShell();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (lead, opts, ask, done, danger = true) => {
    if (busy || !(await confirm({ title: ask.title, body: ask.body, confirmLabel: ask.ok, danger }))) return false;
    setBusy(true);
    const r = await shell.leadOps.testReset(lead._id, opts);
    setBusy(false);
    if (r.ok) toast.success(done); else toast.error([404, 409].includes(r.status) && r.data?.error ? r.data.error : T.failed);
    return r.ok;
  };
  return {
    busy,
    make: (lead) => ((shell?.leads || []).some(isTest) ? toast.error(T.only) : run(lead, { make: true }, T.confirmMake, T.made, false)),
    fresh: (lead) => run(lead, {}, T.confirmFresh, T.again),
    off: (lead) => run(lead, { off: true }, T.confirmOff, T.offDone),
  };
}
