/* The stylesheets are template strings in src/, and a minifier never touches a string: every comment and every indent in them went to
 * every phone (161 comments in the client app's first load). trimStyles takes them out of the build and nowhere else: only a template
 * that is a const named ...Styles, ...Tokens or ...CSS, only its own text, never what is between ${ }. vite.config.js runs it;
 * scripts/client-styles-test.mjs holds that the CSS means the same before and after. */
const NAME = /(styles|tokens|css)$/i;

/** One stretch of CSS with its comments, its indents and its empty lines gone. A comment that is cut off by ${ } stays as it is. */
export const trimCss = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[ \t]*\r?\n\s*/g, '\n');

/** The style templates in a parsed module: [{ name, quasis: [{ start, end }] }], by their place in the code. */
export function styleTemplates(ast) {
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier' && NAME.test(node.id.name) && node.init) {
      const take = (n) => { // the template itself, or templates added together
        if (n?.type === 'TemplateLiteral') found.push({ name: node.id.name, quasis: n.quasis.map(q => ({ start: q.start, end: q.end })) });
        else if (n?.type === 'BinaryExpression') { take(n.left); take(n.right); }
      };
      take(node.init);
    }
    for (const k of Object.keys(node)) if (k !== 'type' && k !== 'start' && k !== 'end') walk(node[k]);
  };
  walk(ast.body || ast);
  return found;
}

/** The module's code with its style templates trimmed, or null when it has none. */
export function trimStyles(code, parse) {
  if (!/(styles|tokens|css)\s*=/i.test(code)) return null;
  const spots = styleTemplates(parse(code)).flatMap(t => t.quasis).sort((a, b) => b.start - a.start);
  if (!spots.length) return null;
  let out = code;
  for (const s of spots) out = out.slice(0, s.start) + trimCss(out.slice(s.start, s.end)) + out.slice(s.end);
  return out;
}
