// Starts both prototypes locally: mobile on :3000 and admin on :3001.
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const procs = [
  spawn(npm, ['run', 'dev', '-w', '@wallet/mobile'], { stdio: 'inherit' }),
  spawn(npm, ['run', 'dev', '-w', '@wallet/admin'], { stdio: 'inherit' }),
];
const stop = () => procs.forEach((p) => p.kill('SIGINT'));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
