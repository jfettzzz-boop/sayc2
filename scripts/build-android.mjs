import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const apiUrl = (process.env.SAYC_API_URL ?? '').trim();
if (!/^https:\/\/[^\s/]+(\/\S*)?$/i.test(apiUrl)) {
  console.error('SAYC_API_URL must be a valid https:// URL for the Android build.');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const ng = require.resolve('@angular/cli/bin/ng.js');
const cap = require.resolve('@capacitor/cli/bin/capacitor');

const run = (cmd, args) => {
  const res = spawnSync(cmd, args, { stdio: 'inherit' });
  if ((res.status ?? 1) !== 0) process.exit(res.status ?? 1);
};

run(process.execPath, [ng, 'build', '--configuration', 'production', '--define', `SAYC_API_URL=${JSON.stringify(apiUrl)}`]);
run(process.execPath, [cap, 'sync', 'android']);