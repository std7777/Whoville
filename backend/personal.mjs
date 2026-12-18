import {
  one,
  all,
  run,
  id,
  check,
  str,
  photo,
  signal,
  people,
  notify,
  streams,
} from './store.mjs'
export function personal({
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
}) {
  const final = d.phase === 'final'
  const a = final && assignment(g, u)
  if (['wish', 'deleteWish', 'confirm'].includes(op)) {
    check(
      !d.deadline || Date.now() < d.deadline,
      'The wishlist deadline has passed.',
    )
    const now = Date.now(),
      list = items(g, u)
    run(
      'INSERT INTO wishes VALUES(?,?,?,?,?) ON CONFLICT(g,u) DO UPDATE SET updated=excluded.updated',
      g,
      u,
      0,
      now,
      now,
    )
    if (op === 'confirm') {
      check(list.length, 'Add at least one gift.', 400)
      run('UPDATE wishes SET confirmed=1 WHERE g=? AND u=?', g, u)
    } else if (op === 'wish') {
      const link = str(b.link, 1000)
      check(
        !link || (/^https?:\/\//i.test(link) && URL.canParse(link)),
        'Enter a valid product link.',
        400,
      )
      const price = b.price == null || b.price === '' ? null : Number(b.price)
      check(
        price === null || (price >= 0 && price < 1e10),
        'Enter a valid price.',
        400,
      )
      const details = JSON.stringify({
        name: str(b.name, 70, true),
        category: str(b.category),
        image: photo(b.image),
        icon:
          Number.isInteger(b.icon) && b.icon >= 0 && b.icon <= 12 ? b.icon : 12,
        description: str(b.description, 500),
        link,
        price,
      })
      if (b.id)
        check(
          run(
            'UPDATE items SET details=? WHERE id=? AND u=? AND g=?',
            details,
            str(b.id),
            u,
            g,
          ).changes,
        )
      else run('INSERT INTO items VALUES(?,?,?,?,?)', id(), g, u, details, now)
    } else {
      check(
        run('DELETE FROM items WHERE id=? AND u=? AND g=?', str(b.id), u, g)
          .changes,
      )
      if (list.length === 1)
        run('UPDATE wishes SET confirmed=0 WHERE g=? AND u=?', g, u)
    }
    if (final) {
      const buyer = santa(g, u).buyer
      if (op === 'confirm')
        notify(
          buyer,
          g,
          'santa',
          'Your recipient confirmed their wishlist!',
          'buyer',
        )
      signal(buyer)
    }
    signal(u)
    return {}
  }
  if (op === 'progress' || op === 'notes') {
    check(a)
    if (op === 'progress') {
      check(
        wishlist(g, a.recipient).confirmed &&
          items(g, a.recipient).some((x) => x.id === b.id) &&
          [0, 1, 2, 3].includes(b.stage),
      )
      run(
        'INSERT OR REPLACE INTO progress VALUES(?,?,?,?)',
        a.id,
        b.id,
        b.stage,
        Date.now(),
      )
    } else {
      const body = str(b.body, 8000)
      if (body)
        run(
          'INSERT INTO notes VALUES(?,?,?,?) ON CONFLICT(a) DO UPDATE SET body=excluded.body,updated=excluded.updated',
          a.id,
          body,
          Date.now(),
          Date.now(),
        )
      else run('DELETE FROM notes WHERE a=?', a.id)
    }
    signal(u)
    return {}
  }
  check(
    ['messages', 'send', 'typing', 'read'].includes(op),
    'Action not found.',
    404,
  )
  const room = b.room
  check(room === 'group' || (final && ['giving', 'mystery'].includes(room)))
  const pair = room === 'giving' ? a : room === 'mystery' ? santa(g, u) : null
  const thread = pair?.id || null
  const other = pair && (room === 'giving' ? pair.recipient : pair.buyer)
  const recipients = pair ? [other, u] : people(g).map((x) => x.u)
  const theirRoom =
    room === 'group' ? 'group' : room === 'giving' ? 'mystery' : 'giving'
  if (op === 'messages') {
    const before = Number(b.before) || Number.MAX_SAFE_INTEGER
    const seen =
      pair &&
      one(
        'SELECT time FROM reads WHERE g=? AND room=? AND u=?',
        g,
        thread,
        other,
      )?.time
    const rows = all(
      `SELECT m.id,m.sender,m.time,m.body,m.image,m.reply,r.body quote FROM messages m LEFT JOIN messages r ON r.id=m.reply WHERE m.g=? AND m.a IS ? AND m.time<? ORDER BY m.time DESC LIMIT 40`,
      g,
      thread,
      before,
    ).reverse()
    const online = pair
      ? []
      : [
          ...new Set(
            [...streams.values()]
              .filter((x) => x.visible)
              .map((x) => x.u)
              .filter((uid) => recipients.includes(uid)),
          ),
        ]
    return {
      online,
      rows: rows.map(({ sender, ...row }) => ({
        ...row,
        mine: sender === u,
        read: !!pair && row.time <= seen,
        ...(!pair ? { sender } : {}),
      })),
    }
  }
  if (op === 'typing') {
    for (const uid of recipients)
      if (uid !== u)
        signal(uid, 'typing', {
          g,
          room: theirRoom,
          name: pair ? 'Someone' : user.name,
        })
    return {}
  }
  if (op === 'read') {
    const time = Number(b.time)
    check(
      one(
        'SELECT 1 FROM messages WHERE g=? AND a IS ? AND time=?',
        g,
        thread,
        time,
      ),
    )
    run(
      'INSERT INTO reads VALUES(?,?,?,?) ON CONFLICT(g,room,u) DO UPDATE SET time=max(time,excluded.time)',
      g,
      thread || 'group',
      u,
      time,
    )
    run(
      'UPDATE notifications SET seen=1 WHERE u=? AND g=? AND target=? AND time<=?',
      u,
      g,
      room,
      time + 1,
    )
    if (pair) signal(other, 'chat', { g, room: theirRoom })
    signal(u)
    return {}
  }
  const body = str(b.body, 3000),
    image = b.image || ''
  check(body || image, 'Write a message first.', 400)
  const reply = b.reply ? str(b.reply) : null
  if (reply)
    check(
      one(
        'SELECT 1 FROM messages WHERE g=? AND a IS ? AND id=?',
        g,
        thread,
        reply,
      ),
    )
  const time = Math.max(
    Date.now(),
    (one('SELECT max(time) t FROM messages WHERE g=? AND a IS ?', g, thread)
      .t || 0) + 1,
  )
  run(
    'INSERT INTO messages VALUES(?,?,?,?,?,?,?,?)',
    id(),
    g,
    thread,
    u,
    body,
    image,
    reply,
    time,
  )
  for (const uid of recipients) {
    if (uid !== u)
      notify(
        uid,
        g,
        'chat',
        (reply ? 'New reply' : 'New message') +
          (pair ? ' in Mystery Santa.' : ' in ' + d.name + '.'),
        theirRoom,
      )
    signal(uid, 'chat', { g, room: uid === u ? room : theirRoom })
    signal(uid)
  }
  return {}
}
