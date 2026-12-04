// Builds the single-file, offline app: dist/clipforge.html
// Usage: node build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const read = (p) => readFileSync(p, 'utf8');

const html = read('index.html');
const css = read('styles.css');
const js = read('app.js');

// Use replacer functions: a plain replacement string would turn every `$$` into `$`.
let out = html
  .replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script src="app.js"></script>', () => '<script>\n' + js + '\n</script>');

if (!out.includes('const $$ =') || out.length < html.length + css.length + js.length - 200) {
  console.error('Inline produced unexpected output (dollar helpers or content lost).');
  process.exit(1);
}

const leftovers = ['styles.css', 'app.js'].filter((ref) => out.includes('href="' + ref + '"') || out.includes('src="' + ref + '"'));
if (leftovers.length) {
  console.error('Inline failed, still referencing: ' + leftovers.join(', '));
  process.exit(1);
}

if (js.includes('</script')) {
  console.error('app.js contains a closing script tag and cannot be inlined safely.');
  process.exit(1);
}

const outPath = 'clipforge.html';
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, out);
console.log(`wrote ${outPath} (${(out.length / 1024).toFixed(1)} kB, self-contained)`);

// The private Worker embeds this copy, so keep it in step with every build.
mkdirSync('public', { recursive: true });
writeFileSync('public/app.html', out);
console.log('synced public/app.html for the private Worker');
