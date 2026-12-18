import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { randomBytes, randomInt, createHash } from 'node:crypto'
import webpush from 'web-push'
process.umask(0o077)
mkdirSync('data', { recursive: true })
export const db = new DatabaseSync(
  process.env.DATABASE || 'data/whoville.sqlite',
)
export const one = (sql, ...args) => db.prepare(sql).get(...args)
export const all = (sql, ...args) => db.prepare(sql).all(...args)
export const run = (sql, ...args) => db.prepare(sql).run(...args)
export const id = (n = 16) => randomBytes(n).toString('hex')
export const digest = (x) => createHash('sha256').update(x).digest('hex')
export function check(
  test,
  message = 'You don’t have permission for that.',
  status = 403,
) {
  if (!test) throw Object.assign(new Error(message), { status })
}
export function str(value, max = 100, required = false) {
  const s = String(value ?? '').trim()
  check(
    s.length <= max && (!required || s.length),
    'Check the required fields and their lengths.',
    400,
  )
  return s
}
export function email(value) {
  const s = str(value, 254, true).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s), 'Enter a valid email.', 400)
  return s
}
export function photo(value) {
  if (!value) return ''
  check(
    typeof value === 'string' &&
      value.startsWith('data:image/webp;base64,') &&
      value.length < 180000,
    'Choose a smaller photo.',
    400,
  )
  return value
}
export function draw(users) {
  check(users.length >= 2, 'At least two people must join first.', 400)
  // Reject the whole permutation if it contains any fixed point.
  const to = [...users]
  do {
    for (let i = to.length - 1; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[to[j], to[i]] = [to[i], to[j]]
    }
  } while (to.some((u, i) => u === users[i]))
  return to
}
db.exec(`
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT,email TEXT UNIQUE,photo TEXT DEFAULT '',password TEXT,recovery TEXT,google TEXT UNIQUE,prefs TEXT DEFAULT '{}',created INTEGER);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid TEXT REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS resets(hash TEXT PRIMARY KEY,uid TEXT REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY,creator TEXT REFERENCES users,owner TEXT REFERENCES users,details TEXT,phase TEXT DEFAULT 'open',created INTEGER);
CREATE TABLE IF NOT EXISTS members(g TEXT REFERENCES groups,u TEXT REFERENCES users,role TEXT,status TEXT,joined INTEGER,alias TEXT DEFAULT '',picture TEXT DEFAULT '',PRIMARY KEY(g,u));
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,g TEXT REFERENCES groups,creator TEXT,expires INTEGER,active INTEGER,name TEXT,email TEXT,picture TEXT);
CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,g TEXT REFERENCES groups,buyer TEXT,recipient TEXT,created INTEGER,UNIQUE(g,buyer),UNIQUE(g,recipient),CHECK(buyer<>recipient));
CREATE TABLE IF NOT EXISTS wishes(g TEXT,u TEXT,confirmed INTEGER,created INTEGER,updated INTEGER,PRIMARY KEY(g,u),FOREIGN KEY(g,u) REFERENCES members);
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,g TEXT,u TEXT,details TEXT,created INTEGER,FOREIGN KEY(g,u) REFERENCES wishes);
CREATE TABLE IF NOT EXISTS progress(a TEXT REFERENCES assignments ON DELETE CASCADE,item TEXT REFERENCES items ON DELETE CASCADE,stage INTEGER,updated INTEGER,PRIMARY KEY(a,item));
CREATE TABLE IF NOT EXISTS notes(a TEXT PRIMARY KEY REFERENCES assignments ON DELETE CASCADE,body TEXT,created INTEGER,updated INTEGER);
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,g TEXT,a TEXT REFERENCES assignments ON DELETE CASCADE,sender TEXT,body TEXT,image TEXT,reply TEXT,time INTEGER);
CREATE INDEX IF NOT EXISTS timeline ON messages(g,a,time);
CREATE TABLE IF NOT EXISTS reads(g TEXT,room TEXT,u TEXT,time INTEGER,PRIMARY KEY(g,room,u));
CREATE TABLE IF NOT EXISTS notifications(id TEXT PRIMARY KEY,u TEXT,g TEXT,kind TEXT,body TEXT,target TEXT,time INTEGER,seen INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS inbox ON notifications(u,time);
CREATE TABLE IF NOT EXISTS activity(id TEXT PRIMARY KEY,g TEXT,actor TEXT,action TEXT,subject TEXT,time INTEGER);
CREATE TABLE IF NOT EXISTS reminders(g TEXT,k TEXT,PRIMARY KEY(g,k));
CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,u TEXT,details TEXT);
CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,v TEXT);
`)
const keys = one("SELECT v FROM config WHERE k='vapid'")
const vapid = keys ? JSON.parse(keys.v) : webpush.generateVAPIDKeys()
if (!keys) run("INSERT INTO config VALUES('vapid',?)", JSON.stringify(vapid))
export const pushKey = vapid.publicKey
webpush.setVapidDetails(
  process.env.VAPID_CONTACT || 'mailto:admin@example.com',
  pushKey,
  vapid.privateKey,
)
export const streams = new Map()
export function closeSessions(uid, key) {
  for (const [res, c] of streams)
    if (c.u === uid && (!key || c.key === key)) {
      streams.delete(res)
      res.write('event: revoked\ndata: {}\n\n')
      res.end()
    }
}
export function signal(u, type = 'refresh', data = {}) {
  for (const [res, client] of streams)
    if (client.u === u)
      res.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n')
}
export const people = (g) =>
  all("SELECT u,role FROM members WHERE g=? AND status='active'", g)
export function broadcast(g) {
  for (const { u } of people(g)) signal(u)
}
export function notify(u, g, kind, body, target = 'info') {
  const prefs = JSON.parse(one('SELECT prefs FROM users WHERE id=?', u).prefs)
  if (prefs[kind] === false) return
  const key = id()
  run(
    'INSERT INTO notifications VALUES(?,?,?,?,?,?,?,0)',
    key,
    u,
    g,
    kind,
    body,
    target,
    Date.now(),
  )
  setImmediate(() => {
    if (!one('SELECT 1 FROM notifications WHERE id=?', key)) return
    signal(u, 'notice', { body, g, target })
    for (const sub of all('SELECT * FROM subscriptions WHERE u=?', u)) {
      Promise.resolve()
        .then(() =>
          webpush.sendNotification(
            JSON.parse(sub.details),
            JSON.stringify({ body }),
          ),
        )
        .catch((e) => {
          if ([404, 410].includes(e.statusCode))
            run('DELETE FROM subscriptions WHERE endpoint=?', sub.endpoint)
        })
    }
  })
}
export function announce(
  g,
  body,
  target = 'info',
  kind = 'group',
  except = '',
  admins = false,
) {
  for (const { u, role } of people(g))
    if (u !== except && (!admins || role === 'admin'))
      notify(u, g, kind, body, target)
}
export function reminders() {
  const now = Date.now()
  for (const group of all('SELECT * FROM groups')) {
    const d = JSON.parse(group.details),
      g = group.id
    for (const [at, key, body, target] of [
      [
        d.deadline,
        'wishlist',
        'Your wishlist deadline is less than a day away.',
        'wishlist',
      ],
      [
        d.exchange,
        'exchange',
        'Your gift exchange is less than a day away.',
        'home',
      ],
      [
        d.reveal,
        'reveal',
        'It’s time to open your Secret Santa reveal!',
        'home',
      ],
    ]) {
      if (
        !at ||
        (key === 'reveal'
          ? group.phase !== 'final' || now < at
          : now >= at || now < at - 86400000)
      )
        continue
      if (
        run('INSERT OR IGNORE INTO reminders VALUES(?,?)', g, key + at).changes
      ) {
        announce(g, body, target, 'santa')
        broadcast(g)
      }
    }
  }
  run('DELETE FROM sessions WHERE expires<=?', now)
  run('DELETE FROM resets WHERE expires<=?', now)
}
