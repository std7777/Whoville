import React, { useState, useRef, useEffect, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  Heart,
  MessageCircle,
  Settings as Cog,
  Bell,
  ChevronDown,
  CheckCheck,
} from 'lucide-react'
import '@fontsource-variable/nunito/index.css'
import '@fontsource-variable/fredoka/index.css'
import './styles.css'
import {
  AppContext,
  api,
  Avatar,
  Brand,
  Modal,
  Page,
  Sky,
  art,
  useApp,
  date,
} from './ui'
import { Auth, Settings, Join } from './Account'
import {
  Home,
  GroupForm,
  Members,
  Info,
  Draw,
  Groups,
  Buyer,
  Reveal,
} from './Groups'
import { Wishlist } from './Wishlist'
import { Chat } from './Chat'
const query = new URLSearchParams(location.search)
if (query.get('join')) sessionStorage.invite = query.get('join')
const tabs = [
  ['home', 'Home', House],
  ['wishlist', 'Wishlist', Heart],
  ['chat', 'Chat', MessageCircle],
  ['settings', 'Settings', Cog],
]
const pages = {
  home: Home,
  signup: Auth,
  login: Auth,
  reset: Auth,
  settings: Settings,
  create: GroupForm,
  edit: GroupForm,
  members: Members,
  info: Info,
  draw: Draw,
  groups: Groups,
  buyer: Buyer,
  reveal: Reveal,
  join: Join,
  wishlist: Wishlist,
  chat: Chat,
  notifications: Notices,
}
function Notices() {
  const { notices, act, select, go, groups } = useApp()
  return (
    <Page title="Notifications">
      <div className="card stack">
        {notices.length ? (
          <button className="link row" onClick={() => act('seen')}>
            <CheckCheck />
            Mark all as read
          </button>
        ) : (
          <p>No notifications yet.</p>
        )}
        {notices.map((n) => {
          const d = groups.find((x) => x.id === n.g)
          return (
            <button
              className={'row entry ' + (n.seen ? 'seen' : '')}
              key={n.id}
              onClick={async () => {
                await act('seen', { id: n.id })
                if (d) select(n.g, n.target)
                else go('home')
              }}
            >
              <Avatar p={d} group />
              <span>
                {n.body}
                <small>
                  {d?.name} · {date(n.time)}
                </small>
              </span>
              {!n.seen && <i className="dot" />}
            </button>
          )
        })}
      </div>
    </Page>
  )
}
function App() {
  const [data, setData] = useState(null),
    [page, setPage] = useState(
      sessionStorage.invite
        ? 'join'
        : query.has('notifications')
          ? 'notifications'
          : query.has('error')
            ? 'login'
            : 'home',
    )
  const [modal, setModal] = useState(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(0),
    [intro, setIntro] = useState(true)
  const [room, setRoom] = useState('group'),
    [error, setError] = useState(false)
  const seq = useRef(0),
    selected = useRef(localStorage.group || ''),
    timer = useRef(),
    intent = useRef('home')
  const toast = useCallback((text) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), 3600)
  }, [])
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try {
      const state = await api('state', { g: selected.current })
      if (n !== seq.current) return
      if (state.group) {
        selected.current = state.group.id
        localStorage.group = state.group.id
      }
      setData({ ...state, offset: (state.now || Date.now()) - Date.now() })
      setError(false)
    } catch {
      setError(true)
    }
  }, [])
  const user = data?.user,
    d = data?.group,
    prefs = user?.prefs || {}
  const current = useRef({})
  current.current = { page, room, g: d?.id }
  useEffect(() => {
    refresh()
    setTimeout(() => setIntro(false), 1050)
    if (query.has('error'))
      toast('Use email login for this registered address.')
    history.replaceState({}, '', '/')
  }, [])
  useEffect(() => {
    if (!user) return
    const source = new EventSource('/events')
    let t
    source.addEventListener('revoked', () => {
      source.close()
      refresh()
    })
    source.addEventListener('refresh', () => {
      clearTimeout(t)
      t = setTimeout(refresh, 80)
    })
    for (const key of ['typing', 'chat'])
      source.addEventListener(key, (e) =>
        window.dispatchEvent(
          new CustomEvent('whoville-' + key, { detail: JSON.parse(e.data) }),
        ),
      )
    source.addEventListener('notice', (e) => {
      const notice = JSON.parse(e.data),
        view = current.current
      if (
        view.page === 'chat' &&
        view.g === notice.g &&
        view.room === notice.target
      )
        return
      toast(notice.body)
      if (prefs.sound)
        try {
          const ctx = new AudioContext(),
            osc = ctx.createOscillator(),
            gain = ctx.createGain()
          osc.frequency.value = 880
          gain.gain.setValueAtTime(0.06, ctx.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5)
          osc.connect(gain).connect(ctx.destination)
          osc.start()
          osc.stop(ctx.currentTime + 0.5)
          osc.onended = () => ctx.close()
        } catch {}
    })
    source.onerror = () => setError(true)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      source.close()
      clearTimeout(t)
      window.removeEventListener('focus', onFocus)
    }
  }, [user?.id, prefs.sound])
  useEffect(() => {
    if (!d) return
    const next = [d.deadline, d.allot, d.reveal, d.exchange]
      .filter((x) => x > data.now)
      .sort((a, b) => a - b)[0]
    if (next) {
      const t = setTimeout(refresh, Math.min(next - data.now + 100, 86400000))
      return () => clearTimeout(t)
    }
  }, [data])
  function go(next, chatRoom) {
    setMessage('')
    setModal(null)
    if (['group', 'giving', 'mystery'].includes(next)) {
      chatRoom = next
      next = 'chat'
    }
    if (
      !user &&
      ['create', 'groups', 'notifications', 'settings', 'chat'].includes(next)
    ) {
      intent.current = next
      next = next === 'create' ? 'signup' : 'login'
    }
    if (next === 'chat') setRoom(chatRoom || 'group')
    if (
      next !== 'join' &&
      next !== 'login' &&
      next !== 'signup' &&
      next !== 'reset'
    )
      delete sessionStorage.invite
    setPage(next)
    window.scrollTo(0, 0)
  }
  async function select(g, target = 'home') {
    selected.current = g
    await refresh()
    go(target)
  }
  async function act(op, body = {}, target) {
    setBusy((x) => x + 1)
    try {
      const result = await api(op, { g: d?.id, ...body })
      if (result.g && !result.pending) selected.current = result.g
      if (['login', 'signup', 'reset'].includes(op)) {
        await refresh()
        setPage(sessionStorage.invite ? 'join' : intent.current)
        intent.current = 'home'
        if (result.recovery) setModal({ recovery: result.recovery })
      } else {
        await refresh()
        if (op === 'logout') {
          delete sessionStorage.draft
          delete localStorage.group
          selected.current = ''
        }
        if (target) go(target)
      }
      return result
    } catch (err) {
      toast(err.message)
      return null
    } finally {
      setBusy((x) => x - 1)
    }
  }
  const confirm = (title, body, fn, label = 'Confirm') =>
    setModal({ title, body, fn, label })
  const screen =
    !user &&
    !['home', 'signup', 'login', 'join', 'reset', 'wishlist'].includes(page)
      ? 'login'
      : !d &&
          [
            'edit',
            'members',
            'draw',
            'buyer',
            'info',
            'chat',
            'reveal',
          ].includes(page)
        ? 'groups'
        : page
  const PageComponent = pages[screen] || Home
  const count = data?.notices?.filter((n) => !n.seen).length || 0
  const unread = Object.values(d?.unread || {}).reduce((a, b) => a + b, 0)
  return (
    <AppContext.Provider
      value={{
        ...data,
        page: screen,
        d,
        room,
        setRoom,
        go,
        act,
        select,
        refresh,
        toast,
        confirm,
        busy,
      }}
    >
      <div
        className={
          'app ' +
          screen +
          ' ' +
          (prefs.motion === false ? 'still ' : '') +
          (prefs.snow === false ? 'clear ' : '') +
          (prefs.warm ? 'warm' : '')
        }
      >
        <Sky />
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
          <filter id="removeBlack" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2 2 2 0 -.4"
            />
          </filter>
        </svg>
        {data && (
          <>
            <header>
              <button
                aria-label="Profile"
                onClick={() => go(user ? 'settings' : 'login')}
              >
                <Avatar p={user} size={46} />
              </button>
              <button className="brandButton" onClick={() => go('home')}>
                <Brand />
              </button>
              <button
                aria-label="Notifications"
                onClick={() => go('notifications')}
                className="round"
              >
                <Bell />
                {count > 0 && <em>{count}</em>}
              </button>
            </header>
            {d && (
              <div className="switch">
                <button onClick={() => go('info')}>
                  <Avatar p={d} group size={29} />
                  <span>
                    {d.name} <span>· {d.event}</span>
                  </span>
                </button>
                <button aria-label="Switch group" onClick={() => go('groups')}>
                  <ChevronDown size={18} />
                </button>
              </div>
            )}
            <main
              key={
                screen +
                (user?.id || '') +
                (d?.id || '') +
                (screen === 'buyer' ? d?.recipient?.id || '' : '')
              }
            >
              <PageComponent />
            </main>
            <nav>
              <div>
                {tabs.map(([key, label, Icon]) => (
                  <button
                    onClick={() => go(key)}
                    className={
                      key === screen ||
                      (key === 'home' &&
                        !['wishlist', 'chat', 'settings'].includes(screen))
                        ? 'active'
                        : ''
                    }
                    key={key}
                  >
                    <span>
                      <Icon size={24} />
                      {key === 'chat' && unread > 0 && <em>{unread}</em>}
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </nav>
          </>
        )}
        {(intro || (!data && !error)) && (
          <div className="splash">
            <Sky />
            <Brand />
          </div>
        )}
        {error && (
          <button className="toast" onClick={refresh}>
            Connection lost · Tap to retry
          </button>
        )}
        {busy > 0 && <div className="working" />}
        {modal && (
          <Modal close={() => setModal(null)}>
            {modal.recovery ? (
              <>
                <img className="centerIcon" src={art(14)} />
                <h2>Save your recovery key</h2>
                <p>
                  Use this private key to reset your password. It’s only shown
                  once.
                </p>
                <code>{modal.recovery}</code>
                <button
                  className="link"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(modal.recovery)
                      .then(() => toast('Copied!'))
                      .catch(() => toast('Select the key to copy it.'))
                  }
                >
                  Copy key
                </button>
                <button className="btn" onClick={() => setModal(null)}>
                  I’ve saved it
                </button>
              </>
            ) : (
              <>
                <h2>{modal.title}</h2>
                <p>{modal.body}</p>
                <button
                  className="btn danger"
                  onClick={() => {
                    setModal(null)
                    modal.fn()
                  }}
                >
                  {modal.label}
                </button>
                <button onClick={() => setModal(null)}>Cancel</button>
              </>
            )}
          </Modal>
        )}
        {message && (
          <div role="status" className="toast feedback">
            {message}
          </div>
        )}
      </div>
    </AppContext.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
