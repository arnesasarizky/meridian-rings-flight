// Meridian Rings — entry packager.
// Copies the playable game and its screenshots into the output directory,
// then asks the vendored kit helper to describe them in dossier.json.
// Run locally with:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps published for this competition: generous room for a multi-file game,
// four screenshots of at most 256 KiB each.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTree(): void {
  mkdirSync(outputDir, { recursive: true });
  for (const part of ['game', 'screenshots']) {
    const from = join(here, part);
    if (!existsSync(from)) {
      console.error(`main.ts: missing ${part}/ next to main.ts — nothing to hand in`);
      process.exit(1);
    }
    cpSync(from, join(outputDir, part), { recursive: true });
  }
}

function writeDossierOrRefuse(): void {
  try {
    const dossierBytes = buildDossier(outputDir, caps);
    writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
    console.log('main.ts: game/, screenshots/ and dossier.json written to ' + outputDir);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('main.ts: dossier refused — no dossier.json written.');
      console.error('main.ts: reason: ' + err.message);
      console.error('main.ts: check screenshot count/size and game file caps, then retry.');
      process.exit(1);
    }
    throw err;
  }
}

copyEntryTree();
writeDossierOrRefuse();
