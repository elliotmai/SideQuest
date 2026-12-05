import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Copy, Check, Ellipsis, Printer, UserPlus, Flag, RotateCcw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getPackOnce, getExpansionOnce } from '../lib/decks'
import { getUsersByIds } from '../lib/friends'
import { sendInvites } from '../lib/invites'
import { resolvePackIcon } from '../lib/packIcon'
import { resolveDrink } from '../data/modes'
import { drinkLabel } from '../data/drinks'
import { formatPlayedDates, ordinal } from '../lib/dates'
import Loading from '../components/Loading'
import Sheet from '../components/Sheet'
import Toast from '../components/Toast'
import {
  subscribeSession,
  subscribePlayers,
  subscribeEvents,
  logEvent,
  armMultiplier,
  joinSession,
  dealPlayerHand,
  playSessionCard,
  undoPlay,
  visibleEvents,
  endSession,
  resumeSession,
  updateSessionNotes,
} from '../lib/session'

const ANIM_MS = 300
const UNDO_MS = 6000

function cardBadge(event) {
  if (!event) return ''
  return event.kind === 'multiplier' ? `×${event.factor} next card` : drinkLabel(event.drink)
}

function HandGrid({ hand, events, mini = false, onPlay, disabled, animClassFor }) {
  return (
    <div className={`hand-grid ${mini ? 'mini' : ''}`}>
      {hand.map((card, i) => {
        const event = events.find((e) => e.id === card.eventId)
        const isMultiplier = event?.kind === 'multiplier'
        const animClass = animClassFor ? animClassFor(i) : ''
        const className = `play-card ${mini ? 'mini' : ''} ${isMultiplier ? 'multiplier' : ''} ${animClass}`
        const content = (
          <>
            <span className="play-card-label">{event?.label || '...'}</span>
            <span className="play-card-badge">{cardBadge(event)}</span>
          </>
        )
        return onPlay ? (
          <button key={card.id} className={className} onClick={() => onPlay(i)} disabled={disabled || !event}>
            {content}
          </button>
        ) : (
          <div key={card.id} className={className}>
            {content}
          </div>
        )
      })}
    </div>
  )
}

function describeEntry(entry) {
  if (entry.multiplierArmed) return `×${entry.multiplierArmed} armed`
  if (entry.drink) return drinkLabel(entry.drink)
  return `${entry.points} pts`
}

function timeAgo(ts) {
  const ms = ts?.toMillis?.()
  if (!ms) return 'just now'
  const mins = Math.round((Date.now() - ms) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  return hours < 24 ? `${hours} h ago` : 'earlier'
}

function ActivityList({ entries, myUid }) {
  if (entries.length === 0) return <p className="hint">No plays yet. Be the first.</p>
  return (
    <ol className="activity-list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <span className="activity-who">{entry.uid === myUid ? 'You' : entry.name}</span>
          <span className="activity-what">{entry.eventLabel}</span>
          <span className="activity-meta">
            {describeEntry(entry)} · {timeAgo(entry.timestamp)}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Scoreboard({ players, myUid, onPick }) {
  return (
    <ol className="scoreboard">
      {players.map((p, i) => (
        <li key={p.uid} className={p.uid === myUid ? 'me' : ''}>
          <span className={`rank-badge ${i === 0 ? 'gold' : ''}`}>{i + 1}</span>
          {p.uid !== myUid && p.hand?.length ? (
            <button type="button" className="player-name link-btn" onClick={() => onPick(p.uid)}>
              {p.name}
            </button>
          ) : (
            <span className="player-name">{p.uid === myUid ? `${p.name} (you)` : p.name}</span>
          )}
          <span className="player-score">{p.score} pts</span>
        </li>
      ))}
    </ol>
  )
}

export default function SessionView() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const [session, setSession] = useState(undefined)
  const [pack, setPack] = useState(null)
  const [expansions, setExpansions] = useState([])
  const [players, setPlayers] = useState([])
  const [activity, setActivity] = useState([])
  const [myHand, setMyHand] = useState(null) // this player's hand only — stock/discard are shared on `session`
  const [playingIndex, setPlayingIndex] = useState(null)
  const [incomingIndex, setIncomingIndex] = useState(null)
  const [peekUid, setPeekUid] = useState(null)
  const [sheet, setSheet] = useState(null) // 'menu' | 'activity' | 'discard' | null
  const [notesDraft, setNotesDraft] = useState('')
  const [notesState, setNotesState] = useState('idle') // idle | saving | saved
  const [friends, setFriends] = useState([])
  const [selectedInviteUids, setSelectedInviteUids] = useState([])
  const [sendingInvites, setSendingInvites] = useState(false)
  const [inviteStatus, setInviteStatus] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [lastPlay, setLastPlay] = useState(null)
  const [undoing, setUndoing] = useState(false)
  const dealtRef = useRef(false)
  const undoTimer = useRef(null)

  useEffect(() => {
    getUsersByIds(profile?.friends || []).then(setFriends)
  }, [profile?.friends])

  useEffect(() => {
    const unsub1 = subscribeSession(code, setSession)
    const unsub2 = subscribePlayers(code, setPlayers)
    const unsub3 = subscribeEvents(code, setActivity)
    return () => {
      unsub1()
      unsub2()
      unsub3()
    }
  }, [code])

  useEffect(() => {
    if (!session) return
    getPackOnce(session.packId).then(setPack)
    Promise.all((session.expansionIds || []).map(getExpansionOnce)).then((list) =>
      setExpansions(list.filter(Boolean)),
    )
  }, [session])

  const notesLoadedRef = useRef(false)
  useEffect(() => {
    if (notesLoadedRef.current || !session) return
    notesLoadedRef.current = true
    setNotesDraft(session.notes || '')
  }, [session])

  // Auto-join if this device landed here directly without going through /join/:code.
  useEffect(() => {
    if (session && user && !players.some((p) => p.uid === user.uid)) {
      joinSession(code, { uid: user.uid, name: profile?.username || 'Guest' })
    }
  }, [session, players, user, code, profile])

  useEffect(() => () => clearTimeout(undoTimer.current), [])

  const events = useMemo(
    () => [...(pack?.events || []), ...expansions.flatMap((e) => e.events || [])],
    [pack, expansions],
  )
  const feed = useMemo(() => visibleEvents(activity), [activity])
  const me = players.find((p) => p.uid === user?.uid)

  // Deal a hand once: either resume what's already saved, or draw a fresh
  // one off the session's shared stock pile the moment this player has
  // joined. Doesn't wait on `events` — the shared deck was already built
  // once, by the host, at session creation (see CreateSession.jsx), so
  // dealing doesn't depend on this client's own pack/expansion fetch.
  useEffect(() => {
    if (dealtRef.current || !me) return
    if (me.hand) {
      setMyHand(me.hand)
      dealtRef.current = true
      return
    }
    dealtRef.current = true
    dealPlayerHand(code, user.uid, 5).then(setMyHand)
  }, [me, code, user])

  if (session === undefined)
    return (
      <div className="page">
        <Loading label="Loading game..." />
      </div>
    )
  if (session === null)
    return (
      <div className="page">
        <h1>Game not found</h1>
        <p className="hint">Double check the code: {code}</p>
      </div>
    )

  const ended = session.active === false
  const shareUrl = `${window.location.origin}/join/${code}`
  const pendingMultiplier = me?.pendingMultiplier || 1
  const sharedStock = session.stock || []
  const sharedDiscard = session.discard || []
  const invitableFriends = friends.filter((f) => !players.some((p) => p.uid === f.uid))
  const myRank = players.findIndex((p) => p.uid === user.uid) + 1
  const latest = feed[0]
  const peekPlayer = players.find((p) => p.uid === peekUid)
  const PackIcon = resolvePackIcon(pack)

  function goBack() {
    if (window.history.state?.idx > 0) navigate(-1)
    else navigate('/')
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  function toggleInviteUid(uid) {
    setSelectedInviteUids((ids) => (ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid]))
  }

  async function handleSendInvites() {
    if (selectedInviteUids.length === 0) return
    setSendingInvites(true)
    try {
      await sendInvites(code, {
        fromUid: user.uid,
        fromName: profile?.username || 'A friend',
        packName: pack?.name,
        toUids: selectedInviteUids,
      })
      const names = friends.filter((f) => selectedInviteUids.includes(f.uid)).map((f) => f.username)
      setInviteStatus(`Invited ${names.join(', ')}.`)
      setSelectedInviteUids([])
    } catch (err) {
      console.error('Failed to send invite(s)', err)
      setInviteStatus("Couldn't send that invite. Check your connection and try again.")
    } finally {
      setSendingInvites(false)
    }
  }

  async function handleSaveNotes() {
    if (notesDraft === (session.notes || '')) return
    setNotesState('saving')
    try {
      await updateSessionNotes(code, notesDraft)
      setNotesState('saved')
    } catch {
      setNotesState('idle')
    }
  }

  async function handleEndGame() {
    await endSession(code)
    setConfirmEnd(false)
    setSheet(null)
  }

  async function handleResumeGame() {
    await resumeSession(code)
    setSheet(null)
  }

  function offerUndo(play) {
    clearTimeout(undoTimer.current)
    setLastPlay(play)
    undoTimer.current = setTimeout(() => setLastPlay(null), UNDO_MS)
  }

  async function handleUndo() {
    if (!lastPlay || undoing) return
    clearTimeout(undoTimer.current)
    setUndoing(true)
    try {
      await undoPlay(code, user.uid, lastPlay)
      setMyHand((hand) => {
        if (!hand || hand.some((c) => c.id === lastPlay.playedCard.id)) return hand
        const next = [...hand]
        const slot = lastPlay.drawnCard ? next.findIndex((c) => c.id === lastPlay.drawnCard.id) : -1
        if (slot >= 0) next.splice(slot, 1, lastPlay.playedCard)
        else next.splice(lastPlay.index, 0, lastPlay.playedCard)
        return next
      })
    } finally {
      setUndoing(false)
      setLastPlay(null)
    }
  }

  async function playHandCard(index) {
    if (!myHand || playingIndex !== null || ended) return
    const card = myHand[index]
    const event = events.find((e) => e.id === card.eventId)
    const prevMultiplier = pendingMultiplier

    setPlayingIndex(index)
    setLastPlay(null)
    let drawnCard
    try {
      // Drawing the replacement has to be a round trip — it comes off the
      // pile the whole table shares, so this client can't just compute it
      // locally without risking two players drawing the same next card.
      const result = await playSessionCard(code, user.uid, index)
      drawnCard = result.drawnCard
      setMyHand(result.hand)
    } finally {
      setPlayingIndex(null)
    }
    if (drawnCard) {
      setIncomingIndex(index)
      setTimeout(() => setIncomingIndex(null), ANIM_MS)
    }

    // Pack changed since this card was dealt — it's already been
    // discarded/redrawn above; just skip scoring it.
    if (!event) return

    const name = profile?.username || 'Guest'
    const base = { index, playedCard: card, drawnCard, name, prevMultiplier, label: event.label }
    if (event.kind === 'multiplier') {
      const eventDocId = await armMultiplier(code, {
        uid: user.uid,
        name,
        eventId: event.id,
        eventLabel: event.label,
        factor: event.factor,
      })
      offerUndo({ ...base, eventDocId, points: 0, drinkAmount: 0, summary: `×${event.factor} armed` })
    } else {
      const { drink, points } = resolveDrink(event.drink, session.modifierIds, pendingMultiplier, event.points)
      const eventDocId = await logEvent(code, {
        uid: user.uid,
        name,
        eventId: event.id,
        eventLabel: event.label,
        drink,
        points,
      })
      offerUndo({ ...base, eventDocId, points, drinkAmount: drink.amount, summary: drinkLabel(drink) })
    }
  }

  return (
    <div className="game">
      <header className="game-top">
        <div className="game-bar">
          {/* Inside Hive: Hive's button goes here and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot hidden style={{ color: 'var(--paper-card)' }} />
          <button type="button" className="icon-btn on-coral" onClick={goBack} aria-label="Back">
            <ArrowLeft size={20} strokeWidth={2.5} />
          </button>
          <h1 className="game-title">
            <PackIcon size={20} strokeWidth={2.5} aria-hidden="true" />
            <span>{pack?.name || 'Game'}</span>
          </h1>
          <button type="button" className="code-btn" onClick={copyLink} aria-label={`Copy invite link for game ${code}`}>
            {copied ? <Check size={14} strokeWidth={3} /> : <Copy size={14} strokeWidth={2.5} />}
            {copied ? 'Copied' : code}
          </button>
          <button type="button" className="icon-btn on-coral filled" onClick={() => setSheet('menu')} aria-label="Game menu">
            <Ellipsis size={20} strokeWidth={2.5} />
          </button>
        </div>
        {players.length > 0 && (
          <ol className="score-strip" aria-label="Scores">
            {players.map((p, i) => {
              const isMe = p.uid === user.uid
              const canPeek = !isMe && p.hand?.length
              return (
                <li key={p.uid}>
                  <button
                    type="button"
                    className={`score-chip ${isMe ? 'me' : ''} ${i === 0 ? 'lead' : ''}`}
                    onClick={() => canPeek && setPeekUid(p.uid)}
                    disabled={!canPeek}
                    aria-label={`${isMe ? 'You' : p.name}, ${ordinal(i + 1)}, ${p.score} points${canPeek ? '. Show their cards' : ''}`}
                  >
                    <span className="score-rank">{i + 1}</span>
                    <span className="score-name">{isMe ? 'You' : p.name}</span>
                    <span className="score-pts">{p.score}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        )}
      </header>

      <div className="game-body">
        <div className="game-main">
          {ended && (
            <div className="game-notice">
              <span>This game has ended.</span>
              <button type="button" className="ghost" onClick={handleResumeGame}>
                Resume game
              </button>
            </div>
          )}

          {pendingMultiplier > 1 && !ended && (
            <div className="flash-toast">×{pendingMultiplier} armed: your next card counts {pendingMultiplier === 2 ? 'double' : `${pendingMultiplier} times`}.</div>
          )}

          {latest && (
            <button type="button" className="ticker" onClick={() => setSheet('activity')}>
              <span className="ticker-dot" aria-hidden="true" />
              <span className="ticker-text">
                <strong>{latest.uid === user.uid ? 'You' : latest.name}</strong> played <em>{latest.eventLabel}</em>
                <span className="ticker-meta"> · {describeEntry(latest)} · {timeAgo(latest.timestamp)}</span>
              </span>
            </button>
          )}

          <section className="hand-card" aria-labelledby="hand-title">
            <div className="hand-head">
              <h2 id="hand-title">Your hand</h2>
              <span className="hint">{ended ? 'Resume the game to play' : 'Tap a card when it happens'}</span>
            </div>
            {!myHand ? (
              <Loading label="Dealing your hand..." />
            ) : (
              <>
                <HandGrid
                  hand={myHand}
                  events={events}
                  onPlay={playHandCard}
                  disabled={playingIndex !== null || ended}
                  animClassFor={(i) => (playingIndex === i ? 'playing' : incomingIndex === i ? 'incoming' : '')}
                />
                <div className="pile-line">
                  <span>
                    <span className="pile-mini" aria-hidden="true" /> {sharedStock.length} left in the deck
                  </span>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => setSheet('discard')}
                    disabled={sharedDiscard.length === 0}
                  >
                    {sharedDiscard.length} played
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="game-side">
          <section className="card">
            <h2>Scores</h2>
            <Scoreboard players={players} myUid={user.uid} onPick={setPeekUid} />
          </section>
          <section className="card">
            <h2>Latest plays</h2>
            <ActivityList entries={feed.slice(0, 8)} myUid={user.uid} />
          </section>
        </aside>
      </div>

      {lastPlay && (
        <Toast actionLabel={undoing ? 'Undoing…' : 'Undo'} onAction={handleUndo}>
          You played <b>{lastPlay.label}</b> · {lastPlay.summary}
        </Toast>
      )}

      <Sheet open={sheet === 'menu'} onClose={() => { setSheet(null); setConfirmEnd(false) }} title="Game">
        <p className="hint">
          Code <strong>{code}</strong>
          {myRank > 0 && ` · You're ${ordinal(myRank)}`}
          {expansions.length > 0 && ` · ${expansions.map((e) => e.name).join(', ')}`}
          {(session.datesPlayed || []).length > 0 && ` · ${formatPlayedDates(session.datesPlayed)}`}
        </p>

        <div className="sheet-section">
          <h3 className="sheet-label">Invite</h3>
          <button type="button" onClick={copyLink}>
            {copied ? <Check size={16} strokeWidth={2.5} /> : <Copy size={16} strokeWidth={2.25} />}
            {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          {friends.length > 0 &&
            (invitableFriends.length === 0 ? (
              <p className="hint">Everyone you&rsquo;ve added as a friend is already in this game.</p>
            ) : (
              <>
                <div className="mode-list">
                  {invitableFriends.map((f) => (
                    <label key={f.uid} className={`mode-row ${selectedInviteUids.includes(f.uid) ? 'selected' : ''}`}>
                      <input
                        type="checkbox"
                        checked={selectedInviteUids.includes(f.uid)}
                        onChange={() => toggleInviteUid(f.uid)}
                      />
                      <span className="mode-name">{f.username}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSendInvites}
                  disabled={selectedInviteUids.length === 0 || sendingInvites}
                >
                  <UserPlus size={16} strokeWidth={2.25} />
                  {sendingInvites
                    ? 'Sending...'
                    : selectedInviteUids.length > 1
                      ? `Invite ${selectedInviteUids.length} friends`
                      : 'Invite friend'}
                </button>
              </>
            ))}
          {inviteStatus && <p className="hint">{inviteStatus}</p>}
        </div>

        <div className="sheet-section">
          <h3 className="sheet-label">
            <label htmlFor="game-notes">Notes</label>
          </h3>
          <textarea
            id="game-notes"
            value={notesDraft}
            onChange={(e) => {
              setNotesDraft(e.target.value)
              setNotesState('idle')
            }}
            onBlur={handleSaveNotes}
            placeholder="Who won, what happened, anything to remember..."
            rows={3}
          />
          {notesState !== 'idle' && <p className="hint">{notesState === 'saving' ? 'Saving...' : 'Saved'}</p>}
        </div>

        <div className="sheet-section">
          {session.packId && (
            <button type="button" onClick={() => navigate(`/print/pack/${session.packId}`)}>
              <Printer size={16} strokeWidth={2.25} /> Print this pack as cards
            </button>
          )}
        </div>

        <div className="sheet-section sheet-danger">
          {ended ? (
            <button type="button" onClick={handleResumeGame}>
              <RotateCcw size={16} strokeWidth={2.25} /> Resume game
            </button>
          ) : confirmEnd ? (
            <div className="row wrap">
              <span className="hint">End it for everyone?</span>
              <button type="button" className="ghost danger" onClick={handleEndGame}>
                Yes, end game
              </button>
              <button type="button" className="ghost" onClick={() => setConfirmEnd(false)}>
                Keep playing
              </button>
            </div>
          ) : (
            <button type="button" className="ghost danger" onClick={() => setConfirmEnd(true)}>
              <Flag size={16} strokeWidth={2.25} /> End game
            </button>
          )}
        </div>
      </Sheet>

      <Sheet open={sheet === 'activity'} onClose={() => setSheet(null)} title="Latest plays">
        <ActivityList entries={feed} myUid={user.uid} />
      </Sheet>

      <Sheet open={sheet === 'discard'} onClose={() => setSheet(null)} title="Played cards">
        <p className="hint">Newest first. They go back into the deck when it runs out.</p>
        <HandGrid hand={sharedDiscard.slice().reverse()} events={events} mini />
      </Sheet>

      <Sheet open={Boolean(peekPlayer)} onClose={() => setPeekUid(null)} title={peekPlayer ? `${peekPlayer.name}'s hand` : ''}>
        {peekPlayer && (
          <>
            <p className="hint">
              {ordinal(players.indexOf(peekPlayer) + 1)} · {peekPlayer.score} pts
            </p>
            <HandGrid hand={peekPlayer.hand || []} events={events} />
          </>
        )}
      </Sheet>
    </div>
  )
}
