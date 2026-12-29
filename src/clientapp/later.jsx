/*
 * A part of the client app in a file of its own: `const Money = later(() => import('./Money.jsx'))`, then <Money />.
 *
 * It is React.lazy with two things lazy does not have. Once the file is here the part draws at once: lazy always shows the
 * fallback first, even for a file that came long ago, which is a flash on every first tap. And the file can be asked for
 * before it is drawn: Money.load() answers when it is here (and throws when it did not come), Money.here() says whether it is.
 */
export function later(load) {
  let Part = null; let wait = null; let failed = null;
  const ask = () => { wait = wait || load().then((m) => { Part = m.default; }, (e) => { failed = e || new Error('did not load'); }); return wait; };
  const View = (props) => {
    if (Part) return <Part {...props} />;
    if (failed) throw failed;
    throw ask();
  };
  View.here = () => !!Part;
  View.load = async () => { if (failed) { failed = null; wait = null; } await ask(); if (failed) throw failed; };
  return View;
}
