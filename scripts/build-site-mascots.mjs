// Builds the animated mascots for fifths.io from the app's own drawings (src/mascots/):
//
//   site/mascots/<key>.json   one mascot: drawing, faces, actions, framing, and which actions
//                             greet and play on a tap (GREETING and TAP_MOVES in src/mascots)
//   site/mascots/mascot.css   the shared animations (a copy of src/mascots/mascot.css)
//   site/mascots/mascot.js    the runtime, from site/mascots/_src/mascot.js (no React)
//
// A page asks for a mascot with <span class="fifths-mascot" data-mascot="fable"></span> and
// <script defer src="/mascots/mascot.js"></script>; the runtime loads the mascot as it nears
// the screen. Run: npm run build:site-mascots (part of predeploy:site). The output is
// committed, like the tool bundles, and src/mascots/siteMascots.test.ts fails when it's stale.
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src', 'mascots');
const OUT = path.join(ROOT, 'site', 'mascots');

// esbuild doesn't know Vite's "?raw" imports: hand them over as text.
const rawPlugin = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, (args) => ({ path: path.resolve(args.resolveDir, args.path.replace(/\?raw$/, '')), namespace: 'raw' }));
    b.onLoad({ filter: /.*/, namespace: 'raw' }, async (args) => ({ contents: await fs.readFile(args.path, 'utf8'), loader: 'text' }));
  },
};

async function loadMascots() {
  const outfile = path.join(os.tmpdir(), `fifths-site-mascots-${process.pid}.mjs`);
  await build({ entryPoints: [path.join(SRC, 'index.ts')], bundle: true, platform: 'node', format: 'esm', outfile, plugins: [rawPlugin], logLevel: 'error' });
  try {
    return await import(pathToFileURL(outfile).href);
  } finally {
    await fs.rm(outfile, { force: true });
  }
}

/** The key of the action resolveAct picks, so the page doesn't need the fallback rules. */
function actKey(def, resolved) {
  return Object.keys(def.acts).find((k) => def.acts[k] === resolved) ?? null;
}

const { MASCOTS, GREETING, TAP_MOVES, resolveAct } = await loadMascots();
await fs.mkdir(OUT, { recursive: true });
for (const [key, def] of Object.entries(MASCOTS)) {
  const data = {
    svg: def.svg,
    viewBox: def.viewBox,
    blinkEyes: def.blinkEyes,
    faces: def.faces,
    acts: def.acts,
    greeting: actKey(def, resolveAct(key, GREETING[key])),
    tapMoves: TAP_MOVES[key].map((m) => actKey(def, resolveAct(key, m))).filter(Boolean),
  };
  await fs.writeFile(path.join(OUT, `${key}.json`), JSON.stringify(data) + '\n');
}
await fs.copyFile(path.join(SRC, 'mascot.css'), path.join(OUT, 'mascot.css'));
await build({
  entryPoints: [path.join(OUT, '_src', 'mascot.js')],
  bundle: true, format: 'iife', target: 'es2017', minify: true, legalComments: 'none',
  outfile: path.join(OUT, 'mascot.js'), logLevel: 'error',
});
console.log(`site/mascots: ${Object.keys(MASCOTS).join(', ')}, mascot.css, mascot.js`);
