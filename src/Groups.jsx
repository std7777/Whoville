import React, { useState, useEffect } from 'react'
import { DateTime } from 'luxon'
import {
  ChevronRight,
  CalendarDays,
  LockKeyhole,
  Plus,
  Link2,
  Ellipsis,
  Snowflake,
  Users,
  ArrowRight,
} from 'lucide-react'
import {
  Page,
  Modal,
  Action,
  Avatar,
  Picture,
  Countdown,
  Field,
  Share,
  Toggle,
  art,
  budget,
  date,
  phases,
  useApp,
  money,
} from './ui'
export function Home() {
  const { user, d, go, groups } = useApp()
  return (
    <div className="dashboard">
      <div className="greet">
        <h1>
          Welcome{user ? ', ' + user.name.split(' ')[0] : ' to Whoville'}!
        </h1>
        <p>
          {d
            ? 'Happy Secret Santa! 🎄'
            : 'Make someone’s Christmas a little more magical.'}
        </p>
      </div>
      <div className="hero">
        <div className="village">
          <Snowflake />
          <Snowflake />
          <span>✦</span>
          <span>✦</span>
          <img
            src={art('village')}
            alt="Santa and his helpers by a snowy Christmas tree"
          />
        </div>
        <div className="actions">
          {d ? (
            <>
              <Action
                icon={12}
                title="Go to Wishlist"
                subtitle={
                  d.confirmed
                    ? 'View your confirmed gifts'
                    : 'Add items & pick your wishlist gifts'
                }
                onClick={() => go('wishlist')}
              />
              <Action
                tone="red"
                icon={13}
                title="Go to Chat"
                subtitle="Group chat & Mystery Santa"
                onClick={() => go('chat')}
              />
              {d.recipient ? (
                <Action
                  tone="gold"
                  icon={14}
                  title="My assignment"
                  subtitle="See who you’re gifting this year"
                  onClick={() => go('buyer')}
                />
              ) : (
                <Action
                  tone="gold"
                  icon={14}
                  title="Secret Santa draw"
                  subtitle={phases[d.phase]}
                  onClick={() => go('draw')}
                />
              )}
            </>
          ) : (
            <>
              <Action
                icon={12}
                title="Create a group"
                subtitle="Organise a Secret Santa exchange"
                onClick={() => go('create')}
              />
              <Action
                icon={13}
                tone="red"
                title="Join a group"
                subtitle="Use an invitation link or code"
                onClick={() => go('join')}
              />
              {user ? (
                <Action
                  icon={14}
                  tone="gold"
                  title="My account"
                  subtitle="Profile, preferences & help"
                  onClick={() => go('settings')}
                />
              ) : (
                <Action
                  tone="gold"
                  icon={14}
                  title="Log in"
                  subtitle="Return to your Secret Santa group"
                  onClick={() => go('login')}
                />
              )}
            </>
          )}
        </div>
      </div>
      {!user ? (
        <div className="footnote">
          New here?{' '}
          <button onClick={() => go('signup')}>Sign up with email</button>
        </div>
      ) : !d ? (
        <div className="footnote">
          Invite your friends, draw names and share wishlists.
          <br />
          Keep your gifts a secret until reveal day!
        </div>
      ) : (
        <>
          <button className="datepill row" onClick={() => go('info')}>
            <CalendarDays size={17} /> Gift Exchange ·{' '}
            {date(d.exchange, d, true)} <ChevronRight size={16} />
          </button>
          <div className="more">
            <section className="card countdown">
              <span className="bulbs" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <i key={i} style={{ animationDelay: -i * 0.38 + 's' }} />
                ))}
              </span>
              <img src={art(15)} alt="" />
              <div>
                <h3>The big day is coming!</h3>
                <Countdown until={d.exchange} />
              </div>
            </section>
            <section className="card revealcard">
              <img src={art(12)} alt="" />
              <div>
                <b>
                  {d.revealed
                    ? 'Your Christmas secret is ready!'
                    : 'Some Christmas secrets are worth waiting for…'}
                </b>
                {!d.revealed && <Countdown until={d.reveal} small />}
                <button
                  className="btn"
                  disabled={!d.revealed}
                  onClick={() => go('reveal')}
                >
                  {!d.revealed && <LockKeyhole size={16} />}{' '}
                  {d.mode === 'group' ? 'Group reveal' : 'Reveal my Santa'}
                </button>
              </div>
            </section>
          </div>
          <Groups inline />
        </>
      )}
    </div>
  )
}
export function Groups({ inline = false }) {
  const { groups, go, select, d } = useApp()
  const content = (
    <div className="stack">
      {inline && <h2>My groups</h2>}
      {!groups.length && (
        <div className="card">
          <h3>Your first Secret Santa</h3>
          <p>
            Create or join a group to start your exchange. Each group gets its
            own wishlist, chat and secret draw.
          </p>
        </div>
      )}
      {groups.map((x) => (
        <button
          key={x.id}
          className="card row entry"
          onClick={() => select(x.id, x.id === d?.id ? 'info' : 'home')}
        >
          <Avatar group p={x} size={53} />
          <span>
            <h3>{x.name}</h3>
            <small>
              {x.count} members · {date(x.exchange, x, true)} · {budget(x)}
            </small>
            <small>
              {phases[x.phase]} · Wishlist{' '}
              {x.confirmed ? 'confirmed' : 'in progress'}
            </small>
          </span>
          <ChevronRight />
        </button>
      ))}
      <div className="row wrap">
        <button className="btn gold" onClick={() => go('create')}>
          <Plus size={18} /> Create a group
        </button>
        <button className="btn glass" onClick={() => go('join')}>
          <Link2 size={18} />
          Join a group
        </button>
      </div>
    </div>
  )
  return inline ? (
    <section className="inlineGroups">{content}</section>
  ) : (
    <Page title="My groups">{content}</Page>
  )
}
export function GroupForm() {
  const { page, act, d, busy } = useApp()
  const edit = page === 'edit',
    x = edit ? d : {},
    [picture, set] = useState(x.picture || '')
  const zone = x.zone || Intl.DateTimeFormat().resolvedOptions().timeZone
  const now = DateTime.now()
  const christmas = now.set({ month: 12, day: 25, hour: 18, minute: 0 })
  const format = (t) =>
    t ? DateTime.fromMillis(t, { zone }).toFormat("yyyy-MM-dd'T'HH:mm") : ''
  const field = (n, label, props = {}) => (
    <Field
      name={n}
      label={label}
      defaultValue={x[n] ?? ''}
      maxLength={props.area ? 500 : 64}
      {...props}
    />
  )
  const time = (n, label, required = false) => (
    <Field
      name={n}
      label={label}
      type="datetime-local"
      defaultValue={format(
        x[n] ||
          (n === 'exchange'
            ? (christmas < now
                ? christmas.plus({ years: 1 })
                : christmas
              ).toMillis()
            : null),
      )}
      required={required}
    />
  )
  if (edit && d.role !== 'admin') return <Info />
  return (
    <Page
      title={edit ? 'Group settings' : 'Let’s make some Christmas magic!'}
      back={edit ? 'info' : 'home'}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          await act(
            edit ? 'edit' : 'create',
            {
              ...Object.fromEntries(f),
              picture,
              approval: f.has('approval'),
              animate: f.has('animate'),
            },
            edit ? 'info' : 'members',
          )
        }}
      >
        <section className="card stack">
          <h3>About the group</h3>
          <Picture src={picture} set={set} label="Group photo" />
          {field('name', 'Group name', {
            required: true,
            placeholder: 'The cocoa club',
          })}
          {field('event', 'Event name', {
            defaultValue: x.event || 'Secret Santa',
          })}
          {field('type', 'Group type', {
            options: ['Family', 'Friends', 'Office', 'Custom'],
          })}
          {field('description', 'Description', { area: true })}
        </section>
        <section className="card stack">
          <h3>Gift exchange</h3>
          {time('exchange', 'Exchange date & time', true)}
          {field('zone', 'Time zone', {
            defaultValue: zone,
            options: [
              ...new Set([zone, 'UTC', ...Intl.supportedValuesOf('timeZone')]),
            ],
          })}
          {field('location', 'Location (optional)')}
          <div className="columns">
            {field('min', 'Minimum', { type: 'number', min: 0, step: '.01' })}
            {field('max', 'Maximum', { type: 'number', min: 0, step: '.01' })}
          </div>
          {field('currency', 'Currency', {
            options: Intl.supportedValuesOf('currency'),
            defaultValue: x.currency || 'USD',
          })}
          {field('instructions', 'Budget instructions', { area: true })}
          {field('rules', 'Group rules', { area: true, maxLength: 2000 })}
        </section>
        <section className="card stack">
          <h3>Draw & reveal</h3>
          {time('allot', 'Allow the draw from')}
          {time('deadline', 'Wishlist deadline')}
          {time('reveal', 'Reveal date & time')}
          <small>
            Leave reveal time blank to use the exchange time. Clear the wishlist
            deadline to reopen submissions.
          </small>
          {field('mode', 'Reveal mode', {
            options: [
              { value: 'individual', label: 'Individual reveal' },
              { value: 'group', label: 'Group reveal' },
            ],
            defaultValue: x.mode || 'individual',
          })}
          <Toggle
            name="animate"
            label="Animate the reveal"
            defaultChecked={x.animate !== false}
          />
          <Toggle
            label="Require approval for invite links"
            name="approval"
            defaultChecked={x.approval}
          />
        </section>
        <button className="btn gold" disabled={!!busy}>
          {edit ? 'Save group settings' : 'Create my group'}
        </button>
      </form>
    </Page>
  )
}
export function Info() {
  const { d, go, act, user, confirm } = useApp()
  const admin = d.role === 'admin'
  return (
    <Page title="Group info">
      <div className="card stack">
        <div className="row">
          <Avatar p={d} group size={64} />
          <div>
            <h2>{d.name}</h2>
            <small>
              {d.event} · {d.type}
            </small>
          </div>
        </div>
        <p>{d.description}</p>
        {Object.entries({
          'Gift exchange': date(d.exchange, d) + ' · ' + d.zone,
          Location: d.location,
          Budget: budget(d),
          Instructions: d.instructions,
          Rules: d.rules,
          'Wishlist deadline': date(d.deadline, d),
          'Draw opens': date(d.allot, d),
          Reveal:
            date(d.reveal, d) +
            ' · ' +
            d.mode +
            (d.revealed ? ' · Active' : ''),
          Admins: d.members
            .filter((x) => x.role === 'admin')
            .map((m) => m.name)
            .join(', '),
        }).map(
          ([k, v]) =>
            v && (
              <div className="detail" key={k}>
                <b>{k}</b>
                <span>{v}</span>
              </div>
            ),
        )}
        {d.shared && (
          <details>
            <summary>Group invitation</summary>
            <Share code={d.shared.code} />
          </details>
        )}
        <button className="btn" onClick={() => go('members')}>
          <Users size={18} /> {d.count} members {admin ? '& invitations' : ''}
        </button>
        <button className="btn secondary" onClick={() => go('draw')}>
          Secret Santa draw · {phases[d.phase]}
        </button>
        {admin && (
          <button className="btn secondary" onClick={() => go('edit')}>
            Edit group settings
          </button>
        )}
        {user.id !== d.owner && (
          <button
            className="link dangerText"
            onClick={() =>
              confirm(
                'Leave ' + d.name + '?',
                warning(d),
                () => act('leave', { target: user.id, confirm: true }, 'home'),
                'Leave group',
              )
            }
          >
            Leave group
          </button>
        )}
        {admin && (
          <details>
            <summary>Activity log</summary>
            {d.log.map((l, i) => (
              <p key={i}>
                {l.action}
                <small>{date(l.time)}</small>
              </p>
            ))}
          </details>
        )}
      </div>
    </Page>
  )
}
const warning = (d) =>
  d.phase === 'final'
    ? 'Everyone’s assignments will be paused. Private chats, progress and notes for this draw will be deleted. An admin must draw again.'
    : 'Access to this group and its messages will end.'
export function Members() {
  const { d, user, act, go, confirm } = useApp()
  const [menu, set] = useState(''),
    [form, edit] = useState(null),
    [picture, pic] = useState('')
  const open = (m) => {
    edit(m)
    pic(m.photo || m.picture || '')
    set('')
  }
  const admin = d.role === 'admin',
    link = d.invites?.find((i) => !i.email)
  const change = (op, m) => {
    set('')
    act(op, { target: m.id })
  }
  return (
    <Page title={d.name} back="info">
      {admin && (
        <section className="card stack">
          <h3>Invite friends</h3>
          {link ? (
            <>
              <Share code={link.code} />
              <small>
                Expires {date(link.expires)} ·{' '}
                {d.approval ? 'Approval required' : 'Direct access'}
              </small>
            </>
          ) : (
            <p>There’s no active invitation link.</p>
          )}
          <div className="row between">
            <button
              className="link"
              onClick={() =>
                link
                  ? confirm(
                      'Replace invitation?',
                      'Your old code and link will stop working.',
                      () => act('invite'),
                      'Replace',
                    )
                  : act('invite')
              }
            >
              Generate new link
            </button>
            {link && (
              <button
                className="link dangerText"
                onClick={() =>
                  confirm(
                    'Revoke link?',
                    'Anyone using this code will need a new one.',
                    () => act('revoke', { code: link.code }),
                    'Revoke',
                  )
                }
              >
                Revoke
              </button>
            )}
          </div>
          <button className="btn" onClick={() => open({})}>
            <Plus size={18} /> Add person
          </button>
          {d.invites
            .filter((i) => i.email)
            .map((i) => (
              <details key={i.code}>
                <summary>{i.name} · Invited</summary>
                <p>{i.email}</p>
                <Share code={i.code} />
                <div className="row">
                  <button className="link" onClick={() => open(i)}>
                    Edit invitation
                  </button>
                  <button
                    className="link dangerText"
                    onClick={() => act('revoke', { code: i.code })}
                  >
                    Cancel invitation
                  </button>
                </div>
              </details>
            ))}
          {d.pending.map((m) => (
            <div key={m.id} className="row wrap">
              <b>{m.name}</b>
              <button className="btn" onClick={() => change('approve', m)}>
                Approve
              </button>
              <button onClick={() => change('reject', m)}>Reject</button>
            </div>
          ))}
        </section>
      )}
      <div className="card stack">
        <h3>
          {d.count} {d.count === 1 ? 'member' : 'members'}
        </h3>
        {d.members.map((m) => (
          <div key={m.id}>
            <div className="row entry">
              <Avatar p={m} />
              <span>
                {m.name}
                {m.role === 'admin' && (
                  <small>♛ {m.id === d.owner ? 'Owner' : 'Admin'}</small>
                )}
              </span>
              {admin && m.id !== d.owner && m.id !== user.id && (
                <button
                  aria-label={'Manage ' + m.name}
                  className="round"
                  onClick={() => set(menu === m.id ? '' : m.id)}
                >
                  <Ellipsis />
                </button>
              )}
            </div>
            {menu === m.id && (
              <div className="menu stack">
                <button onClick={() => open(m)}>Edit participant</button>
                <button
                  onClick={() =>
                    change(m.role === 'admin' ? 'demote' : 'promote', m)
                  }
                >
                  {m.role === 'admin' ? 'Remove admin role' : 'Make Admin'}
                </button>
                {user.id === d.owner && m.role === 'admin' && (
                  <button
                    onClick={() =>
                      confirm(
                        'Transfer ownership?',
                        'Only ' +
                          m.name +
                          ' will be able to transfer ownership again.',
                        () => change('transfer', m),
                        'Transfer',
                      )
                    }
                  >
                    Transfer ownership
                  </button>
                )}
                <button
                  className="dangerText"
                  onClick={() =>
                    confirm(
                      'Remove ' + m.name + '?',
                      warning(d),
                      () => act('remove', { target: m.id, confirm: true }),
                      'Remove member',
                    )
                  }
                >
                  Remove member
                </button>
              </div>
            )}
          </div>
        ))}
        <button className="btn" onClick={() => go('draw')}>
          Secret Santa draw <ArrowRight size={17} />
        </button>
      </div>
      {form && (
        <Modal close={() => edit(null)}>
          <h2>{form.id ? 'Edit participant' : 'Personal invitation'}</h2>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await act(form.id ? 'alias' : 'person', {
                  ...Object.fromEntries(new FormData(e.target)),
                  target: form.id,
                  code: form.code,
                  picture,
                })
              )
                edit(null)
            }}
          >
            <Picture src={picture} set={pic} />
            <Field
              name="name"
              label="Name"
              defaultValue={form.name}
              required
              maxLength={80}
            />
            {!form.id && (
              <>
                <Field
                  name="email"
                  type="email"
                  label="Email"
                  defaultValue={form.email}
                  required
                />
                <small>
                  Share the new personal link directly with them. They must sign
                  in with this address to join, without further approval.
                  Editing replaces the link.
                </small>
              </>
            )}
            <button className="btn">
              {form.id ? 'Save participant' : 'Create invitation'}
            </button>
          </form>
        </Modal>
      )}
    </Page>
  )
}
export function Draw() {
  const { d, act, go, busy, confirm, offset } = useApp()
  const admin = d.role === 'admin',
    now = Date.now() + offset
  return (
    <Page title="Let the Christmas magic begin!" back="info">
      <section className="card stack">
        <img className="centerIcon" src={art(12)} />
        <h2>{d.name}</h2>
        <p>
          {date(d.exchange, d)} · {budget(d)}
        </p>
        <b>
          {phases[d.phase]} · {d.count} participants
        </b>
        {d.members.map((m) => (
          <div className="row" key={m.id}>
            <Avatar p={m} size={34} />
            {m.name}
          </div>
        ))}
        {d.phase === 'final' ? (
          <>
            <button className="btn" onClick={() => go('buyer')}>
              View my assignment
            </button>
            {admin && now < Math.min(d.exchange, d.reveal) && (
              <button
                className="link dangerText"
                onClick={() =>
                  confirm(
                    'Reopen the draw?',
                    warning(d),
                    () => act('reopen', { confirm: true }),
                    'Reopen draw',
                  )
                }
              >
                Reopen draw
              </button>
            )}
          </>
        ) : admin ? (
          <>
            {d.count < 2 && (
              <button className="link" onClick={() => go('members')}>
                Invite at least one more person
              </button>
            )}
            {d.allot > now && <p>Draw opens {date(d.allot, d)}</p>}
            <button
              className="btn"
              disabled={d.count < 2 || d.allot > now || !!busy}
              onClick={() => act('draw')}
            >
              {d.phase === 'draft'
                ? 'Regenerate allotment'
                : 'Start the allotment'}
            </button>
            {d.phase === 'draft' && (
              <>
                <p>
                  Names have been drawn in secret. Finalise to notify everyone
                  and close invitations.
                </p>
                <button
                  className="btn gold"
                  onClick={() => act('finish', {}, 'home')}
                  disabled={!!busy}
                >
                  Finalise assignments
                </button>
              </>
            )}
          </>
        ) : (
          <p>
            An admin will finalise the draw. You’ll get a private notification.
          </p>
        )}
      </section>
    </Page>
  )
}
export function Buyer() {
  const { d, act, go, toast, confirm } = useApp(),
    [notes, set] = useState(d.notes || '')
  if (!d.recipient) return <Draw />
  const list = d.shopping || [],
    ready = list.filter((i) => i.stage === 3).length
  async function save(body) {
    if (await act('notes', { body })) {
      set(body)
      toast(body ? 'Saved safely in Santa’s notebook!' : 'Notes deleted.')
    }
  }
  return (
    <Page title="My assignment">
      <section className="card stack center pop">
        <h3>You’re the Secret Santa for…</h3>
        <Avatar p={d.recipient} size={84} />
        <h2>{d.recipient.name}</h2>
        <button className="btn" onClick={() => go('giving')}>
          Send an anonymous message
        </button>
      </section>
      <section className="card stack">
        <h3>Their wishlist</h3>
        {!list.length ? (
          <p>Waiting for their confirmed wishlist.</p>
        ) : (
          <>
            <b>
              {ready} out of {list.length} gifts ready!
            </b>
            <progress value={ready} max={list.length} />
            <small>Shopping progress is visible only to you.</small>
          </>
        )}
        {list.map((i) => (
          <div className="row entry" key={i.id}>
            <img src={i.image || art(i.icon)} alt="" />
            <span>
              <b>
                {i.name} {i.price != null && money(d, i.price)}
              </b>
              <small>{i.description}</small>
              {i.link && (
                <a
                  className="link"
                  href={i.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  View gift ↗
                </a>
              )}
              <select
                className={'stage' + i.stage}
                aria-label={'Status for ' + i.name}
                value={i.stage}
                onChange={async (e) => {
                  const stage = Number(e.target.value)
                  if (
                    (await act('progress', { id: i.id, stage })) &&
                    stage === 3
                  )
                    toast('✨ Ready for exchange!')
                }}
              >
                {[
                  'Planning to buy',
                  'Purchased',
                  'Wrapped',
                  'Ready for exchange',
                ].map((v, n) => (
                  <option key={n} value={n}>
                    {v}
                  </option>
                ))}
              </select>
            </span>
          </div>
        ))}
      </section>
      <section className="card stack notebook">
        <h2>Santa’s little secrets ✦</h2>
        <small>Private notes for {d.recipient.name}</small>
        <textarea
          value={notes}
          onChange={(e) => set(e.target.value)}
          rows={6}
          maxLength={8000}
          placeholder="Favourite colours, sizes, hobbies, brands, ideas…"
        />
        <button className="btn" onClick={() => save(notes)}>
          Save my notes
        </button>
        {d.notes && (
          <button
            className="dangerText"
            onClick={() =>
              confirm(
                'Delete these notes?',
                'This can’t be undone.',
                () => save(''),
                'Delete',
              )
            }
          >
            Delete notes
          </button>
        )}
      </section>
    </Page>
  )
}
export function Reveal() {
  const { d, user } = useApp()
  const [open, set] = useState(!d.animate || user.prefs.motion === false)
  useEffect(() => {
    const t = setTimeout(() => set(true), 2100)
    return () => clearTimeout(t)
  }, [])
  if (!d.revealed) return <Home />
  return (
    <Page title="Christmas reveal">
      <div className="celebration center">
        {d.animate && (
          <div className="confetti" aria-hidden>
            {Array.from({ length: 35 }, (_, i) => (
              <i
                key={i}
                style={{
                  '--angle': i * 137 + 'deg',
                  '--distance': 90 + (i % 9) * 20 + 'px',
                  '--lag': (i % 7) * 0.08 + 's',
                }}
              >
                ✦
              </i>
            ))}
          </div>
        )}
        {!open ? (
          <div className="unwrap">
            <div />
            <div />
            <i />
          </div>
        ) : (
          <div className="pop stack center">
            <h2>Your Secret Santa was…</h2>
            <Avatar p={d.revealed} size={116} />
            <h1>{d.revealed.name}!</h1>
            {d.pairs && (
              <section className="card stack">
                <h3>Who gifted whom</h3>
                {d.pairs.map((pair) => (
                  <div className="row between" key={pair.buyer}>
                    {['buyer', 'recipient'].map((k, i) => {
                      const m = d.members.find((p) => p.id === pair[k])
                      return (
                        <React.Fragment key={k}>
                          {!!i && <ArrowRight />}
                          <span className="row">
                            <Avatar p={m} size={34} />
                            {m.name}
                          </span>
                        </React.Fragment>
                      )
                    })}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </div>
    </Page>
  )
}
