import React, { useState, useRef } from 'react'
import {
  Plus,
  Minus,
  Check,
  Search,
  ChevronLeft,
  ChevronsRight,
} from 'lucide-react'
import { Modal, Field, Picture, art, useApp, money, date } from './ui'
const categories = [
  'Clothing',
  'Accessories',
  'Electronics',
  'Books',
  'Beauty',
  'Stationery',
  'Food & Treats',
  'Personalised Gifts',
  'Home & Lifestyle',
  'Other',
]
const catalogue = [
  ['T-Shirt', 0, 'Soft cotton with a festive print'],
  ['Mug', 8, 'A cosy mug for hot chocolate'],
  ['Beanie', 1, 'A warm knit with a pom-pom'],
  ['Book', 3, 'A story for a quiet winter night'],
  ['Socks', 0, 'Cosy knitted socks'],
  ['Headphones', 2, 'For favourite Christmas tunes'],
  ['Perfume', 4, 'A little bottle of a favourite scent'],
  ['Water bottle', 8, 'Reusable insulated bottle'],
  ['Necklace', 1, 'A delicate heart pendant'],
  ['Stationery set', 5, 'A notebook and pencils'],
  ['Gingerbread', 6, 'Spiced Christmas biscuits'],
  ['Custom cushion', 7, 'Personalised embroidered cushion'],
  ['Surprise gift', 9, 'Something chosen by Santa'],
].map(([name, c, description], icon) => ({
  name,
  category: categories[c],
  description,
  icon,
}))
function Pine() {
  return (
    <svg viewBox="0 0 108 94" aria-hidden className="pine">
      {[-31, 5, 36].map((rotation, i) => (
        <g key={rotation} transform={'rotate(' + rotation + ' 106 9)'}>
          <path
            d="M108 8 Q78 31 22 52"
            stroke="#7b5235"
            strokeWidth="4"
            fill="none"
          />
          {Array.from({ length: 21 }, (_, j) => {
            const x = 103 - j * 3.82,
              y = 11 + j * 2.04
            const length = 10 + Math.sin((Math.PI * j) / 21) * 13
            return (
              <g
                key={j}
                transform={
                  'translate(' +
                  x +
                  ' ' +
                  y +
                  ') rotate(' +
                  ((j % 4) * 3 - 5) +
                  ')'
                }
                strokeLinecap="round"
              >
                <path
                  d={'M0 0 q-8 -6 -' + length + ' -6 M0 0 q-8 6 -10 ' + length}
                  stroke={['#578359', '#28583f', '#406f4b'][j % 3]}
                  strokeWidth="3.3"
                  fill="none"
                />
                <path
                  d={'M0 -1 l-' + length + ' -6 M-1 0 l-10 ' + length}
                  stroke="#aac47d"
                  opacity=".57"
                  strokeWidth=".8"
                  fill="none"
                />
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}
export function Wishlist() {
  const { d, user, go, act, toast, busy, confirm } = useApp()
  const [guest, update] = useState(() =>
    JSON.parse(sessionStorage.draft || '[]'),
  )
  const [search, query] = useState(''),
    [category, filter] = useState(''),
    [edit, set] = useState(null),
    [photo, pic] = useState(''),
    [done, finish] = useState(false)
  const cart = useRef(),
    elf = useRef(),
    items = d?.items || guest,
    locked = d?.locked
  const open = (item) => {
    set(item)
    pic(item.image || '')
  }
  const goods = catalogue.filter(
    (i) =>
      (!category || category === i.category) &&
      [i.name, i.category, i.description]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  function fly(src, element, remove = false) {
    if (
      !element ||
      !cart.current ||
      user?.prefs.motion === false ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const from = element.getBoundingClientRect(),
      to = cart.current.getBoundingClientRect()
    const x = from.left + from.width / 2 - 26,
      y = from.top + from.height / 2 - 26,
      tx = to.left + to.width * 0.44 - 26,
      ty = to.top + to.height * 0.31 - 26
    const mini = new Image()
    mini.src = src
    mini.className = 'flying'
    document.body.appendChild(mini)
    const path = [
      {
        transform: 'translate(' + x + 'px,' + y + 'px) scale(.7)',
        opacity: remove ? 0 : 1,
      },
      {
        transform:
          'translate(' +
          (x + tx) / 2 +
          'px,' +
          (Math.min(y, ty) - 65) +
          'px) rotate(-19deg) scale(1.5)',
        opacity: 1,
      },
      {
        transform:
          'translate(' + tx + 'px,' + ty + 'px) rotate(8deg) scale(.85)',
        opacity: 1,
      },
    ]
    mini.animate(remove ? path.reverse() : path, {
      duration: 620,
      easing: 'ease-in-out',
    }).onfinish = () => {
      mini.remove()
      elf.current?.animate(
        [
          { transform: 'translateY(0)' },
          { transform: 'translateY(-12%) rotate(-9deg)' },
          { transform: 'translateY(0)' },
        ],
        { duration: 460 },
      )
      if (cart.current && !remove) {
        const spark = document.createElement('b')
        spark.className = 'spark'
        spark.textContent = '✦ ✧ ✦'
        cart.current.appendChild(spark)
        spark.animate(
          [
            { opacity: 0, transform: 'translateY(0)' },
            { opacity: 1 },
            { opacity: 0, transform: 'translateY(-44px)' },
          ],
          { duration: 680 },
        ).onfinish = () => spark.remove()
      }
      cart.current?.animate(
        [
          { filter: 'brightness(1)' },
          { filter: 'brightness(1.5)' },
          { filter: 'brightness(1)' },
        ],
        { duration: 380 },
      )
    }
  }
  async function change(item, element, remove = false) {
    if (locked) return
    if (d) {
      if (!(await act(remove ? 'deleteWish' : 'wish', item))) return
    } else {
      const next = remove
        ? items.filter((i) => i.id !== item.id)
        : item.id
          ? items.map((i) => (i.id === item.id ? item : i))
          : [...items, { ...item, id: crypto.randomUUID() }]
      try {
        sessionStorage.draft = JSON.stringify(next)
        update(next)
      } catch {
        toast('Your preview is full. Join a group to save more.')
        return
      }
    }
    if (!item.id || remove)
      fly(item.image || art(item.icon), element || elf.current, remove)
    set(null)
  }
  const total = items.reduce((n, i) => n + Number(i.price || 0), 0)
  const draft = guest.length && d && !locked
  const cols =
    items.length === 3
      ? 3
      : Math.max(2, Math.ceil(Math.sqrt(items.length * 1.6)))
  return (
    <section className="shop">
      <div className="shopTitle">
        <button className="round" aria-label="Back" onClick={() => go('home')}>
          <ChevronLeft />
        </button>
        <h1>Add to Wishlist</h1>
      </div>
      {locked && (
        <p className="hint">
          Submissions closed {date(d.deadline, d)}. Ask an admin to reopen them.
        </p>
      )}
      {draft ? (
        <button
          className="btn glass import"
          onClick={async () => {
            for (const item of guest) {
              if (!(await act('wish', { ...item, id: undefined }))) return
              const left = JSON.parse(sessionStorage.draft).filter(
                (x) => x.id !== item.id,
              )
              sessionStorage.draft = JSON.stringify(left)
              update(left)
            }
          }}
        >
          Add {guest.length} preview gifts to {d.name}
        </button>
      ) : null}
      <div className="shopGrid">
        <div className="shelf">
          <div className="search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search gifts"
              placeholder="Search gifts…"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
          </div>
          <div className="row between">
            <h3>Gift Items</h3>
            <button
              aria-label="Add custom gift"
              className="round"
              disabled={locked}
              onClick={() => open({ icon: 12 })}
            >
              <Plus size={18} />
            </button>
          </div>
          <select
            className="filter"
            aria-label="Gift category"
            value={category}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <div className="products">
            {goods.map((item) => {
              const saved = items.find(
                (i) => i.icon === item.icon && i.name === item.name,
              )
              return (
                <div className="product" key={item.icon}>
                  <button onClick={() => open(saved || item)}>
                    <img src={art(item.icon)} alt="" />
                    <span>
                      {item.name}
                      <small>{item.description}</small>
                    </span>
                  </button>
                  <button
                    aria-label={(saved ? 'Remove ' : 'Add ') + item.name}
                    className={'add ' + (saved ? 'checked' : '')}
                    disabled={locked}
                    onClick={(e) =>
                      change(
                        saved || item,
                        e.currentTarget.parentNode.querySelector('img'),
                        !!saved,
                      )
                    }
                  >
                    {saved ? <Check /> : <Plus />}
                  </button>
                </div>
              )
            })}
            {!goods.length && <p>No matches yet.</p>}
            <button
              className="custom"
              disabled={locked}
              onClick={() => open({ icon: 12, name: search })}
            >
              + Custom gift
            </button>
          </div>
        </div>
        <div className="trolley">
          <section className="card summary">
            <Pine />
            <h3>In Trolley</h3>
            <small>
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </small>
            <div className="contents">
              {items.length ? (
                items.map((i) => (
                  <div key={i.id} className="choice">
                    <button onClick={() => open(i)}>
                      <Check />
                      <span>
                        {i.name}
                        {i.price != null && i.price !== '' && (
                          <small>
                            {money(d || { currency: 'USD' }, i.price)}
                          </small>
                        )}
                      </span>
                    </button>
                    <button
                      disabled={locked}
                      aria-label={'Remove ' + i.name + ' from trolley'}
                      onClick={(e) => change(i, e.currentTarget, true)}
                    >
                      <Minus size={16} />
                    </button>
                  </div>
                ))
              ) : (
                <p>Your trolley is waiting for a little Christmas magic!</p>
              )}
            </div>
            {total > 0 && <b>Est. {money(d || { currency: 'USD' }, total)}</b>}
          </section>
          <div className="stage">
            <span>✦</span>
            <span>✦</span>
            <img
              className="elf"
              src={art('elf')}
              ref={elf}
              alt="Christmas elf"
            />
            <div ref={cart} className="basket">
              <img src={art('cart')} alt="Shopping trolley" />
              <div
                className="minis"
                data-count={items.length}
                style={{ gridTemplateColumns: 'repeat(' + cols + ', 1fr)' }}
              >
                {items.map((i, n) => (
                  <img
                    key={i.id}
                    alt={i.name}
                    src={i.image || art(i.icon)}
                    style={{ rotate: (n % 2 ? 10 : -8) + 'deg' }}
                  />
                ))}
              </div>
              <img src={art('cart')} aria-hidden className="rails" />
            </div>
          </div>
        </div>
      </div>
      <button
        className="confirm glass"
        disabled={locked || !!busy || !items.length}
        onClick={async () => {
          if (!d) {
            confirm(
              'Save your wishlist',
              user
                ? 'Choose or create a group to keep your gifts.'
                : 'Sign up or log in and join a group. You can import these gifts after joining.',
              () => go(user ? 'groups' : 'signup'),
              user ? 'My groups' : 'Continue',
            )
            return
          }
          if (await act('confirm')) finish(true)
        }}
      >
        <i>
          <Check />
        </i>
        {locked
          ? 'Wishlist locked'
          : d?.confirmed
            ? 'Wishlist confirmed'
            : 'Confirm Wishlist'}
        <ChevronsRight />
      </button>
      {!d && (
        <small className="hint">
          Preview · Join a group to save your wishlist.
        </small>
      )}
      {edit && (
        <Modal close={() => set(null)}>
          <h2>{edit.id ? 'Gift details' : 'Add a gift'}</h2>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const item = {
                ...edit,
                ...Object.fromEntries(new FormData(e.target)),
                image: photo,
              }
              change(item, elf.current)
            }}
          >
            <fieldset disabled={locked} className="stack">
              {edit.icon === 12 ? (
                <Picture src={photo} set={pic} label="Product image" />
              ) : (
                <img className="centerIcon" src={art(edit.icon)} />
              )}
              <Field
                label="Gift name"
                name="name"
                required
                defaultValue={edit.name}
                maxLength={70}
              />
              <Field
                label="Category"
                name="category"
                options={categories}
                defaultValue={edit.category || 'Other'}
              />
              <Field
                label="Description"
                name="description"
                area
                maxLength={500}
                defaultValue={edit.description}
              />
              <Field
                label={'Price (' + (d?.currency || 'USD') + ')'}
                name="price"
                type="number"
                min="0"
                step=".01"
                defaultValue={edit.price ?? ''}
              />
              <Field
                label="Product link"
                name="link"
                type="url"
                placeholder="https://"
                defaultValue={edit.link}
              />
              <button className="btn" disabled={!!busy}>
                {edit.id ? 'Save changes' : 'Add to trolley'}
              </button>
              {edit.id && (
                <button
                  className="dangerText"
                  type="button"
                  onClick={() => change(edit, elf.current, true)}
                >
                  Remove gift
                </button>
              )}
            </fieldset>
          </form>
        </Modal>
      )}
      {done && (
        <Modal close={() => finish(false)}>
          <img className="centerIcon pop" src={art(12)} />
          <h2>Your wishlist is ready! Santa has some shopping to do!</h2>
          <button className="btn" onClick={() => go('home')}>
            Back home
          </button>
        </Modal>
      )}
    </section>
  )
}
