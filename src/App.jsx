import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Home as HomeIcon, Dices, Layers, NotebookText, Users } from 'lucide-react'
import { AuthProvider, useAuth } from './context/AuthContext'
import Home from './pages/Home'
import SignIn from './pages/SignIn'
import CreateSession from './pages/CreateSession'
import JoinSession from './pages/JoinSession'
import SessionView from './pages/SessionView'
import Friends from './pages/Friends'
import History from './pages/History'
import Admin from './pages/Admin'
import Print from './pages/Print'
import RoadBackdrop from './components/RoadBackdrop'
import Loading from './components/Loading'
import Footer from './components/Footer'
import { subscribeMySessions } from './lib/session'
import './App.css'

function Shell({ children }) {
  const { loading, user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [liveCode, setLiveCode] = useState(null)

  // The middle tab opens the game you're in, when you're in one.
  useEffect(() => {
    if (!user) {
      setLiveCode(null)
      return
    }
    return subscribeMySessions(user.uid, (sessions) => {
      setLiveCode(sessions.find((s) => s.active !== false)?.code || null)
    })
  }, [user])

  // Prefer the actual previous page (browser back); only fall back to Home
  // when there's no in-app history to go back to (e.g. a shared link opened
  // straight into a session).
  function goBack() {
    if (window.history.state?.idx > 0) {
      navigate(-1)
    } else {
      navigate('/')
    }
  }
  if (loading) {
    return (
      <div className="page">
        <h1 className="brand">Side Quest</h1>
        <Loading label="Getting things ready..." />
      </div>
    )
  }
  if (!user) {
    return <SignIn />
  }
  const path = location.pathname
  const isPrint = path.startsWith('/print')
  const isGame = path.startsWith('/session/')
  const isTabRoot = ['/', '/create', '/history', '/friends'].includes(path)
  const gameTo = liveCode ? `/session/${liveCode}` : '/create'

  return (
    <>
      {/* Home has its own header and the game screen has its own bar. */}
      {path !== '/' && !isGame && (
        <nav className={`topnav${isTabRoot ? ' topnav-tabroot' : ''}`}>
          {/* Inside Hive: Hive's button goes here and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot hidden style={{ color: 'var(--paper-card)' }} />
          {!isTabRoot && (
            <button type="button" onClick={goBack} className="topnav-home-link">
              &larr; Back
            </button>
          )}
          <Link to="/" className="topnav-brand">
            Side Quest
          </Link>
        </nav>
      )}
      {children}
      {!isPrint && <Footer />}
      {!isPrint && (
        <nav className="bottom-nav no-print">
          {/* Inside Hive: Hive's button is the first tab and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot="tab" hidden className="bottom-nav-item" />
          <Link to="/" className={`bottom-nav-item ${path === '/' ? 'active' : ''}`}>
            <HomeIcon className="bottom-nav-icon" size={19} strokeWidth={2.25} />
            <span>Home</span>
          </Link>
          <Link
            to={gameTo}
            className={`bottom-nav-item ${isGame || (!liveCode && path.startsWith('/create')) ? 'active' : ''}`}
          >
            {liveCode ? (
              <Layers className="bottom-nav-icon" size={19} strokeWidth={2.25} />
            ) : (
              <Dices className="bottom-nav-icon" size={19} strokeWidth={2.25} />
            )}
            <span>{liveCode ? 'Game' : 'Play'}</span>
          </Link>
          <Link
            to="/history"
            className={`bottom-nav-item ${path.startsWith('/history') ? 'active' : ''}`}
          >
            <NotebookText className="bottom-nav-icon" size={19} strokeWidth={2.25} />
            <span>History</span>
          </Link>
          <Link
            to="/friends"
            className={`bottom-nav-item ${path.startsWith('/friends') ? 'active' : ''}`}
          >
            <Users className="bottom-nav-icon" size={19} strokeWidth={2.25} />
            <span>Friends</span>
          </Link>
        </nav>
      )}
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <RoadBackdrop />
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/create" element={<CreateSession />} />
            <Route path="/join/:code" element={<JoinSession />} />
            <Route path="/session/:code" element={<SessionView />} />
            <Route path="/friends" element={<Friends />} />
            <Route path="/history" element={<History />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/print/:kind/:id" element={<Print />} />
          </Routes>
        </Shell>
      </BrowserRouter>
    </AuthProvider>
  )
}
