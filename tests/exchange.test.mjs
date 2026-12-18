import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { randomInt } from 'node:crypto'
process.env.DATABASE = ':memory:'
const { draw } = await import('../backend/store.mjs')
test('draws are complete derangements for 2 to 100 participants', () => {
  for (let n = 2; n <= 100; n++) {
    const ids = Array.from({ length: n }, (_, i) => i)
    const result = draw(ids)
    assert.equal(new Set(result).size, n)
    assert.ok(result.every((v, i) => v !== i && ids.includes(v)))
  }
})
test('a full exchange with four separate sessions', async (t) => {
  const port = randomInt(20000, 45000)
  const server = spawn(process.execPath, ['server.mjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATABASE: ':memory:',
      SMTP_URL: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => server.kill())
  await once(server.stdout, 'data')
  let g
  const account = async (name) => {
    let cookie = ''
    async function request(op, body = {}, expected = 200) {
      const response = await fetch('http://127.0.0.1:' + port + '/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({ op, g, ...body }),
      })
      if (response.headers.has('set-cookie'))
        cookie = response.headers.get('set-cookie').split(';')[0]
      const result = await response.json()
      assert.equal(response.status, expected, op + ': ' + result.error)
      return result
    }
    const email = name + '@example.org',
      password = 'festive password'
    const { recovery } = await request('signup', { name, email, password })
    const { user } = await request('state')
    return Object.assign(request, {
      uid: user.id,
      recovery,
      email,
      password,
      group: async () => (await request('state')).group,
    })
  }
  const a = await account('Ana'),
    b = await account('Ben'),
    c = await account('Cy'),
    x = await account('Dee')
  const settings = {
    name: 'Pals',
    zone: 'Asia/Kolkata',
    exchange: '2099-12-25T12:00',
    min: 5,
    max: 25,
    currency: 'USD',
    approval: true,
  }
  g = (await a('create', settings)).g
  const code = (await a.group()).invites[0].code
  assert.equal((await b('preview', { code })).name, 'Pals')
  await a('draw', {}, 400)
  await x('send', { room: 'group', body: 'hello' }, 403)
  await b('join', { code })
  await b('messages', { room: 'group' }, 403)
  await a('approve', { target: b.uid })
  await b('promote', { target: b.uid }, 403)
  await b('invite', {}, 403)
  await a('promote', { target: b.uid })
  await b('demote', { target: a.uid }, 403)
  await b('person', { name: 'Cy', email: c.email })
  const personal = (await a.group()).invites.find((i) => i.email).code
  await x('join', { code: personal }, 403)
  await c('join', { code: personal })
  await c('join', { code: personal }, 404)
  await c('draw', {}, 403)
  await a('revoke', { code })
  const uploaded =
    'data:image/webp;base64,' +
    (await readFile('public/art/3.webp')).toString('base64')
  await c('profile', {
    picture: uploaded,
    name: 'Cy',
    email: c.email,
    prefs: { chat: true, group: true, santa: true },
  })
  assert.match(
    (await a.group()).members.find((m) => m.id === c.uid).photo,
    /^data:image\/webp/,
  )
  await a('send', { room: 'group', body: '🎄 Party time', image: uploaded })
  const groupMessage = (await b('messages', { room: 'group' })).rows[0]
  assert.equal(groupMessage.body, '🎄 Party time')
  assert.ok(groupMessage.image)
  assert.equal(groupMessage.sender, a.uid)
  assert.equal((await b.group()).unread.group, 1)
  await b('read', { room: 'group', time: groupMessage.time })
  assert.equal((await b.group()).unread.group, 0)
  await b('send', { room: 'group', body: 'Great!', reply: groupMessage.id })
  assert.equal(
    (await c('messages', { room: 'group' })).rows[1].quote,
    groupMessage.body,
  )
  await x('join', { code }, 404)
  await a('draw')
  assert.equal((await a.group()).recipient, undefined)
  await b('draw')
  await a('finish')
  await a('draw', {}, 409)
  const players = [a, b, c]
  const states = await Promise.all(players.map((p) => p.group()))
  assert.equal(new Set(states.map((s) => s.recipient.id)).size, 3)
  states.forEach((s, i) => {
    assert.notEqual(s.recipient.id, players[i].uid)
    assert.equal(s.revealed, undefined)
    assert.equal(s.pairs, undefined)
  })
  const buyer = c,
    recipient = players.find((p) => p.uid === states[2].recipient.id)
  const third = players.find((p) => p !== buyer && p !== recipient)
  await recipient('wish', { name: 'Mug', icon: 1 })
  assert.equal((await buyer.group()).shopping, null)
  await recipient('confirm')
  const item = (await buyer.group()).shopping[0]
  await buyer('progress', { id: item.id, stage: 3 })
  await buyer('notes', { body: 'hidden' })
  assert.equal((await buyer.group()).shopping[0].stage, 3)
  for (const p of [recipient, third]) {
    assert.ok(!JSON.stringify(await p.group()).includes('hidden'))
    await p('progress', { id: item.id, stage: 2 }, 403)
  }
  assert.equal((await recipient.group()).items[0].stage, undefined)
  await third('deleteWish', { id: item.id }, 403)
  await buyer('send', { room: 'giving', body: 'secret hello' })
  const { rows } = await recipient('messages', { room: 'mystery' })
  assert.equal(rows[0].body, 'secret hello')
  assert.equal(rows[0].sender, undefined)
  assert.ok(!JSON.stringify(rows).includes(buyer.uid))
  await third(
    'send',
    { room: 'group', reply: rows[0].id, body: 'bad reply' },
    403,
  )
  for (const room of ['group', 'giving', 'mystery'])
    assert.ok(
      !(await third('messages', { room })).rows.some((m) =>
        m.body.includes('secret'),
      ),
    )
  await recipient('send', {
    room: 'mystery',
    reply: rows[0].id,
    body: 'secret reply',
  })
  assert.equal(
    (await buyer('messages', { room: 'giving' })).rows[1].quote,
    'secret hello',
  )
  await a('edit', { ...settings, deadline: '2000-01-01T01:00' })
  await c('wish', { name: 'A' }, 403)
  await a('edit', { ...settings, reveal: '2000-01-01T01:00', mode: 'group' })
  assert.equal((await a.group()).pairs.length, 3)
  assert.equal((await recipient.group()).revealed.id, buyer.uid)
  await a('transfer', { target: b.uid })
  await a('remove', { target: b.uid, confirm: true }, 403)
  await b('remove', { target: c.uid }, 409)
  await b('remove', { target: c.uid, confirm: true })
  assert.equal((await b.group()).phase, 'repair')
  await c('messages', { room: 'giving' }, 403)
  await c('messages', { room: 'group' }, 403)
  await b('invite')
  const secondCode = (await b.group()).shared.code
  assert.ok((await c('join', { code: secondCode })).pending)
  await c('messages', { room: 'group' }, 403)
  await b('reject', { target: c.uid })
  await a('draw')
  await b('finish')
  const newGroup = await a('create', settings)
  assert.equal((await a('state', { g: newGroup.g })).group.items.length, 0)
  await a('wish', { g: newGroup.g, name: 'A book' })
  assert.equal(
    (await a('state', { g: newGroup.g })).group.items[0].name,
    'A book',
  )
  assert.ok(!(await a.group()).items.some((i) => i.name === 'A book'))
  await b('messages', { room: 'group', g: newGroup.g }, 403)
  await c('logout')
  await c('reset', {
    email: c.email,
    code: c.recovery,
    password: 'a new password',
  })
  await c(
    'reset',
    { email: c.email, code: c.recovery, password: 'reuse not allowed' },
    400,
  )
  await c('logout')
  await c('login', { email: c.email, password: c.password }, 401)
  await c('login', { email: c.email, password: 'a new password' })
})
