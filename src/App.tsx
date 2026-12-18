import { useCallback, useEffect, useState } from 'react'
import { getProfile, setProfile } from './lib/identity.ts'
import { PROMPTS } from './prompts.ts'
import { TEAM } from './team.ts'
import { REPORT_EMAIL } from './config.ts'
import { parseRoute, spotlightHash } from './lib/routing.ts'
import WhoAreYou from './components/WhoAreYou.tsx'
import Feed from './components/Feed.tsx'
import Spotlight from './components/Spotlight.tsx'
import DrawRoom from './components/DrawRoom.tsx'
import DrawLobby from './components/DrawLobby.tsx'
import HotSeat from './components/HotSeat.tsx'
import Kudos from './components/Kudos.tsx'
import Nav from './components/Nav.tsx'
import LiveStatus from './components/LiveStatus.tsx'
import './App.css'

function App() {
  const [profile, setProfileState] = useState<string | null>(getProfile())
  const [switchOpen, setSwitchOpen] = useState(false)
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  const [presenter, setPresenter] = useState(false)

  useEffect(() => {
    const handleHash = () => {
      const next = parseRoute(window.location.hash)
      setRoute(next)
      if (next.name !== 'spotlight') {
        setPresenter(false)
      }
    }
    window.addEventListener('hashchange', handleHash)
    return () => window.removeEventListener('hashchange', handleHash)
  }, [])

  const handleSave = useCallback((name: string) => {
    setProfile(name)
    setProfileState(name)
    setSwitchOpen(false)
  }, [])

  const defaultPerson = profile && TEAM.includes(profile) ? profile : TEAM[0]
  const routePerson = route.name === 'spotlight' ? route.person : null
  const spotlightPerson =
    routePerson && TEAM.includes(routePerson) ? routePerson : defaultPerson

  useEffect(() => {
    if (route.name === 'spotlight' && routePerson === null) {
      window.location.hash = spotlightHash(spotlightPerson)
    }
  }, [route.name, routePerson, spotlightPerson])

  return (
    <div className={`app ${presenter ? 'app presenter-mode' : ''}`}>
      <header className="header">
        <div className="header-top">
          <div className="brand">
            <h1 className="brand-title">Hard-Won Wisdom Wall</h1>
            <p className="brand-sub">Decades of experience. Share a story, learn from a few.</p>
          </div>
          <div className="header-actions">
            <LiveStatus />
            {profile ? (
              <>
                <span className="greeting">Hi, {profile}</span>
                <button type="button" className="switch" onClick={() => setSwitchOpen(true)}>
                  Switch
                </button>
              </>
            ) : null}
          </div>
        </div>

        {!presenter ? <Nav route={route} /> : null}
      </header>

      {switchOpen && profile ? (
        <div className="overlay" onClick={() => setSwitchOpen(false)}>
          <div className="overlay-panel" onClick={(event) => event.stopPropagation()}>
            <WhoAreYou team={TEAM} onSave={handleSave} onClose={() => setSwitchOpen(false)} />
          </div>
        </div>
      ) : null}

        <main className={`wrap ${route.name === 'draw' ? 'draw-wrap' : ''}`}>
          {route.name === 'wall' ? (
            profile ? (
              <Feed profile={profile} prompts={PROMPTS} />
            ) : (
              <div className="intro">
                <WhoAreYou team={TEAM} onSave={handleSave} />
              </div>
            )
          ) : route.name === 'spotlight' ? (
            <Spotlight
              key={spotlightPerson}
              profile={profile}
              person={spotlightPerson}
              presenter={presenter}
              onPresenterChange={setPresenter}
            />
          ) : route.name === 'hotseat' ? (
            <HotSeat key={route.room} room={route.room} name={profile ?? 'Guest'} />
          ) : route.name === 'kudos' ? (
            <Kudos key={route.person ?? 'feed'} profile={profile} person={route.person ?? null} />
          ) : route.room ? (
            <DrawRoom key={route.room} room={route.room} name={profile ?? 'Guest'} />
          ) : (
            <DrawLobby />
          )}
        </main>

      <footer className="app-footer">
        <p className="footer-kindness">Be kind. No confidential company or client details.</p>
        <a className="footer-report" href={`mailto:${REPORT_EMAIL}?subject=Wisdom%20Wall%20report`}>
          Report a post
        </a>
      </footer>
    </div>
  )
}

export default App