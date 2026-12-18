import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import sharp from 'sharp'
import nodemailer from 'nodemailer'
import {
  db,
  run,
  one,
  check,
  id,
  digest,
  str,
  email,
  photo,
  streams,
  signal,
  closeSessions,
  pushKey,
  reminders,
} from './backend/store.mjs'
import { state, preview, action } from './backend/groups.mjs'
const port = Number(process.env.PORT || 3000),
  base = process.env.APP_URL || 'http://localhost:' + port
const google = !!(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
)
const smtp =
  process.env.SMTP_URL && nodemailer.createTransport(process.env.SMTP_URL)
const derive = promisify(scrypt)
const hash = async (pass, salt = id()) => {
  check(
    typeof pass === 'string' && pass.length >= 8 && pass.length <= 256,
    'Use 8–256 characters for your password.',
    400,
  )
  return salt + ':' + (await derive(pass, salt, 64)).toString('hex')
}
const cookie = (name, value, age) =>
  name +
  '=' +
  value +
  '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
  age +
  (base.startsWith('https:') ? '; Secure' : '')
function session(res, u) {
  const token = id(32)
  run(
    'INSERT INTO sessions VALUES(?,?,?)',
    digest(token),
    u,
    Date.now() + 2592000000,
  )
  res.setHeader('Set-Cookie', cookie('whoville', token, 2592000))
}
const userFor = (key) =>
  one(
    'SELECT users.* FROM users JOIN sessions ON uid=users.id WHERE hash=? AND expires>?',
    key,
    Date.now(),
  )
const attempts = new Map()
function limit(key, max = 30) {
  const now = Date.now(),
    bucket = attempts.get(key) || { start: now, n: 0 }
  if (now - bucket.start > 60000) {
    bucket.n = 0
    bucket.start = now
  }
  check(++bucket.n <= max, 'Too many attempts. Try again in a minute.', 429)
  attempts.set(key, bucket)
}
const redirect = (res, url) => {
  res.writeHead(303, { Location: url })
  res.end()
}
async function oauth(req, res, url, cookies) {
  check(google, 'Google sign-in isn’t configured.', 503)
  const client_id = process.env.GOOGLE_CLIENT_ID,
    redirect_uri = base + '/auth/callback'
  if (url.pathname === '/auth/google') {
    const state = id(32)
    res.setHeader('Set-Cookie', cookie('oauth', state, 600))
    return redirect(
      res,
      'https://accounts.google.com/o/oauth2/v2/auth?' +
        new URLSearchParams({
          state,
          client_id,
          redirect_uri,
          scope: 'openid email profile',
          response_type: 'code',
        }),
    )
  }
  check(cookies.oauth && cookies.oauth === url.searchParams.get('state'))
  const token = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id,
      redirect_uri,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code: url.searchParams.get('code'),
    }),
  }).then((r) => r.json())
  check(token.access_token)
  const profile = await fetch(
    'https://openidconnect.googleapis.com/v1/userinfo',
    { headers: { Authorization: 'Bearer ' + token.access_token } },
  ).then((r) => r.json())
  check(profile.email_verified && profile.sub)
  let user = one('SELECT * FROM users WHERE google=?', profile.sub)
  if (!user) {
    const address = email(profile.email)
    if (one('SELECT 1 FROM users WHERE email=?', address))
      return redirect(res, '/?error=email')
    const uid = id()
    run(
      'INSERT INTO users(id,name,email,google,created) VALUES(?,?,?,?,?)',
      uid,
      str(profile.name || address.split('@')[0], 80, true),
      address,
      profile.sub,
      Date.now(),
    )
    user = { id: uid }
  }
  session(res, user.id)
  redirect(res, '/')
}
async function api(req, res, b, key) {
  const { op } = b
  if (op === 'preview') return preview(b.code)
  if (['signup', 'login', 'recover', 'reset'].includes(op)) {
    limit(req.socket.remoteAddress + ':auth')
    const address = email(b.email),
      user = one('SELECT * FROM users WHERE email=?', address)
    limit(address, 15)
    if (op === 'signup') {
      const password = await hash(b.password),
        uid = id(),
        recovery = id(16)
      check(
        !one('SELECT 1 FROM users WHERE email=?', address),
        'That address is registered. Try logging in.',
        409,
      )
      run(
        'INSERT INTO users(id,name,email,password,recovery,created) VALUES(?,?,?,?,?,?)',
        uid,
        str(b.name, 80, true),
        address,
        password,
        digest(recovery),
        Date.now(),
      )
      session(res, uid)
      return { recovery }
    }
    if (op === 'login') {
      const pwd = await hash(b.password, user?.password?.split(':')[0])
      check(
        user?.password &&
          timingSafeEqual(Buffer.from(pwd), Buffer.from(user.password)),
        'Check your email and password.',
        401,
      )
      session(res, user.id)
      return {}
    }
    if (op === 'recover') {
      check(smtp, 'Use the recovery key you saved at sign-up.', 400)
      if (user?.password) {
        const code = id(24)
        run(
          'INSERT INTO resets VALUES(?,?,?)',
          digest(code),
          user.id,
          Date.now() + 900000,
        )
        smtp
          .sendMail({
            from: process.env.MAIL_FROM,
            to: address,
            subject: 'Reset your Whoville password',
            text:
              'Your one-time recovery key is ' +
              code +
              '. It expires in 15 minutes.',
          })
          .catch(() => console.error('Mail delivery failed'))
      }
      return {}
    }
    const password = await hash(b.password),
      proof = digest(str(b.code, 100, true))
    check(
      user?.password &&
        (user.recovery === proof ||
          one(
            'SELECT 1 FROM resets WHERE hash=? AND uid=? AND expires>?',
            proof,
            user.id,
            Date.now(),
          )) &&
        one('SELECT password FROM users WHERE id=?', user.id)?.password ===
          user.password,
      'Invalid or expired recovery key.',
      400,
    )
    const recovery = id()
    run(
      'UPDATE users SET password=?,recovery=? WHERE id=?',
      password,
      digest(recovery),
      user.id,
    )
    run('DELETE FROM resets WHERE uid=?', user.id)
    run('DELETE FROM sessions WHERE uid=?', user.id)
    run('DELETE FROM subscriptions WHERE u=?', user.id)
    closeSessions(user.id)
    session(res, user.id)
    return { recovery }
  }
  if (b.image || b.picture) {
    for (const field of ['image', 'picture'])
      if (b[field]) {
        check(
          typeof b[field] === 'string' && b[field].startsWith('data:image/'),
          'Invalid image.',
          400,
        )
        const size = field === 'picture' ? 200 : op === 'send' ? 1100 : 320
        const bytes = await sharp(
          Buffer.from(b[field].split(',')[1] || '', 'base64'),
          { limitInputPixels: 16000000 },
        )
          .rotate()
          .resize(size, size, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer()
          .catch(() => null)
        check(bytes, 'Try another image.', 400)
        b[field] = 'data:image/webp;base64,' + bytes.toString('base64')
      }
  }
  const user = userFor(key)
  if (op === 'state')
    return {
      google,
      mail: !!smtp,
      pushKey,
      ...(user ? state(user, str(b.g)) : { user: null }),
    }
  check(user, 'Please log in again.', 401)
  const u = user.id
  if (op === 'logout') {
    run('DELETE FROM sessions WHERE hash=?', key)
    res.setHeader('Set-Cookie', cookie('whoville', '', 0))
    closeSessions(u, key)
    return {}
  }
  if (op === 'profile') {
    const prefs = {}
    for (const k of [
      'santa',
      'chat',
      'group',
      'motion',
      'sound',
      'snow',
      'presence',
      'warm',
    ])
      prefs[k] = !!b.prefs?.[k]
    const address = email(b.email)
    if (address !== user.email) {
      check(
        user.password &&
          (await hash(b.password, user.password.split(':')[0])) ===
            user.password,
        'Check your password.',
      )
      check(
        !one('SELECT 1 FROM users WHERE email=?', address),
        'That email is already registered.',
        409,
      )
    }
    run(
      'UPDATE users SET email=?,name=?,photo=?,prefs=? WHERE id=?',
      address,
      str(b.name, 80, true),
      photo(b.picture),
      JSON.stringify(prefs),
      u,
    )
    signal(u)
    return {}
  }
  if (op === 'seen') {
    if (b.id)
      run('UPDATE notifications SET seen=1 WHERE id=? AND u=?', str(b.id), u)
    else run('UPDATE notifications SET seen=1 WHERE u=?', u)
    signal(u)
    return {}
  }
  if (op === 'push') {
    const endpoint = str(b.subscription?.endpoint, 1500, true)
    check(
      /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]*\.push\.services\.mozilla\.com|[a-z0-9.-]*\.notify\.windows\.com|(?:[a-z0-9-]+\.)*web\.push\.apple\.com)\//i.test(
        endpoint,
      ),
    )
    if (!b.off) {
      const keys = b.subscription?.keys
      check(
        typeof keys?.auth === 'string' &&
          typeof keys?.p256dh === 'string' &&
          Buffer.from(keys.auth, 'base64url').length === 16 &&
          Buffer.from(keys.p256dh, 'base64url').length === 65,
        'Invalid push subscription.',
        400,
      )
    }
    if (b.off)
      run('DELETE FROM subscriptions WHERE u=? AND endpoint=?', u, endpoint)
    else
      run(
        'INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)',
        endpoint,
        u,
        JSON.stringify({ endpoint, keys: b.subscription.keys }),
      )
    return {}
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = action(op, user, b)
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
const mime = {
  html: 'text/html',
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  jpeg: 'image/jpeg',
  woff2: 'font/woff2',
  webmanifest: 'application/manifest+json',
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  try {
    const url = new URL(req.url, base),
      path = url.pathname
    const cookies = Object.fromEntries(
      (req.headers.cookie || '').split(/; */).map((x) => x.split('=')),
    )
    const key = digest(cookies.whoville || '')
    if (path === '/auth/google' || path === '/auth/callback')
      return await oauth(req, res, url, cookies)
    if (path === '/events') {
      const user = userFor(key)
      check(user)
      check(
        !req.headers.origin ||
          req.headers.origin === base ||
          (!process.env.APP_URL &&
            new URL(req.headers.origin).host === req.headers.host),
      )
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'X-Accel-Buffering': 'no',
      })
      streams.set(res, {
        u: user.id,
        key,
        visible: JSON.parse(user.prefs).presence !== false,
      })
      res.write('retry: 2500\nevent: refresh\ndata: {}\n\n')
      res.on('close', () => streams.delete(res))
      return
    }
    if (path === '/api') {
      check(
        req.method === 'POST' &&
          req.headers['content-type'] === 'application/json' &&
          (!req.headers.origin ||
            req.headers.origin === base ||
            (!process.env.APP_URL &&
              new URL(req.headers.origin).host === req.headers.host)),
      )
      let body = '',
        size = 0
      for await (const chunk of req) {
        size += chunk.length
        check(size < 2400000, 'Image too large.', 413)
        body += chunk.toString('latin1')
      }
      let b
      try {
        b = JSON.parse(Buffer.from(body, 'latin1').toString())
      } catch {
        check(false, 'Invalid JSON.', 400)
      }
      check(b && typeof b.op === 'string')
      if (b.image || b.picture) {
        check(userFor(key))
        limit('upload:' + key, 60)
      }
      if (b.op === 'send') limit('chat:' + key, 100)
      const result = await api(req, res, b, key)
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(result))
      return
    }
    const file = path === '/' ? '/index.html' : path,
      ext = file.split('.').pop()
    check(
      /^\/[a-zA-Z0-9_.\/-]+$/.test(file) &&
        !file.includes('..') &&
        Object.hasOwn(mime, ext),
      'Not found.',
      404,
    )
    const data = await readFile('dist' + file).catch(() => null)
    check(data, 'Not found.', 404)
    if (file.startsWith('/assets/'))
      res.setHeader('Cache-Control', 'public,max-age=31536000,immutable')
    res.setHeader('Content-Type', mime[ext])
    res.end(data)
  } catch (e) {
    if (!e.status) console.error(e)
    res.writeHead(e.status || 500, { 'Content-Type': 'application/json' })
    res.end(
      JSON.stringify({
        error: e.status ? e.message : 'Something went wrong. Please try again.',
      }),
    )
  }
})
setInterval(() => {
  for (const [key, value] of attempts)
    if (Date.now() - value.start > 60000) attempts.delete(key)
  for (const [res, c] of streams) {
    const user = userFor(c.key)
    if (!user) {
      closeSessions(c.u, c.key)
    } else {
      c.visible = JSON.parse(user.prefs).presence !== false
      res.write(': heartbeat\n\n')
    }
  }
  reminders()
}, 15000).unref()
server.listen(port, process.env.HOST || '127.0.0.1', () =>
  console.log('Whoville running at ' + base),
)
