const assert = require('assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const Database = require('better-sqlite3');
const { snapshot, backupDay, pushSnapshot, backup, assertBackupRemote } = require('./backup-progress');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aha-words-ops-test-'));
const run = (command, args, cwd = temp) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
let db;
try {
  assert.doesNotThrow(() => assertBackupRemote('git@github.com:ethan6188/aha-words.git'));
  assert.doesNotThrow(() => assertBackupRemote('https://github.com/ethan6188/aha-words'));
  assert.doesNotThrow(() => assertBackupRemote('https://github.com/ethan6188/aha-words.git'));
  for (const url of ['git@github.com:someone/aha-words.git', 'https://github.com/ethan6188/other.git', 'https://github.com.evil.test/ethan6188/aha-words.git', 'https://token@github.com/ethan6188/aha-words.git']) {
    assert.throws(() => assertBackupRemote(url), /only authorized/);
  }
  assert.equal(backupDay(new Date('2026-12-07T22:59:59+08:00')), '2026-12-06');
  assert.equal(backupDay(new Date('2026-12-07T23:00:00+08:00')), '2026-12-07');
  assert.equal(backupDay(new Date('2026-12-08T00:30:00+08:00')), '2026-12-07');
  assert.equal(backupDay(new Date('2027-01-01T01:00:00+08:00')), '2026-12-31');
  const statusFile = path.join(temp, 'status.json');
  fs.writeFileSync(statusFile, JSON.stringify({ backupDay: '2026-12-07' }));
  assert.equal(backup(temp, statusFile, true, new Date('2026-12-07T23:01:00+08:00')), undefined);

  db = new Database(path.join(temp, 'learning.sqlite'));
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE words(id INTEGER PRIMARY KEY, word TEXT);
    CREATE TABLE progress(word_id INTEGER, state TEXT, due_at TEXT, interval_days REAL,
      ease REAL, reps INTEGER, lapses INTEGER, last_rating INTEGER, last_reviewed_at TEXT);
    CREATE TABLE sessions(id INTEGER PRIMARY KEY, scenario TEXT, phrase TEXT);
    CREATE TABLE session_progress(session_id INTEGER, completed_at TEXT);
    CREATE TABLE settings(key TEXT, value TEXT);
    INSERT INTO words VALUES(999, 'hello');
    INSERT INTO progress VALUES(999, 'learning', '2026-12-09 00:00:00', 2, 2.5, 1, 0, 2, '2026-12-07 12:00:00');
    INSERT INTO sessions VALUES(888, 'Planning', 'See you tomorrow.');
    INSERT INTO session_progress VALUES(888, '2026-12-07 12:30:00');
    INSERT INTO settings VALUES('daily_goal', '20');
    UPDATE progress SET reps=2;`);
  assert.ok(fs.statSync(path.join(temp, 'learning.sqlite-wal')).size > 0);
  const payload = snapshot(path.join(temp, 'learning.sqlite'));
  const data = JSON.parse(payload);
  assert.equal(data.progress[0].word, 'hello');
  assert.equal(data.progress[0].reps, 2);
  assert.equal(data.progress[0].word_id, undefined);
  assert.equal(data.sessions[0].phrase, 'See you tomorrow.');
  assert.equal(data.settings[0].value, '20');
  assert.equal(snapshot(path.join(temp, 'learning.sqlite')), payload);

  const remote = path.join(temp, 'remote.git');
  const work = path.join(temp, 'work');
  run('git', ['init', '--bare', remote]);
  run('git', ['init', '-b', 'main', work]);
  const git = args => run('git', args, work);
  git(['config', 'user.name', 'Ops Test']);
  git(['config', 'user.email', 'ops-test@example.invalid']);
  fs.writeFileSync(path.join(work, 'source.txt'), 'original\n');
  git(['add', 'source.txt']);
  git(['commit', '-m', 'fixture']);
  git(['remote', 'add', 'origin', remote]);
  fs.writeFileSync(path.join(work, 'source.txt'), 'unrelated staged work\n');
  git(['add', 'source.txt']);
  fs.writeFileSync(path.join(work, 'untracked.txt'), 'do not upload\n');
  const head = git(['rev-parse', 'HEAD']);
  const staged = git(['diff', '--cached']);
  const before = git(['status', '--porcelain']);
  const first = pushSnapshot(work, payload, '2026-12-07');
  assert.equal(first.changed, true);
  assert.equal(run('git', ['--git-dir', remote, 'show', `${first.commit}:learning-progress.json`]), payload.trim());
  assert.equal(run('git', ['--git-dir', remote, 'ls-tree', '--name-only', first.commit]), 'learning-progress.json');
  assert.deepEqual(pushSnapshot(work, payload, '2026-12-08'), { commit: first.commit, changed: false });
  db.exec('UPDATE progress SET reps=3');
  const second = pushSnapshot(work, snapshot(path.join(temp, 'learning.sqlite')), '2026-12-08');
  assert.equal(second.changed, true);
  assert.equal(run('git', ['--git-dir', remote, 'rev-parse', `${second.commit}^`]), first.commit);
  assert.equal(git(['rev-parse', 'HEAD']), head);
  assert.equal(git(['branch', '--show-current']), 'main');
  assert.equal(git(['diff', '--cached']), staged);
  assert.equal(git(['status', '--porcelain']), before);
  fs.writeFileSync(path.join(remote, 'hooks/pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  db.exec('UPDATE progress SET reps=4');
  assert.throws(() => pushSnapshot(work, snapshot(path.join(temp, 'learning.sqlite')), '2026-12-09'));
  assert.equal(run('git', ['--git-dir', remote, 'rev-parse', 'refs/heads/codex/learning-progress']), second.commit);
  assert.equal(git(['rev-parse', 'HEAD']), head);
  assert.equal(git(['diff', '--cached']), staged);
  git(['remote', 'set-url', 'origin', path.join(temp, 'missing.git')]);
  assert.throws(() => pushSnapshot(work, payload, '2026-12-10'));

  // Exercise health-check branches with fake commands, never the live service.
  const curl = path.join(temp, 'curl');
  const launchctl = path.join(temp, 'launchctl');
  const counter = path.join(temp, 'counter');
  const restarted = path.join(temp, 'restarted');
  fs.writeFileSync(curl, `#!/bin/sh\nn=$(cat '${counter}' 2>/dev/null || echo 0)\nn=$((n+1))\necho "$n" > '${counter}'\n[ "$n" -gt "$FAIL_COUNT" ]\n`, { mode: 0o755 });
  fs.writeFileSync(launchctl, `#!/bin/sh\nprintf '%s\\n' "$*" >> '${restarted}'\n`, { mode: 0o755 });
  const check = path.join(temp, 'check.sh');
  fs.writeFileSync(check, fs.readFileSync(path.join(__dirname, 'check-service.sh'), 'utf8')
    .replaceAll('/usr/bin/curl', curl).replaceAll('/bin/launchctl', launchctl).replaceAll('/bin/sleep', '/usr/bin/true'));
  for (const failures of [0, 2, 3, 99]) {
    fs.rmSync(counter, { force: true });
    fs.rmSync(restarted, { force: true });
    const options = { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, FAIL_COUNT: String(failures) } };
    if (failures === 99) assert.throws(() => execFileSync('/bin/zsh', [check], options));
    else execFileSync('/bin/zsh', [check], options);
    assert.equal(fs.existsSync(restarted), failures >= 3);
    if (failures >= 3) assert.equal(fs.readFileSync(restarted, 'utf8').trim(), `kickstart -k gui/${process.getuid()}/com.aha.ahawords`);
  }
  console.log('PASS: authorized public backup target, WAL snapshots, schedule/catch-up, isolated/idempotent Git pushes, failure safety, health-check recovery.');
} finally {
  if (db) db.close();
  fs.rmSync(temp, { recursive: true, force: true });
}
