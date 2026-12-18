import React, { useState, useEffect } from 'react'
import { ArrowRight, LogOut, Users } from 'lucide-react'
import { useApp, Page, Field, Toggle, Picture, Avatar, api } from './ui'
export function Auth() {
  const { page, go, act, mail, google, busy, toast } = useApp()
  const signup = page === 'signup',
    reset = page === 'reset'
  const [email, setEmail] = useState('')
  return (
    <Page
      title={
        signup
          ? 'Join Whoville'
          : reset
            ? 'Reset your password'
            : 'Welcome back!'
      }
      className="narrow"
    >
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault()
          act(page, Object.fromEntries(new FormData(e.currentTarget)))
        }}
      >
        {google && !reset && (
          <>
            <a className="btn secondary" href="/auth/google">
              Continue with Google
            </a>
            <small>or use your email</small>
          </>
        )}
        {signup && (
          <Field
            label="First and last name"
            name="name"
            required
            autoComplete="name"
            maxLength={80}
          />
        )}
        <Field
          label="Email address"
          type="email"
          name="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {reset && (
          <>
            <Field
              label="Recovery key"
              name="code"
              required
              placeholder="Saved when you signed up"
            />
            {mail && (
              <button
                type="button"
                className="link"
                onClick={async () => {
                  if (await act('recover', { email }))
                    toast('If registered, check your email for a key.')
                }}
              >
                Email me a temporary key
              </button>
            )}
          </>
        )}
        <Field
          label={reset ? 'New password' : 'Password'}
          type="password"
          name="password"
          placeholder="At least 8 characters"
          minLength={8}
          maxLength={256}
          required
          autoComplete={signup || reset ? 'new-password' : 'current-password'}
        />
        {page === 'login' && (
          <button type="button" className="link" onClick={() => go('reset')}>
            Forgot password?
          </button>
        )}
        <button className="btn" disabled={!!busy}>
          {signup
            ? 'Sign up with email'
            : reset
              ? 'Reset password'
              : 'Log in with email'}{' '}
          <ArrowRight size={18} />
        </button>
        <button
          type="button"
          className="link"
          onClick={() => go(signup || reset ? 'login' : 'signup')}
        >
          {signup
            ? 'Already registered? Log in'
            : reset
              ? 'Back to login'
              : 'New to Whoville? Sign up'}
        </button>
      </form>
    </Page>
  )
}
export function Join() {
  const { go, user, act, toast, busy } = useApp()
  const [code, setCode] = useState(sessionStorage.invite || ''),
    [preview, set] = useState(null)
  async function check() {
    try {
      const token = code.includes('?join=')
        ? new URL(code).searchParams.get('join')
        : code.trim()
      set(await api('preview', { code: token }))
      setCode(token)
      sessionStorage.invite = token
    } catch (e) {
      toast(e.message)
    }
  }
  useEffect(() => {
    if (code) check()
  }, [])
  return (
    <Page title="Join a group" className="narrow">
      <div className="card stack">
        {preview ? (
          <>
            <Avatar p={preview} size={68} group />
            <h2>{preview.name}</h2>
            <p>{preview.description}</p>
            <small>Hosted by {preview.admins.join(', ')}</small>
            {user ? (
              <button
                className="btn"
                disabled={!!busy}
                onClick={async () => {
                  const r = await act('join', { code }, 'home')
                  if (r?.pending)
                    toast('Request sent! An admin will review it.')
                }}
              >
                {preview.approval ? 'Request to join' : 'Join group'}
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => go('signup')}>
                  Sign up to join
                </button>
                <button className="link" onClick={() => go('login')}>
                  Log in to join
                </button>
              </>
            )}
            <button
              onClick={() => {
                set(null)
                delete sessionStorage.invite
              }}
            >
              Use another code
            </button>
          </>
        ) : (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              check()
            }}
          >
            <Field
              label="Invitation code or link"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste your invitation here"
            />
            <button className="btn">View invitation</button>
          </form>
        )}
      </div>
    </Page>
  )
}
async function push(on, key) {
  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (on && !subscription)
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    })
  if (!subscription) return
  await api('push', { subscription, off: !on })
  if (!on) await subscription.unsubscribe()
}
export function Settings() {
  const { user, d, act, go, pushKey, toast, busy } = useApp()
  const [picture, set] = useState(user.photo),
    [address, change] = useState(user.email),
    [subscribed, sub] = useState(false)
  const supported = 'serviceWorker' in navigator && 'PushManager' in window
  useEffect(() => {
    if (supported)
      navigator.serviceWorker
        .getRegistration()
        .then((r) => r?.pushManager.getSubscription())
        .then((s) => sub(!!s))
  }, [])
  const options = {
    group: 'Group activity',
    santa: 'Draws, reminders & reveals',
    chat: 'Messages & replies',
    sound: 'Notification sound',
    motion: 'Animations',
    snow: 'Snowfall',
    warm: 'Warm theme',
    presence: 'Show online in group chat',
  }
  return (
    <Page title="Settings">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const prefs = Object.fromEntries(
            Object.keys(options).map((k) => [k, f.has(k)]),
          )
          if (
            await act('profile', {
              picture,
              name: f.get('name'),
              email: address,
              password: f.get('password'),
              prefs,
            })
          )
            toast('Settings saved!')
        }}
      >
        <div className="card stack">
          <h3>My profile</h3>
          <Picture src={picture} set={set} />
          <Field
            name="name"
            label="Name"
            defaultValue={user.name}
            maxLength={80}
            required
          />
          <Field
            label="Email"
            type="email"
            value={address}
            onChange={(e) => change(e.target.value)}
            required
            disabled={user.google}
          />
          {address !== user.email && (
            <Field
              label="Current password"
              type="password"
              name="password"
              required
            />
          )}
        </div>
        <div className="card stack">
          <h3>Notifications & preferences</h3>
          {Object.entries(options).map(([key, label]) => (
            <Toggle
              label={label}
              key={key}
              name={key}
              defaultChecked={
                user.prefs[key] ?? !['warm', 'sound'].includes(key)
              }
            />
          ))}
          {supported && (
            <button
              type="button"
              className="btn secondary"
              onClick={async () => {
                try {
                  await push(!subscribed, pushKey)
                  sub(!subscribed)
                } catch {
                  toast('Check notification permissions for this browser.')
                }
              }}
            >
              {subscribed ? 'Disable' : 'Enable'} device notifications
            </button>
          )}
          <button className="btn" disabled={!!busy}>
            Save changes
          </button>
        </div>
      </form>
      <div className="card stack">
        <button className="row link" onClick={() => go('groups')}>
          <Users />
          My groups
        </button>
        {d && (
          <button className="link" onClick={() => go('info')}>
            {d.name} · Group settings
          </button>
        )}
        <details>
          <summary>Help & support</summary>
          <p>
            Create a group or use your invitation code. Once everyone joins, an
            admin draws names and finalises the exchange. Confirm your wishlist
            to share it with your Santa.
          </p>
          <p>
            For a new invite, deadline changes or a redraw, contact a group
            admin in Chat. Use your recovery key on the login screen to reset
            your password.
          </p>
        </details>
        <details>
          <summary>About Whoville</summary>
          <p>
            Whoville brings friends, families and teams together for Secret
            Santa. Only your assigned buyer sees your confirmed list. Private
            notes and shopping progress stay with the buyer.
          </p>
        </details>
        <button
          className="btn danger"
          onClick={async () => {
            if (subscribed) await push(false, pushKey).catch(() => {})
            await act('logout', {}, 'home')
          }}
        >
          <LogOut size={18} /> Log out
        </button>
      </div>
    </Page>
  )
}
