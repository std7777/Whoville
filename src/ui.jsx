import React, { useState, useContext, createContext, useEffect } from 'react'
import {
  ChevronRight,
  ChevronLeft,
  Camera,
  X,
  Copy,
  Share2,
} from 'lucide-react'
export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)
export async function api(op, data = {}) {
  const response = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, op }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Please try again.')
  return result
}
export const art = (i) => '/art/' + i + '.webp'
export const money = (d, n) =>
  new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: d.currency,
    maximumFractionDigits: 2,
  }).format(n)
export const budget = (d) =>
  d.max
    ? (d.min ? money(d, d.min) + ' – ' : '') + money(d, d.max)
    : 'Open budget'
export const date = (t, d, short = false) =>
  t
    ? new Date(t).toLocaleString(undefined, {
        dateStyle: short ? 'medium' : 'long',
        timeStyle: short ? undefined : 'short',
        timeZone: d?.zone,
      })
    : 'Not set'
export const phases = {
  open: 'Waiting for draw',
  draft: 'Draw in progress',
  final: 'Names drawn',
  repair: 'New draw needed',
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/art/logo.jpeg" alt="" />
      WHOVILLE
    </div>
  )
}
export function Avatar({ p, size = 42, group = false }) {
  const src = p?.photo || p?.picture
  return (
    <span
      className={'avatar ' + (!src ? 'blank' : '')}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {src ? (
        <img src={src} alt="" />
      ) : group || !p ? (
        <img src={art(group ? 12 : 15)} alt="" />
      ) : (
        p.name?.[0]?.toUpperCase()
      )}
    </span>
  )
}
export function Action({ icon, title, subtitle, onClick, tone = '' }) {
  return (
    <button className={'action ' + tone} onClick={onClick}>
      <img src={art(icon)} alt="" />
      <span>
        <b>{title}</b>
        <small>{subtitle}</small>
      </span>
      <i>
        <ChevronRight />
      </i>
    </button>
  )
}
export function Page({ children, title, back = 'home', className = '' }) {
  const { go } = useApp()
  return (
    <section className={'page ' + className}>
      <div className="row pageTitle">
        <button className="round" aria-label="Back" onClick={() => go(back)}>
          <ChevronLeft />
        </button>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  )
}
export function Modal({ children, close }) {
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [close])
  return (
    <div
      className="overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div role="dialog" aria-modal="true" className="sheet card stack">
        <button className="close round" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
        {children}
      </div>
    </div>
  )
}
export function Field({ label, options, area, ...props }) {
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>
          {options.map((o) => (
            <option key={o.value ?? o} value={o.value ?? o}>
              {o.label ?? o}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea {...props} />
      ) : (
        <input {...props} />
      )}
    </label>
  )
}
export function Toggle({ label, ...props }) {
  return (
    <label className="row between toggle">
      {label}
      <input type="checkbox" {...props} />
    </label>
  )
}
export async function compress(file, size = 300) {
  if (!file) return ''
  const image = await createImageBitmap(file)
  const scale = Math.min(1, size / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = image.width * scale
  canvas.height = image.height * scale
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/webp', 0.83)
}
export function Picture({ src, set, label = 'Choose photo' }) {
  const { toast } = useApp()
  return (
    <div className="row">
      <Avatar p={{ photo: src }} size={56} group />
      <label className="btn secondary">
        <Camera size={17} />
        {label}
        <input
          hidden
          type="file"
          accept="image/*"
          onChange={async (e) => {
            try {
              set(await compress(e.target.files[0]))
            } catch {
              toast('Choose another photo.')
            }
          }}
        />
      </label>
      {src && (
        <button type="button" onClick={() => set('')} aria-label="Remove photo">
          <X size={17} />
        </button>
      )}
    </div>
  )
}
export function Share({ code }) {
  const { toast } = useApp(),
    url = location.origin + '/?join=' + code
  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value)
      toast('Copied!')
    } catch {
      prompt('Copy this invitation', value)
    }
  }
  return (
    <div className="stack">
      <button className="code row between" onClick={() => copy(code)}>
        {code}
        <Copy size={16} />
      </button>
      <div className="row wrap">
        <button className="btn secondary" onClick={() => copy(url)}>
          Copy link
        </button>
        <button
          className="btn"
          onClick={() =>
            navigator.share
              ? navigator.share({ title: 'Join Whoville', url }).catch(() => {})
              : window.open(
                  'https://wa.me/?text=' + encodeURIComponent(url),
                  '_blank',
                  'noopener',
                )
          }
        >
          <Share2 size={16} /> Share invite
        </button>
      </div>
    </div>
  )
}
export function Countdown({ until, small = false }) {
  const { offset } = useApp()
  const remaining = () =>
    Math.max(0, Math.ceil((until - Date.now() - offset) / 1000))
  const [s, set] = useState(remaining)
  useEffect(() => {
    set(remaining())
    const timer = setInterval(() => {
      const t = remaining()
      set(t)
      if (!t) {
        clearInterval(timer)
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [until, offset])
  if (!s)
    return (
      <strong className="pop">
        {small ? 'Reveal time!' : 'It’s Christmas exchange day! 🎄'}
      </strong>
    )
  return (
    <div className={'clock ' + (small ? 'small' : '')}>
      {[
        Math.floor(s / 86400),
        Math.floor(s / 3600) % 24,
        Math.floor(s / 60) % 60,
        s % 60,
      ].map((value, i) => (
        <div key={i}>
          <b>{String(value).padStart(2, '0')}</b>
          <small>{['Days', 'Hours', 'Minutes', 'Seconds'][i]}</small>
        </div>
      ))}
    </div>
  )
}
const flakes = Array.from({ length: 42 }, (_, i) => ({
  left: ((i * 71.4) % 100) + '%',
  animationDelay: -i * 1.7 + 's',
  animationDuration: 9 + (i % 8) + 's',
  width: 2 + (i % 3),
  height: 2 + (i % 3),
}))
export function Sky() {
  return (
    <div className="sky" aria-hidden>
      <div className="snow">
        {flakes.map((style, i) => (
          <i key={i} style={style} />
        ))}
      </div>
      {[
        [6, 38],
        [13, 69],
        [24, 18],
        [88, 40],
        [92, 74],
        [70, 15],
        [47, 64],
        [34, 83],
        [80, 88],
        [9, 91],
        [86, 23],
      ].map(([x, y], i) => (
        <span
          className="star"
          key={i}
          style={{
            left: x + '%',
            top: y + '%',
            animationDelay: -i * 0.55 + 's',
            fontSize: 12 + (i % 3) * 8,
          }}
        >
          ✦
        </span>
      ))}
      {[0, 1].map((i) => (
        <div className={'lights l' + i} key={i}>
          {Array.from({ length: 9 }, (_, n) => (
            <i
              key={n}
              style={{
                left: n * 10 + '%',
                top: Math.sqrt(1 - (n / 10) ** 2) * 100 + '%',
                transform: 'rotate(' + n * 4 + 'deg)',
                animationDelay: -n * 0.65 + 's',
              }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
