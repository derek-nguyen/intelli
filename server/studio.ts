// Compose grants only SETUID/SETGID to this launcher. Each child loads its own
// secrets after dropping privileges. Never load a shared environment file here.
import { spawn, type ChildProcess } from 'node:child_process';
import { statSync } from 'node:fs';

const children = new Set<ChildProcess>();
let stopping = false;
function stop(code: number) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.connected) child.disconnect();
  // PID 1 exiting tears down the namespace even if a child stops responding.
  setTimeout(() => process.exit(1), 8000).unref();
}

if (!process.setgroups || !process.setgid || !process.setuid) throw Error('Linux container required');
process.setgroups([]);
const services = [
  { uid: 1001, dir: 'app', entry: 'main', env: { INTELLI_SERVE_SAMPLE: '1' } },
  { uid: 1000, dir: 'remote', entry: 'remote', env: { INTELLI_KB_MODEL: '/run/model', INTELLI_REMOTE_BIND: 'bridge' } },
];
for (const { uid, dir } of services) {
  const stat = statSync('/run/' + dir);
  if (stat.uid !== uid || (stat.mode & 0o077)) throw Error('Expected private mount for ' + dir);
}
for (const { uid, dir, entry, env } of services) {
  const child = spawn(process.execPath, ['--env-file=/run/' + dir + '/env', 'server/' + entry + '.ts'], {
    uid, gid: uid, env: { PATH: process.env.PATH, ...env }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  children.add(child);
  child.on('error', () => stop(1));
  child.on('exit', () => {
    children.delete(child);
    stop(1);
  });
}
process.setgid(1002);
process.setuid(1002);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
