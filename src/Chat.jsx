import React, { useEffect, useState, useRef } from 'react'
import { Smile, Paperclip, Send, Reply, X, LockKeyhole } from 'lucide-react'
import { Avatar, api, compress, art, useApp, Modal, date } from './ui'
const rooms = {
  group: 'Group chat',
  mystery: 'My Santa',
  giving: 'My recipient',
}
export function Chat() {
  const { d, room, setRoom, go } = useApp()
  return (
    <div className="chatPage">
      <div className="segments">
        {Object.entries(rooms).map(([key, label]) => (
          <button
            key={key}
            className={key === room ? 'selected' : ''}
            onClick={() => setRoom(key)}
          >
            {label}
            {d.unread[key] > 0 && <em>{d.unread[key]}</em>}
          </button>
        ))}
      </div>
      {room !== 'group' && !d.recipient ? (
        <div className="card stack center">
          <LockKeyhole />
          <h2>Mystery Santa</h2>
          <p>Your private conversations unlock after the draw.</p>
          <button className="btn" onClick={() => go('draw')}>
            View draw
          </button>
        </div>
      ) : (
        <Conversation key={room} />
      )}
    </div>
  )
}
function Conversation() {
  const { room, d, go, toast } = useApp()
  const [rows, set] = useState([]),
    [body, write] = useState(''),
    [image, attach] = useState(''),
    [reply, quote] = useState(null),
    [emoji, toggle] = useState(false),
    [zoom, show] = useState(''),
    [typing, type] = useState(''),
    [online, status] = useState([]),
    [more, older] = useState(false),
    [sending, wait] = useState(false)
  const thread = useRef(),
    last = useRef(0),
    read = useRef(0),
    input = useRef(),
    seq = useRef(0)
  const group = room === 'group',
    params = { g: d.id, room }
  useEffect(() => {
    let timer,
      alive = true
    async function load() {
      const n = ++seq.current
      try {
        const res = await api('messages', params)
        if (!alive || seq.current !== n) return
        status(res.online)
        const el = thread.current,
          follow = el.scrollHeight - el.scrollTop - el.clientHeight < 100
        if (!read.current) older(res.rows.length === 40)
        set((old) => [
          ...old.filter((x) => x.time < (res.rows[0]?.time || 0)),
          ...res.rows,
        ])
        const newest = res.rows.at(-1)
        if (newest && read.current !== newest.time) {
          if (follow || !read.current || newest.mine)
            requestAnimationFrame(() => (el.scrollTop = el.scrollHeight))
          if (!document.hidden) {
            read.current = newest.time
            await api('read', { ...params, time: newest.time })
          }
          type('')
        }
      } catch (e) {
        if (alive) toast(e.message)
      }
    }
    const event = (e) => {
      if (e.detail.g !== d.id || e.detail.room !== room) return
      if (e.type === 'whoville-chat') load()
      else {
        type(e.detail.name + ' is typing…')
        clearTimeout(timer)
        timer = setTimeout(() => type(''), 2300)
      }
    }
    load()
    const poll = setInterval(load, 15000)
    window.addEventListener('whoville-chat', event)
    window.addEventListener('whoville-typing', event)
    document.addEventListener('visibilitychange', load)
    return () => {
      alive = false
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('whoville-chat', event)
      window.removeEventListener('whoville-typing', event)
      document.removeEventListener('visibilitychange', load)
    }
  }, [d.id, room])
  async function history() {
    try {
      const el = thread.current,
        prev = el.scrollHeight
      const res = await api('messages', { ...params, before: rows[0].time })
      set((old) => [...res.rows, ...old])
      older(res.rows.length === 40)
      requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - prev))
    } catch (e) {
      toast(e.message)
    }
  }
  async function send(e) {
    e.preventDefault()
    if (sending || (!body.trim() && !image)) return
    wait(true)
    try {
      await api('send', { ...params, body, image, reply: reply?.id })
      write('')
      attach('')
      quote(null)
      toggle(false)
      input.current.focus()
    } catch (e) {
      toast(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <section className={'conversation ' + (group ? '' : 'secret')}>
      <button
        className="room row"
        onClick={() =>
          go(group ? 'info' : room === 'giving' ? 'buyer' : 'draw')
        }
      >
        {group ? <Avatar p={d} group /> : <img src={art(12)} alt="" />}
        <span>
          {group
            ? d.name
            : room === 'giving'
              ? 'Your gift recipient'
              : 'Your Mystery Santa'}
          <small>
            {typing ||
              (group
                ? d.count + ' members · ' + online.length + ' online'
                : 'Private · Names and photos hidden')}
          </small>
        </span>
      </button>
      <div className="thread" ref={thread}>
        {more && (
          <button onClick={history} className="load">
            Earlier messages
          </button>
        )}
        {!rows.length && (
          <div className="noChat">
            <img src={art(13)} alt="" />
            <b>{group ? 'Start the festive banter!' : 'Mystery Santa chat'}</b>
            <p>
              {group
                ? 'Send the first message.'
                : 'Keep it secret. Avoid names and personal details in messages and photos.'}
            </p>
          </div>
        )}
        {rows.map((m, i) => {
          const member = group && d.members.find((x) => x.id === m.sender)
          return (
            <React.Fragment key={m.id}>
              {(!i ||
                date(rows[i - 1].time, null, true) !==
                  date(m.time, null, true)) && (
                <small className="separator">{date(m.time, null, true)}</small>
              )}
              <div className={'line ' + (m.mine ? 'mine' : '')}>
                {group && !m.mine && <Avatar p={member} size={30} />}
                <div className="bubble">
                  {!m.mine && (
                    <strong>
                      {group
                        ? member?.name || 'Former member'
                        : room === 'giving'
                          ? 'Your recipient'
                          : 'Your Mystery Santa'}
                    </strong>
                  )}
                  {m.reply && <blockquote>{m.quote || 'Photo'}</blockquote>}
                  {m.image && (
                    <button onClick={() => show(m.image)}>
                      <img
                        src={m.image}
                        alt="Shared photo"
                        onLoad={() => {
                          if (i === rows.length - 1 && thread.current)
                            thread.current.scrollTop =
                              thread.current.scrollHeight
                        }}
                      />
                    </button>
                  )}
                  <div>{m.body}</div>
                  <small>
                    {new Date(m.time).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    {m.mine && !group && (m.read ? '✓✓ Read' : '✓ Sent')}
                  </small>
                </div>
                <button
                  aria-label="Reply"
                  onClick={() => {
                    quote(m)
                    input.current.focus()
                  }}
                >
                  <Reply size={17} />
                </button>
              </div>
            </React.Fragment>
          )
        })}
      </div>
      {emoji && (
        <div className="extras">
          {['🎄', '🎅', '🎁', '❤️', '😂', '✨', '☃️', '😍', '👍', '🤫'].map(
            (c) => (
              <button
                key={c}
                onClick={() => {
                  write(body + c)
                  toggle(false)
                  input.current.focus()
                }}
              >
                {c}
              </button>
            ),
          )}
        </div>
      )}
      {(reply || image) && (
        <div className="extras row">
          {image && <img src={image} alt="Attachment" />}
          <span>{reply && 'Replying to ' + (reply.body || 'Photo')}</span>
          <button
            aria-label="Cancel"
            onClick={() => {
              quote(null)
              attach('')
            }}
          >
            <X />
          </button>
        </div>
      )}
      <form className="composer row" onSubmit={send}>
        <button type="button" aria-label="Emoji" onClick={() => toggle(!emoji)}>
          <Smile />
        </button>
        <input
          aria-label="Message"
          ref={input}
          value={body}
          maxLength={3000}
          placeholder="Message…"
          onChange={(e) => {
            write(e.target.value)
            if (Date.now() - last.current > 1100) {
              last.current = Date.now()
              api('typing', params).catch(() => {})
            }
          }}
        />
        <label aria-label="Attach image">
          <Paperclip />
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              try {
                attach(await compress(e.target.files[0], 1040))
              } catch {
                toast('Could not read that photo.')
              }
              e.target.value = ''
            }}
          />
        </label>
        <button
          className="round"
          aria-label="Send"
          disabled={sending || (!body.trim() && !image)}
        >
          <Send size={19} />
        </button>
      </form>
      {zoom && (
        <Modal close={() => show('')}>
          <img className="zoom" src={zoom} alt="Shared image" />
        </Modal>
      )}
    </section>
  )
}
