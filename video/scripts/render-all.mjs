#!/usr/bin/env node
/* ============================================================
   Power HTML · Promo Film — one-command build
   build-timeline → audio mix/master → render both formats → QA
   (TTS and screenshot capture are separate because they need
    network / the built app; run `python scripts/tts.py` and
    `node scripts/capture.mjs` first when copy or UI changes.)
   ============================================================ */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const skipAudio = args.includes('--skip-audio');
const skipQa = args.includes('--skip-qa');
const crfIdx = args.indexOf('--crf');
const crf = crfIdx !== -1 ? args[crfIdx + 1] : '17';

function run(cmd, cmdArgs, label) {
  console.log(`\n▶ ${label}\n  $ ${cmd} ${cmdArgs.join(' ')}`);
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', shell: false });
  if (r.status !== 0) {
    console.error(`✖ step failed: ${label} (exit ${r.status})`);
    process.exit(r.status || 1);
  }
}

run(process.execPath, ['scripts/build-timeline.mjs'], '1/4 build timeline');
if (!skipAudio) run(process.execPath, ['scripts/build-audio.mjs'], '2/4 synthesize BGM/SFX + mix master');
run(process.execPath, ['scripts/render.mjs', '--format', 'both', '--crf', crf], '3/4 render frames + encode xhs / github');
if (!skipQa) run(process.execPath, ['scripts/qa.mjs'], '4/4 QA report');
console.log('\n✔ All done. Outputs are in video/out/.');