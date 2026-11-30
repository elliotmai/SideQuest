import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { subscribeMySessions, updateSessionNotes, deleteSession, getPlayers } from '../lib/session'
import { getPackOnce } from '../lib/decks'
import { resolvePackIcon } from '../lib/packIcon'
import { formatPlayedDates, ordinal } from '../lib/dates'
import Loading from '../components/Loading'

function resultLine(players, myUid) {
  if (!players?.length) return null
  const top = players[0]
  const tied = players.length > 1 && players[1].score === top.score
  const myPlace = players.findIndex((p) => p.uid === myUid) + 1
  const lead = tied ? 'Tied at the top' : top.uid === myUid ? `You won with ${top.score} pts` : `${top.name} won with ${top.score} pts`
  const mine = !tied && top.uid === myUid ? '' : myPlace > 0 ? ` · you were ${ordinal(myPlace)} of ${players.length}` : ''
  return lead + mine
}

export default function History() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [sessions, setSessions] = useState(undefined)
  const [packs, setPacks] = useState({}) // packId -> pack
  const [results, setResults] = useState({}) // code -> players
  const [editingCode, setEditingCode] = useState(null)
  const [noteDraft, setNoteDraft] = useState('')
  const [savingNotes, setSavingNotes] = useState(false)
  const [confirmDeleteCode, setConfirmDeleteCode] = useState(null)
  const [deletingCode, setDeletingCode] = useState(null)

  useEffect(() => {
    if (!user) return
    return subscribeMySessions(user.uid, setSessions)
  }, [user])

  useEffect(() => {
    if (!sessions) return
    const missing = [...new Set(sessions.map((s) => s.packId))].filter((id) => id && !packs[id])
    if (missing.length > 0) {
      Promise.all(missing.map((id) => getPackOnce(id).then((p) => [id, p]))).then((pairs) => {
        setPacks((prev) => ({ ...prev, ...Object.fromEntries(pairs) }))
      })
    }
    const unscored = sessions.map((s) => s.code).filter((c) => !results[c])
    if (unscored.length > 0) {
      Promise.all(unscored.map((c) => getPlayers(c).then((p) => [c, p]).catch(() => [c, []]))).then((pairs) =>
        setResults((prev) => ({ ...prev, ...Object.fromEntries(pairs) })),
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions])

  function startEditingNotes(s) {
    setEditingCode(s.code)
    setNoteDraft(s.notes || '')
  }

  async function saveNotes(code) {
    setSavingNotes(true)
    try {
      await updateSessionNotes(code, noteDraft)
      setEditingCode(null)
    } finally {
      setSavingNotes(false)
    }
  }

  async function handleDelete(code) {
    setDeletingCode(code)
    try {
      await deleteSession(code)
      setConfirmDeleteCode(null)
    } finally {
      setDeletingCode(null)
    }
  }

  return (
    <div className="page">
      <h1>Game history</h1>

      {sessions === undefined && <Loading label="Loading your games..." />}
      {sessions?.length === 0 && (
        <section className="card empty-card">
          <h2>No games yet</h2>
          <p className="hint">Games you start or join show up here, with who won and any notes.</p>
          <button className="primary" onClick={() => navigate('/create')}>
            Start a game
          </button>
        </section>
      )}

      {sessions?.map((s) => {
        const pack = packs[s.packId]
        const Icon = resolvePackIcon(pack)
        const ended = s.active === false
        const result = resultLine(results[s.code], user.uid)
        return (
          <section key={s.code} className="card history-card">
            <div className="history-head">
              <span className="history-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2.25} />
              </span>
              <div className="history-title">
                <h2>{pack?.name || 'Game'}</h2>
                <p className="hint">
                  {formatPlayedDates(s.datesPlayed)} · {s.code}
                </p>
              </div>
              <span className={`status-pill ${ended ? 'ended' : 'active'}`}>{ended ? 'Ended' : 'Live'}</span>
            </div>

            {result && <p className="history-result">{result}</p>}

            {editingCode === s.code ? (
              <>
                <label className="sr-only" htmlFor={`notes-${s.code}`}>
                  Notes
                </label>
                <textarea
                  id={`notes-${s.code}`}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Who won, what happened, anything to remember..."
                  rows={3}
                  autoFocus
                />
                <div className="row">
                  <button onClick={() => saveNotes(s.code)} disabled={savingNotes}>
                    {savingNotes ? 'Saving...' : 'Save notes'}
                  </button>
                  <button className="ghost" onClick={() => setEditingCode(null)} disabled={savingNotes}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              s.notes && <p className="history-notes">&ldquo;{s.notes}&rdquo;</p>
            )}

            <div className="row history-actions">
              <button onClick={() => navigate(`/session/${s.code}`)}>{ended ? 'Open' : 'Rejoin'}</button>
              {editingCode !== s.code && (
                <button className="ghost" onClick={() => startEditingNotes(s)}>
                  {s.notes ? 'Edit notes' : 'Add notes'}
                </button>
              )}
              {s.hostUid === user.uid && (
                <span className="history-delete">
                  {confirmDeleteCode === s.code ? (
                    <>
                      <button
                        className="ghost danger"
                        onClick={() => handleDelete(s.code)}
                        disabled={deletingCode === s.code}
                      >
                        {deletingCode === s.code ? 'Deleting...' : 'Delete for everyone'}
                      </button>
                      <button className="ghost" onClick={() => setConfirmDeleteCode(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button className="ghost danger" onClick={() => setConfirmDeleteCode(s.code)}>
                      Delete
                    </button>
                  )}
                </span>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
