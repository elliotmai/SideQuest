import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import RoadScene from '../components/RoadScene'
import UsernameStatus from '../components/UsernameStatus'
import Avatar from '../components/Avatar'
import BringOldGames from '../components/BringOldGames'
import Sheet from '../components/Sheet'
import { useUsernameAvailability } from '../lib/useUsernameAvailability'
import { subscribeMySessions, subscribePlayers, getPlayers } from '../lib/session'
import { getPackOnce, subscribePacks } from '../lib/decks'
import { resolvePackIcon } from '../lib/packIcon'
import { subscribeMyInvites, dismissInvite } from '../lib/invites'
import { formatPlayedDates, ordinal } from '../lib/dates'

function winnerLine(players, myUid) {
  if (!players?.length) return ''
  const top = players[0]
  if (players.length > 1 && players[1].score === top.score) return 'Tied at the top'
  return top.uid === myUid ? 'You won' : `${top.name} won`
}

export default function Home() {
  const { user, profile, setUsername, signOut } = useAuth()
  const navigate = useNavigate()
  const [joinCode, setJoinCode] = useState('')
  const [nameDraft, setNameDraft] = useState(profile?.username || '')
  const [profileOpen, setProfileOpen] = useState(false)
  const [usernameError, setUsernameError] = useState(null)
  const [savingUsername, setSavingUsername] = useState(false)
  const [sessions, setSessions] = useState([])
  const [packs, setPacks] = useState([])
  const [packById, setPackById] = useState({})
  const [livePlayers, setLivePlayers] = useState([])
  const [results, setResults] = useState({}) // code -> players
  const [invites, setInvites] = useState([])
  const usernameStatus = useUsernameAvailability(nameDraft, profile?.username, user?.uid)

  const activeSession = sessions.find((s) => s.active !== false) || null
  const recent = sessions.filter((s) => s.active === false).slice(0, 3)

  useEffect(() => {
    if (!user) return
    return subscribeMySessions(user.uid, setSessions)
  }, [user])

  useEffect(() => {
    if (!user) return
    return subscribeMyInvites(user.uid, setInvites)
  }, [user])

  useEffect(() => subscribePacks(setPacks), [])

  useEffect(() => {
    if (!activeSession?.code) {
      setLivePlayers([])
      return
    }
    return subscribePlayers(activeSession.code, setLivePlayers)
  }, [activeSession?.code])

  const packIds = [...new Set(sessions.map((s) => s.packId).filter(Boolean))].join(',')
  useEffect(() => {
    const missing = packIds.split(',').filter((id) => id && !packById[id])
    if (missing.length === 0) return
    Promise.all(missing.map((id) => getPackOnce(id).then((p) => [id, p]))).then((pairs) =>
      setPackById((prev) => ({ ...prev, ...Object.fromEntries(pairs) })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packIds])

  const recentCodes = recent.map((s) => s.code).join(',')
  useEffect(() => {
    const missing = recentCodes.split(',').filter((c) => c && !results[c])
    if (missing.length === 0) return
    Promise.all(missing.map((c) => getPlayers(c).then((p) => [c, p]).catch(() => [c, []]))).then((pairs) =>
      setResults((prev) => ({ ...prev, ...Object.fromEntries(pairs) })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentCodes])

  function acceptInvite(invite) {
    dismissInvite(invite.id)
    navigate(`/join/${invite.code}`)
  }

  async function handleSaveUsername() {
    setUsernameError(null)
    setSavingUsername(true)
    try {
      await setUsername(nameDraft.trim())
    } catch (err) {
      setUsernameError(err.message === 'taken' ? 'That username is taken. Try another.' : 'Could not save username. Try again.')
    } finally {
      setSavingUsername(false)
    }
  }

  function handleJoin(e) {
    e.preventDefault()
    if (joinCode.length === 6) navigate(`/join/${joinCode}`)
  }

  const activePack = activeSession ? packById[activeSession.packId] : null
  const myRank = livePlayers.findIndex((p) => p.uid === user?.uid) + 1
  const me = livePlayers.find((p) => p.uid === user?.uid)
  const leader = livePlayers[0]
  const ActiveIcon = resolvePackIcon(activePack)

  return (
    <div className="page home">
      <RoadScene signText="ROUTE 66" subText="Side Quest — Next Exit" />
      <header className="home-head">
        <div className="home-head-main">
          {/* Inside Hive: Hive's button goes here and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot hidden style={{ color: 'var(--ink)' }} />
          <div>
            <h1 className="brand">Side Quest</h1>
            <p className="tagline">Turn any outing into a game.</p>
          </div>
        </div>
        <button
          type="button"
          className="avatar-btn"
          onClick={() => {
            setNameDraft(profile?.username || '')
            setProfileOpen(true)
          }}
          aria-label="Your profile"
        >
          <Avatar uid={user?.uid} name={profile?.username} />
        </button>
      </header>

      {activeSession && (
        <button type="button" className="banner dark" onClick={() => navigate(`/session/${activeSession.code}`)}>
          <span className="banner-icon">
            <ActiveIcon size={20} strokeWidth={2.25} />
          </span>
          <span className="banner-text">
            <strong>{activePack?.name || 'Your game'} is still going</strong>
            <span>
              {myRank > 0
                ? `You're ${ordinal(myRank)} · ${me?.score ?? 0} pts${leader && leader.uid !== user.uid ? ` · ${leader.name} leads` : ''}`
                : `Code ${activeSession.code}`}
            </span>
          </span>
          <span className="banner-action">Rejoin</span>
        </button>
      )}

      {invites.map((invite) => (
        <div key={invite.id} className="banner light">
          <span className="banner-icon">
            <Avatar uid={invite.fromUid} name={invite.fromName} />
          </span>
          <span className="banner-text">
            <strong>{invite.fromName} invited you</strong>
            <span>
              {invite.packName || 'A game'} · {invite.code}
            </span>
          </span>
          <button type="button" className="banner-action-btn" onClick={() => acceptInvite(invite)}>
            Join
          </button>
          <button
            type="button"
            className="ghost icon-btn"
            onClick={() => dismissInvite(invite.id)}
            aria-label={`Dismiss invite from ${invite.fromName}`}
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        </div>
      ))}

      <section className="card start-card">
        <h2 className="start-title">Start a new game</h2>
        <p className="hint">Pick a pack, set your house rules, and send your crew the link.</p>
        {packs.length > 0 && (
          <div className="pack-chips">
            {packs.map((p) => {
              const Icon = resolvePackIcon(p)
              return (
                <Link key={p.id} to={`/create?pack=${p.id}`} className="pack-chip">
                  <Icon size={15} strokeWidth={2.25} aria-hidden="true" />
                  {p.name}
                </Link>
              )
            })}
          </div>
        )}
        <button className="primary" onClick={() => navigate('/create')}>
          Choose a pack
        </button>
      </section>

      <form className="card join-row" onSubmit={handleJoin}>
        <label htmlFor="join-code" className="join-label">
          Have a code?
        </label>
        <input
          id="join-code"
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          placeholder="7F3K9Q"
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          aria-describedby="join-help"
        />
        <button type="submit" disabled={joinCode.length !== 6}>
          Join
        </button>
        <span id="join-help" className="sr-only">
          Game codes are 6 letters and numbers.
        </span>
      </form>

      {recent.length > 0 && (
        <section className="card recent-card">
          <div className="row between">
            <h2>Recent games</h2>
            <Link to="/history" className="text-link">
              All games
            </Link>
          </div>
          <ul className="recent-list">
            {recent.map((s) => (
              <li key={s.code}>
                <Link to={`/session/${s.code}`}>
                  <span className="recent-name">{packById[s.packId]?.name || 'Game'}</span>
                  <span className="recent-meta">
                    {[winnerLine(results[s.code], user.uid), formatPlayedDates(s.datesPlayed)].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet open={profileOpen} onClose={() => setProfileOpen(false)} title="Your profile">
        <div className="row profile-row">
          <Avatar uid={user?.uid} name={profile?.username} />
          <div className="profile-strip-info">
            <div className="profile-strip-name">{profile?.username || 'Guest'}</div>
            <div className="profile-strip-sub">{user?.displayName || user?.email}</div>
          </div>
        </div>
        <div className="sheet-section">
          <label className="sheet-label" htmlFor="profile-username">
            Username
          </label>
          <div className="row">
            <input
              id="profile-username"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Enter a username"
            />
            <button
              onClick={handleSaveUsername}
              disabled={
                !nameDraft.trim() ||
                nameDraft.trim() === profile?.username ||
                savingUsername ||
                usernameStatus === 'taken' ||
                usernameStatus === 'checking'
              }
            >
              {savingUsername ? 'Saving...' : 'Save'}
            </button>
          </div>
          <UsernameStatus status={usernameStatus} />
          {usernameError && (
            <p className="hint" style={{ color: 'var(--danger)' }}>
              {usernameError}
            </p>
          )}
        </div>
        {profile?.isAdmin && (
          <div className="sheet-section">
            <button type="button" onClick={() => navigate('/admin')}>
              Edit packs (admin)
            </button>
          </div>
        )}
        <div className="sheet-section">
          <BringOldGames />
        </div>
        <div className="sheet-section">
          <button type="button" className="ghost danger" onClick={signOut} style={{ alignSelf: 'flex-start' }}>
            Sign out
          </button>
        </div>
      </Sheet>
    </div>
  )
}
