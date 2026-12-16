// Starts the API server and the web dev server together (cross-platform,
// no extra dependency). Ctrl+C stops both; if one exits, the other is stopped.
import { spawn } from 'node:child_process';

const workspaces = ['@trd/server', '@trd/web'];
const children = workspaces.map((ws) =>
  spawn('npm', ['run', 'dev', '-w', ws], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  }),
);

let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // On Windows the child is a cmd.exe wrapper; kill its whole process tree.
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    else child.kill();
  }
  process.exitCode = code;
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
