import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getSession, joinSession, subscribePlayers } from '../lib/session'
import { getPackOnce } from '../lib/decks'
import { resolvePackIcon } from '../lib/packIcon'
import { MODIFIERS } from '../data/modes'
import UsernameStatus from '../components/UsernameStatus'
import Loading from '../components/Loading'
import Avatar from '../components/Avatar'
import { useUsernameAvailability } from '../lib/useUsernameAvailability'

export default function JoinSession() {
  const { code } = useParams()
  const { user, profile, setUsername } = useAuth()
  const navigate = useNavigate()
  const [session, setSession] = useState(undefined) // undefined = loading, null = not found
  const [pack, setPack] = useState(null)
  const [players, setPlayers] = useState([])
  const [nameDraft, setNameDraft] = useState(profile?.username || '')
  useEffect(() => {
    if (profile?.username) setNameDraft((d) => d || profile.username)
  }, [profile?.username])
  const [wantsNameChange, setEditingName] = useState(false)
  const editingName = wantsNameChange || !profile?.username
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState(null)
  const usernameStatus = useUsernameAvailability(nameDraft, profile?.username, user?.uid)
  const PackIcon = useMemo(() => resolvePackIcon(pack), [pack])

  useEffect(() => {
    getSession(code).then(async (s) => {
      setSession(s)
      if (s?.packId) setPack(await getPackOnce(s.packId))
    })
  }, [code])

  useEffect(() => subscribePlayers(code, setPlayers), [code])

  // Already in this game: go straight to it.
  useEffect(() => {
    if (user && players.some((p) => p.uid === user.uid)) navigate(`/session/${code}`, { replace: true })
  }, [players, user, code, navigate])

  async function handleJoin() {
    setJoining(true)
    setJoinError(null)
    try {
      if (nameDraft.trim() && nameDraft.trim() !== profile?.username) {
        try {
          await setUsername(nameDraft.trim())
        } catch (err) {
          setJoinError(err.message === 'taken' ? 'That username is taken. Try another.' : 'Could not save username. Try again.')
          return
        }
      }
      await joinSession(code, { uid: user.uid, name: nameDraft.trim() || 'Guest' })
      navigate(`/session/${code}`)
    } finally {
      setJoining(false)
    }
  }

  if (session === undefined)
    return (
      <div className="page">
        <Loading label="Finding game..." />
      </div>
    )
  if (session === null) {
    return (
      <div className="page">
        <h1>Game not found</h1>
        <p>No game uses the code {code}. Codes are 6 letters and numbers; check it with whoever sent it.</p>
        <button className="primary" onClick={() => navigate('/')}>
          Back to Home
        </button>
      </div>
    )
  }

  const activeModifiers = MODIFIERS.filter((m) => session.modifierIds?.includes(m.id))
  const host = players.find((p) => p.uid === session.hostUid)
  const nameBlocked = !nameDraft.trim() || usernameStatus === 'taken' || usernameStatus === 'checking'

  return (
    <div className="page">
      <h1>Join game</h1>
      <section className="card join-card">
        <div className="join-pack">
          <span className="history-icon big" aria-hidden="true">
            <PackIcon size={26} strokeWidth={2.25} />
          </span>
          <div>
            <h2>{pack?.name || 'Game'}</h2>
            <p className="hint">
              {activeModifiers.length ? activeModifiers.map((m) => m.name).join(' + ') : 'Standard'} rules
              {host ? ` · hosted by ${host.name}` : ''}
              {session.active === false ? ' · ended' : ''}
            </p>
          </div>
        </div>

        {players.length > 0 && (
          <div className="join-players">
            <p className="sheet-label">Already playing</p>
            <ul className="join-player-list">
              {players.map((p) => (
                <li key={p.uid}>
                  <Avatar uid={p.uid} name={p.name} />
                  <span>{p.name}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="sheet-section">
          {editingName ? (
            <>
              <label className="sheet-label" htmlFor="join-name">
                Your name in this game
              </label>
              <input id="join-name" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder="Enter a username" />
              <UsernameStatus status={usernameStatus} />
            </>
          ) : (
            <p className="row between">
              <span>
                Joining as <strong>{profile?.username}</strong>
              </span>
              <button type="button" className="ghost" onClick={() => setEditingName(true)}>
                Change name
              </button>
            </p>
          )}
          {joinError && (
            <p className="hint" style={{ color: 'var(--danger)' }}>
              {joinError}
            </p>
          )}
        </div>

        <button className="primary" onClick={handleJoin} disabled={joining || nameBlocked}>
          {joining ? 'Joining...' : 'Join game'}
        </button>
      </section>
    </div>
  )
}
