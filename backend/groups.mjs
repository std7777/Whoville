import { DateTime } from 'luxon'
import {
  one,
  all,
  run,
  id,
  check,
  str,
  email,
  photo,
  draw,
  signal,
  people,
  broadcast,
  notify,
  announce,
} from './store.mjs'
import { personal } from './personal.mjs'
const parse = JSON.parse
function details(b) {
  const zone = str(b.zone, 80, true)
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
  } catch {
    check(false, 'Choose a valid time zone.', 400)
  }
  const time = (key, optional = false) => {
    if (optional && !b[key]) return null
    const t = DateTime.fromISO(str(b[key], 20), { zone })
    check(
      t.isValid && t.toFormat("yyyy-MM-dd'T'HH:mm") === b[key],
      'Check the dates and time zone.',
      400,
    )
    return t.toMillis()
  }
  const min = Number(b.min || 0),
    max = Number(b.max || 0)
  check(
    min >= 0 && max >= min && max < 1e10 && /^[A-Z]{3}$/.test(b.currency),
    'Check your budget and currency.',
    400,
  )
  const exchange = time('exchange'),
    reveal = b.reveal ? time('reveal') : exchange
  const allot = time('allot', true),
    deadline = time('deadline', true)
  check(
    !allot || allot <= exchange,
    'Schedule the draw before the exchange.',
    400,
  )
  return {
    name: str(b.name, 64, true),
    event: str(b.event, 64) || 'Secret Santa',
    description: str(b.description, 1000),
    type: str(b.type),
    picture: photo(b.picture),
    location: str(b.location, 200),
    rules: str(b.rules, 2000),
    instructions: str(b.instructions, 500),
    min,
    max,
    currency: b.currency,
    zone,
    exchange,
    reveal,
    allot,
    deadline,
    approval: !!b.approval,
    mode: b.mode === 'group' ? 'group' : 'individual',
    animate: b.animate !== false,
  }
}
const invite = (g, u, b = {}) => {
  const code = id(8).toUpperCase()
  run(
    'INSERT INTO invites VALUES(?,?,?,?,1,?,?,?)',
    code,
    g,
    u,
    Date.now() + 30 * 86400000,
    str(b.name),
    b.email ? email(b.email) : '',
    photo(b.picture),
  )
  return code
}
const valid = (code) => {
  const i = one(
    'SELECT * FROM invites WHERE code=? AND active=1 AND expires>?',
    str(code).toUpperCase(),
    Date.now(),
  )
  check(i, 'This invitation is invalid, expired or revoked.', 404)
  return i
}
const group = (g) => {
  const row = one('SELECT * FROM groups WHERE id=?', g)
  check(row, 'Group not found.', 404)
  return { ...parse(row.details), id: g, owner: row.owner, phase: row.phase }
}
const roster = (g) =>
  all(
    `SELECT u.id,coalesce(nullif(m.alias,''),u.name) name,coalesce(nullif(m.picture,''),u.photo) photo,m.role,m.status FROM members m JOIN users u ON m.u=u.id WHERE m.g=? AND m.status IN ('active','pending') ORDER BY joined`,
    g,
  )
export function preview(code) {
  const i = valid(code),
    d = group(i.g)
  return {
    id: d.id,
    name: d.name,
    description: d.description,
    picture: d.picture,
    admins: roster(i.g)
      .filter((m) => m.role === 'admin')
      .map((m) => m.name),
    approval: !i.email && d.approval,
    personal: !!i.email,
  }
}
const wishlist = (g, u) =>
  one('SELECT confirmed,updated FROM wishes WHERE g=? AND u=?', g, u) || {
    confirmed: 0,
  }
const items = (g, u) =>
  all(
    'SELECT id,details FROM items WHERE g=? AND u=? ORDER BY created',
    g,
    u,
  ).map((row) => ({ id: row.id, ...parse(row.details) }))
const assignment = (g, u) =>
  one('SELECT * FROM assignments WHERE g=? AND buyer=?', g, u)
const santa = (g, u) =>
  one('SELECT * FROM assignments WHERE g=? AND recipient=?', g, u)
export function state(user, selected) {
  const u = user.id
  const groups = all(
    "SELECT g,role FROM members WHERE u=? AND status='active' ORDER BY joined DESC",
    u,
  ).map(({ g, role }) => {
    const d = group(g)
    return {
      ...d,
      role,
      count: people(g).length,
      confirmed: !!wishlist(g, u).confirmed,
    }
  })
  const result = {
    now: Date.now(),
    user: {
      id: u,
      name: user.name,
      email: user.email,
      photo: user.photo,
      prefs: parse(user.prefs),
      google: !!user.google,
    },
    groups,
    notices: all(
      'SELECT id,g,kind,body,target,time,seen FROM notifications WHERE u=? ORDER BY time DESC,rowid DESC LIMIT 100',
      u,
    ),
  }
  const d = groups.find((x) => x.id === selected) || groups[0]
  if (!d) return result
  const g = d.id,
    admin = d.role === 'admin',
    members = roster(g)
  const active = members.filter((x) => x.status === 'active')
  const current = {
    ...d,
    members: active,
    items: items(g, u),
    unread: {},
    locked: !!d.deadline && Date.now() >= d.deadline,
  }
  const shared = one(
    "SELECT code,expires FROM invites WHERE g=? AND active=1 AND expires>? AND email=''",
    g,
    Date.now(),
  )
  if (shared) current.shared = shared
  if (admin) {
    current.pending = members.filter((x) => x.status === 'pending')
    current.invites = all(
      'SELECT code,name,email,picture,expires FROM invites WHERE g=? AND active=1 AND expires>?',
      g,
      Date.now(),
    )
    current.log = all(
      'SELECT action,time FROM activity WHERE g=? ORDER BY time DESC,rowid DESC LIMIT 50',
      g,
    )
  }
  const rooms = { group: null }
  if (d.phase === 'final') {
    const a = assignment(g, u),
      from = santa(g, u)
    const person = (uid) => active.find((x) => x.id === uid)
    const list = wishlist(g, a.recipient)
    current.recipient = person(a.recipient)
    current.shopping = list.confirmed
      ? items(g, a.recipient).map((i) => ({
          ...i,
          stage:
            one('SELECT stage FROM progress WHERE a=? AND item=?', a.id, i.id)
              ?.stage || 0,
        }))
      : null
    current.notes = one('SELECT body FROM notes WHERE a=?', a.id)?.body || ''
    rooms.giving = a.id
    rooms.mystery = from.id
    if (Date.now() >= d.reveal) {
      current.revealed = person(from.buyer)
      if (d.mode === 'group')
        current.pairs = all(
          'SELECT buyer,recipient FROM assignments WHERE g=?',
          g,
        )
    }
  }
  for (const [key, a] of Object.entries(rooms)) {
    current.unread[key] = one(
      'SELECT count(*) n FROM messages WHERE g=? AND a IS ? AND sender<>? AND time>coalesce((SELECT time FROM reads WHERE g=? AND room=? AND u=?),0)',
      g,
      a,
      u,
      g,
      a || 'group',
      u,
    ).n
  }
  result.group = current
  return result
}
function record(g, u, message, subject = '') {
  run(
    'INSERT INTO activity VALUES(?,?,?,?,?,?)',
    id(),
    g,
    u,
    message,
    subject,
    Date.now(),
  )
}
function add(g, u, role = 'member', status = 'active', i = {}) {
  run(
    `INSERT INTO members VALUES(?,?,?,?,?,?,?) ON CONFLICT(g,u) DO UPDATE SET role=excluded.role,status=excluded.status,joined=excluded.joined,alias=excluded.alias,picture=excluded.picture`,
    g,
    u,
    role,
    status,
    Date.now(),
    i.name || '',
    i.picture || '',
  )
}
function invalidate(g, d) {
  if (d.phase === 'open') return
  run('DELETE FROM reads WHERE g=? AND room<>?', g, 'group')
  run('DELETE FROM assignments WHERE g=?', g)
  run(
    'UPDATE groups SET phase=? WHERE id=?',
    d.phase === 'draft' ? 'open' : 'repair',
    g,
  )
  if (d.phase !== 'draft')
    announce(
      g,
      'Membership changed. Assignments are paused until an admin draws again.',
      'draw',
      'santa',
    )
}
export function action(op, user, b) {
  const u = user.id
  if (op === 'create') {
    const g = id(),
      d = details(b)
    run(
      'INSERT INTO groups VALUES(?,?,?,?,?,?)',
      g,
      u,
      u,
      JSON.stringify(d),
      'open',
      Date.now(),
    )
    add(g, u, 'admin')
    invite(g, u)
    record(g, u, user.name + ' created the group.')
    return { g }
  }
  if (op === 'join') {
    const i = valid(b.code),
      g = i.g,
      d = group(g)
    const old = one('SELECT status FROM members WHERE g=? AND u=?', g, u)
    if (old?.status === 'active') return { g }
    check(
      d.phase !== 'final',
      'The draw is final. Ask an admin to reopen the exchange first.',
      409,
    )
    check(
      !i.email || i.email === user.email,
      'Sign in with the address on this personal invitation.',
    )
    const pending =
      !i.email &&
      (d.approval || ['removed', 'pending', 'rejected'].includes(old?.status))
    if (!pending) invalidate(g, d)
    add(g, u, 'member', pending ? 'pending' : 'active', i)
    if (i.email) run('UPDATE invites SET active=0 WHERE code=?', i.code)
    const msg =
      user.name + (pending ? ' requested to join.' : ' joined the group.')
    announce(g, msg, 'members', 'group', u, pending)
    record(g, u, msg)
    broadcast(g)
    return { g, pending }
  }
  const g = str(b.g, 40, true),
    d = group(g)
  const member = one(
    "SELECT * FROM members WHERE g=? AND u=? AND status='active'",
    g,
    u,
  )
  check(member)
  const admin = member.role === 'admin'
  const target = str(b.target, 40)
  const m = roster(g).find((x) => x.id === target)
  if (op === 'leave' || op === 'remove') {
    check(
      m &&
        m.status === 'active' &&
        target !== d.owner &&
        (op === 'leave' ? target === u : admin && target !== u),
    )
    check(
      d.phase !== 'final' || b.confirm === true,
      'Confirm that the draw must be replaced.',
      409,
    )
    run(
      "UPDATE members SET status=?,role='member' WHERE g=? AND u=?",
      op === 'remove' ? 'removed' : 'left',
      g,
      target,
    )
    invalidate(g, d)
    run('UPDATE invites SET active=0 WHERE g=? AND creator=?', g, target)
    run('DELETE FROM notifications WHERE g=? AND u=?', g, target)
    notify(
      target,
      g,
      'group',
      'You left or were removed from ' + d.name + '.',
      'home',
    )
    const msg =
      m.name +
      (op === 'leave'
        ? ' left the group.'
        : ' was removed by ' + user.name + '.')
    record(g, u, msg, target)
    announce(g, msg)
    signal(target)
  } else if (
    [
      'edit',
      'invite',
      'revoke',
      'person',
      'approve',
      'reject',
      'promote',
      'demote',
      'transfer',
      'alias',
      'draw',
      'finish',
      'reopen',
    ].includes(op)
  ) {
    check(admin)
    if (op === 'edit') {
      const next = details(b)
      if (d.phase === 'final' && Date.now() >= d.exchange)
        check(d.exchange === next.exchange, 'The exchange has already started.')
      if (d.phase === 'final' && Date.now() >= d.reveal)
        check(
          d.reveal === next.reveal &&
            d.mode === next.mode &&
            d.animate === next.animate,
          'Reveal settings are locked.',
        )
      run('UPDATE groups SET details=? WHERE id=?', JSON.stringify(next), g)
      announce(g, 'Group details updated.')
      record(g, u, user.name + ' updated the group.')
    } else if (['invite', 'revoke', 'person'].includes(op)) {
      if (op === 'person') {
        str(b.name, 80, true)
        email(b.email)
        if (b.code)
          run(
            "UPDATE invites SET active=0 WHERE code=? AND g=? AND email<>''",
            str(b.code),
            g,
          )
        invite(g, u, b)
      } else if (op === 'invite') {
        run("UPDATE invites SET active=0 WHERE g=? AND email=''", g)
        invite(g, u)
      } else
        run('UPDATE invites SET active=0 WHERE code=? AND g=?', str(b.code), g)
    } else if (['approve', 'reject'].includes(op)) {
      check(m?.status === 'pending')
      if (op === 'approve') {
        check(
          d.phase !== 'final',
          'Reopen the exchange before adding people.',
          409,
        )
        invalidate(g, d)
        add(g, target)
        announce(g, m.name + ' joined the group.')
        notify(
          target,
          g,
          'group',
          'Welcome to ' + d.name + '! Your request was approved.',
          'home',
        )
      } else {
        run("UPDATE members SET status='rejected' WHERE g=? AND u=?", g, target)
        notify(
          target,
          g,
          'group',
          'Your request to join ' + d.name + ' was declined.',
          'home',
        )
      }
      record(
        g,
        u,
        user.name +
          ' ' +
          (op === 'approve' ? 'approved ' : 'declined ') +
          m.name +
          '.',
        target,
      )
      signal(target)
    } else if (['promote', 'demote', 'transfer', 'alias'].includes(op)) {
      check(m?.status === 'active' && target !== d.owner)
      if (op === 'transfer') {
        check(u === d.owner && m.role === 'admin')
        run('UPDATE groups SET owner=? WHERE id=?', target, g)
        announce(g, m.name + ' now owns the group.')
      } else if (op === 'alias') {
        run(
          'UPDATE members SET alias=?,picture=? WHERE g=? AND u=?',
          str(b.name, 80, true),
          photo(b.picture),
          g,
          target,
        )
      } else {
        run(
          'UPDATE members SET role=? WHERE g=? AND u=?',
          op === 'promote' ? 'admin' : 'member',
          g,
          target,
        )
        if (op === 'demote')
          run(
            "UPDATE invites SET active=0 WHERE creator=? AND g=? AND email<>''",
            target,
            g,
          )
        notify(
          target,
          g,
          'group',
          op === 'promote'
            ? 'You’re now an admin of ' + d.name + '!'
            : 'Your role changed to member.',
        )
      }
      record(g, u, user.name + ' updated ' + m.name + ' (' + op + ').', target)
    } else if (op === 'reopen') {
      check(
        d.phase === 'final' &&
          b.confirm === true &&
          Date.now() < d.exchange &&
          Date.now() < d.reveal,
        'The exchange has started or confirmation is missing.',
        409,
      )
      invalidate(g, d)
      record(g, u, user.name + ' reopened the draw.')
    } else if (op === 'draw') {
      check(
        d.phase !== 'final' && (!d.allot || Date.now() >= d.allot),
        'The draw is locked or the scheduled date hasn’t arrived.',
        409,
      )
      const users = people(g).map((x) => x.u),
        to = draw(users)
      run('DELETE FROM assignments WHERE g=?', g)
      users.forEach((buyer, i) =>
        run(
          'INSERT INTO assignments VALUES(?,?,?,?,?)',
          id(),
          g,
          buyer,
          to[i],
          Date.now(),
        ),
      )
      run("UPDATE groups SET phase='draft' WHERE id=?", g)
      record(g, u, user.name + ' drafted a draw.')
    } else {
      check(
        d.phase === 'draft' &&
          one('SELECT count(*) n FROM assignments WHERE g=?', g).n ===
            people(g).length,
      )
      run("UPDATE groups SET phase='final' WHERE id=?", g)
      announce(g, 'Your Secret Santa assignment is ready!', 'buyer', 'santa')
      record(g, u, user.name + ' finalised the draw.')
    }
  } else
    return personal({
      op,
      b,
      g,
      d,
      u,
      user,
      assignment,
      santa,
      items,
      wishlist,
    })
  broadcast(g)
  return {}
}
