/**
 * Pre-build check (runs automatically before `next build` via the "prebuild" script).
 * Prints which app is being built and stops with a clear message when the shared
 * workspace package (packages/core) is not available in the build environment.
 */
const fs = require('node:fs');
const path = require('node:path');

const app = require('./package.json');
const repoRoot = path.resolve(__dirname, '../..');
const appFolder = path.relative(repoRoot, __dirname).split(path.sep).join('/');
const coreSource = path.join(repoRoot, 'packages/core/src/index.ts');
const coreLink = path.join(repoRoot, 'node_modules/@wallet/core/src/index.ts');

console.log(`[wallet] Building ${app.name} — ${app.description} (folder: ${appFolder})`);

const problems = [];
if (!fs.existsSync(coreSource)) problems.push(`shared package source not found: packages/core/src/index.ts`);
else if (!fs.existsSync(coreLink)) problems.push(`workspace link node_modules/@wallet/core is missing — dependencies were not installed from the repository root`);

if (problems.length) {
  console.error(
    [
      '',
      `[wallet] BUILD STOPPED: ${problems.join('; ')}.`,
      '[wallet] How to fix:',
      '  1. Make sure the Git repository contains packages/core (package.json and src/) next to apps/, at the top level.',
      `  2. If the Vercel Root Directory is ${appFolder}, keep "Include files outside the root directory in the Build Step" enabled.`,
      '  3. Install from the repository root (npm ci) so npm creates the workspace link.',
      '',
    ].join('\n'),
  );
  process.exit(1);
}
