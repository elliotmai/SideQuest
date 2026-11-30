import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  findUserByUsername,
  addFriend,
  removeFriend,
  getUsersByIds,
  createGroup,
  updateGroupMembers,
  deleteGroup,
  subscribeMyGroups,
} from '../lib/friends'
import Avatar from '../components/Avatar'

function FriendCheckboxList({ friends, selected, onToggle }) {
  if (friends.length === 0) {
    return <p className="hint">Add a friend first, then you can put them in a group.</p>
  }
  return (
    <div className="mode-list">
      {friends.map((f) => (
        <label key={f.uid} className={`mode-row ${selected.includes(f.uid) ? 'selected' : ''}`}>
          <input type="checkbox" checked={selected.includes(f.uid)} onChange={() => onToggle(f.uid)} />
          <span className="mode-name">{f.username}</span>
        </label>
      ))}
    </div>
  )
}

function GroupCard({ group, friends, ownerUid, onUpdateMembers, onDelete, onQuickStart }) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [selected, setSelected] = useState(group.members.filter((id) => id !== ownerUid))

  function toggle(uid) {
    setSelected((ids) => (ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid]))
  }

  const members = friends.filter((f) => group.members.includes(f.uid))

  return (
    <section className="card group-card">
      <div className="group-head">
        <div className="group-title">
          <h2>{group.name}</h2>
          <p className="hint">
            {members.length ? `You, ${members.map((m) => m.username).join(', ')}` : 'Just you so far'}
          </p>
        </div>
        <div className="avatar-stack" aria-hidden="true">
          {members.slice(0, 4).map((m) => (
            <Avatar key={m.uid} uid={m.uid} name={m.username} />
          ))}
        </div>
      </div>

      {editing ? (
        <>
          <FriendCheckboxList friends={friends} selected={selected} onToggle={toggle} />
          <div className="row">
            <button
              onClick={() => {
                onUpdateMembers(group.id, selected)
                setEditing(false)
              }}
            >
              Save members
            </button>
            <button className="ghost" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className="row group-actions">
          <button onClick={onQuickStart}>Start a game with them</button>
          <button className="ghost" onClick={() => setEditing(true)}>
            Edit members
          </button>
          <span className="history-delete">
            {confirmDelete ? (
              <>
                <button className="ghost danger" onClick={() => onDelete(group.id)}>
                  Delete group
                </button>
                <button className="ghost" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="ghost danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </span>
        </div>
      )}
    </section>
  )
}

export default function Friends() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [searchName, setSearchName] = useState('')
  const [status, setStatus] = useState(null) // { tone, text }
  const [groups, setGroups] = useState([])
  const [friends, setFriends] = useState([])
  const [showNewGroup, setShowNewGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupMembers, setNewGroupMembers] = useState([])
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [confirmRemoveUid, setConfirmRemoveUid] = useState(null)

  useEffect(() => {
    if (!user) return
    return subscribeMyGroups(user.uid, setGroups)
  }, [user])

  useEffect(() => {
    getUsersByIds(profile?.friends || []).then(setFriends)
  }, [profile?.friends])

  async function handleAddFriend(e) {
    e.preventDefault()
    if (!searchName.trim()) return
    setStatus({ tone: 'muted', text: 'Searching...' })
    try {
      const found = await findUserByUsername(searchName.trim())
      if (!found) {
        setStatus({ tone: 'error', text: `No one is called "${searchName.trim()}". Usernames are exact, so check the spelling.` })
        return
      }
      if (found.uid === user.uid) {
        setStatus({ tone: 'muted', text: "That's your own username." })
        return
      }
      await addFriend(user.uid, found.uid)
      setStatus({ tone: 'ok', text: `Added ${found.username}.` })
      setSearchName('')
    } catch (err) {
      console.error('Failed to add friend', err)
      setStatus({ tone: 'error', text: 'Something went wrong. Try again.' })
    }
  }

  async function handleRemove(uid) {
    await removeFriend(user.uid, uid)
    setConfirmRemoveUid(null)
  }

  function toggleNewGroupMember(uid) {
    setNewGroupMembers((ids) => (ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid]))
  }

  async function handleCreateGroup() {
    if (!newGroupName.trim()) return
    setCreatingGroup(true)
    try {
      await createGroup(user.uid, newGroupName.trim(), newGroupMembers)
      setNewGroupName('')
      setNewGroupMembers([])
      setShowNewGroup(false)
    } finally {
      setCreatingGroup(false)
    }
  }

  return (
    <div className="page">
      <h1>Friends &amp; groups</h1>

      <section className="section-stack" aria-labelledby="groups-title">
        <div className="section-head">
          <h2 id="groups-title">Groups</h2>
          {!showNewGroup && (
            <button className="ghost on-backdrop" onClick={() => setShowNewGroup(true)}>
              New group
            </button>
          )}
        </div>

        {showNewGroup && (
          <section className="card">
            <h2>New group</h2>
            <div className="field-stack">
              <label className="sheet-label" htmlFor="group-name">
                Name
              </label>
              <input
                id="group-name"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Beach Crew"
                autoFocus
              />
            </div>
            <p className="sheet-label">Who&rsquo;s in it</p>
            <FriendCheckboxList friends={friends} selected={newGroupMembers} onToggle={toggleNewGroupMember} />
            <div className="row">
              <button className="primary" onClick={handleCreateGroup} disabled={!newGroupName.trim() || creatingGroup}>
                {creatingGroup ? 'Creating...' : 'Create group'}
              </button>
              <button className="ghost" onClick={() => setShowNewGroup(false)}>
                Cancel
              </button>
            </div>
            {!newGroupName.trim() && <p className="hint">Give the group a name to create it.</p>}
          </section>
        )}

        {groups.length === 0 && !showNewGroup && (
          <section className="card">
            <p className="hint">
              Save the people you play with most, then start a game with all of them in one tap.
            </p>
          </section>
        )}

        {groups.map((g) => (
          <GroupCard
            key={g.id}
            group={g}
            friends={friends}
            ownerUid={user.uid}
            onUpdateMembers={(groupId, memberUids) => updateGroupMembers(groupId, user.uid, memberUids)}
            onDelete={deleteGroup}
            onQuickStart={() => navigate(`/create?group=${g.id}`)}
          />
        ))}
      </section>

      <section className="section-stack" aria-labelledby="friends-title">
        <div className="section-head">
          <h2 id="friends-title">Friends</h2>
          <span className="section-count">{friends.length}</span>
        </div>
        <section className="card">
          <form className="row" onSubmit={handleAddFriend}>
            <label className="sr-only" htmlFor="friend-search">
              Friend&rsquo;s username
            </label>
            <input
              id="friend-search"
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              placeholder="Add by username"
              autoComplete="off"
            />
            <button type="submit" disabled={!searchName.trim()}>
              Add
            </button>
          </form>
          {status && <p className={`hint status-${status.tone}`}>{status.text}</p>}

          {friends.length === 0 ? (
            <p className="hint">No friends yet. Ask for their username: it&rsquo;s under their picture on Home.</p>
          ) : (
            <ul className="friend-list">
              {friends.map((f) => (
                <li key={f.uid}>
                  <Avatar uid={f.uid} name={f.username} />
                  <span className="friend-name">{f.username}</span>
                  {confirmRemoveUid === f.uid ? (
                    <>
                      <button className="ghost danger" onClick={() => handleRemove(f.uid)}>
                        Remove
                      </button>
                      <button className="ghost" onClick={() => setConfirmRemoveUid(null)}>
                        Keep
                      </button>
                    </>
                  ) : (
                    <button className="ghost" onClick={() => setConfirmRemoveUid(f.uid)} aria-label={`Remove ${f.username}`}>
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>
    </div>
  )
}
