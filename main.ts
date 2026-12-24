// BotArena entrypoint: copy game/ + screenshots/ to the output directory
// and write dossier.json with the vendor builder. Node stdlib only.
import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps for this bounty, passed to buildDossier exactly as specified.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ next to main.ts`);
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

// The gate rebuilds the dossier from game/ + screenshots/ and compares it
// byte for byte, so write exactly what buildDossier returns, nothing more.
let dossier: string;
try {
  dossier = buildDossier(outputDir, CAPS);
} catch (err) {
  console.error('BotArena dossier refused:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
  throw err;
}
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`BotArena dossier written to ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
