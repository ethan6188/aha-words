const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Database = require('better-sqlite3');

process.env.TZ = 'Asia/Shanghai';
const branch = 'codex/learning-progress';
const filename = 'learning-progress.json';

function run(root, command, args, input) {
  return execFileSync(command, args, {
    cwd: root, input, encoding: 'utf8', timeout: 60000, stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: '/usr/bin/ssh -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=15 -o ServerAliveCountMax=2' },
  }).trim();
}

function snapshot(dbPath) {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    // One read transaction includes committed WAL data, without stopping the app.
    return JSON.stringify(db.transaction(() => ({
      version: 1,
      progress: db.prepare(`SELECT w.word, p.state, p.due_at, p.interval_days, p.ease,
        p.reps, p.lapses, p.last_rating, p.last_reviewed_at
        FROM progress p JOIN words w ON w.id=p.word_id ORDER BY w.word`).all(),
      sessions: db.prepare(`SELECT s.scenario, s.phrase, p.completed_at
        FROM session_progress p JOIN sessions s ON s.id=p.session_id
        ORDER BY s.scenario, s.phrase`).all(),
      settings: db.prepare('SELECT key, value FROM settings ORDER BY key').all(),
    }))(), null, 2) + '\n';
  } finally {
    db.close();
  }
}

function backupDay(now) {
  const cutoff = new Date(now);
  cutoff.setHours(23, 0, 0, 0);
  if (now < cutoff) cutoff.setDate(cutoff.getDate() - 1);
  return cutoff.toISOString().slice(0, 10);
}

function pushSnapshot(root, payload, day) {
  const git = (args, input) => run(root, 'git', args, input);
  const remote = git(['ls-remote', 'origin', `refs/heads/${branch}`]);
  let parent;
  if (remote) {
    git(['fetch', '--no-tags', 'origin', `refs/heads/${branch}:refs/remotes/origin/${branch}`]);
    parent = git(['rev-parse', `refs/remotes/origin/${branch}`]);
    const previous = run(root, 'git', ['show', `${parent}:${filename}`]);
    if (previous === payload.trim()) return { commit: parent, changed: false };
  }
  // Git objects keep the backup completely separate from main and its index.
  const blob = git(['hash-object', '-w', '--stdin'], payload);
  const tree = git(['mktree'], `100644 blob ${blob}\t${filename}\n`);
  const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : [])], `backup: learning progress (due ${day} 23:00 Asia/Shanghai)\n`);
  git(['push', 'origin', `${commit}:refs/heads/${branch}`]);
  return { commit, changed: true };
}

function writeAtomic(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, contents, { mode: 0o600 });
  fs.renameSync(temp, file);
}

function assertBackupRemote(url) {
  // Owner approved public progress in this repository on 2026-12-07.
  if (!/^(?:git@github\.com:|https:\/\/github\.com\/)ethan6188\/aha-words(?:\.git)?$/.test(url)) {
    throw new Error('Learning backups are only authorized for ethan6188/aha-words.');
  }
}

function backup(root, statusFile, dueOnly = false, now = new Date()) {
  const day = backupDay(now);
  const status = fs.existsSync(statusFile) ? JSON.parse(fs.readFileSync(statusFile, 'utf8')) : {};
  if (dueOnly && status.backupDay >= day) return;
  const payload = snapshot(path.join(root, 'data/aha-words.sqlite'));
  writeAtomic(path.join(root, 'data', filename), payload);
  assertBackupRemote(run(root, 'git', ['remote', 'get-url', 'origin']));
  run(root, 'git', ['remote', 'get-url', '--push', '--all', 'origin']).split('\n').forEach(assertBackupRemote);
  const result = pushSnapshot(root, payload, day);
  writeAtomic(statusFile, JSON.stringify({ backupDay: day, checkedAt: now.toISOString(), ...result }, null, 2) + '\n');
  console.log(`${now.toISOString()} Backup verified: ${branch} ${result.commit} (${result.changed ? 'pushed' : 'unchanged'}).`);
  return result;
}

if (require.main === module) {
  try {
    if (process.argv.slice(2).some(arg => arg !== '--if-due')) throw new Error('Usage: node ops/backup-progress.js [--if-due]');
    backup(path.resolve(__dirname, '..'), path.join(require('os').homedir(), 'Library/Logs/aha-words/progress-backup-status.json'), process.argv.includes('--if-due'));
  } catch (error) {
    console.error(`${new Date().toISOString()} Backup failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { snapshot, backupDay, pushSnapshot, backup, assertBackupRemote };
