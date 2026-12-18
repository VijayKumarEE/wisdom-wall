import { useState, useCallback } from 'react'
import { getProfile, setProfile } from './lib/identity.ts'
import { PROMPTS } from './prompts.ts'
import { TEAM } from './team.ts'
import { REPORT_EMAIL } from './config.ts'
import WhoAreYou from './components/WhoAreYou.tsx'
import Feed from './components/Feed.tsx'
import './App.css'

function App() {
  const [profile, setProfileState] = useState<string | null>(getProfile())
  const [switchOpen, setSwitchOpen] = useState(false)

  const handleSave = useCallback(
    (name: string) => {
      setProfile(name)
      setProfileState(name)
      setSwitchOpen(false)
    },
    [],
  )

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <h1 className="brand-title">Hard-Won Wisdom Wall</h1>
          <p className="brand-sub">Decades of experience. Share a story, learn from a few.</p>
        </div>
        {profile ? (
          <div className="header-actions">
            <span className="greeting">Hi, {profile}</span>
            <button type="button" className="switch" onClick={() => setSwitchOpen(true)}>
              Switch
            </button>
          </div>
        ) : null}
      </header>

      {switchOpen && profile ? (
        <div className="overlay" onClick={() => setSwitchOpen(false)}>
          <div className="overlay-panel" onClick={(e) => e.stopPropagation()}>
            <WhoAreYou team={TEAM} onSave={handleSave} onClose={() => setSwitchOpen(false)} />
          </div>
        </div>
      ) : null}

      <main className="wrap">
        {profile ? (
          <Feed profile={profile} prompts={PROMPTS} />
        ) : (
          <div className="intro">
            <WhoAreYou team={TEAM} onSave={handleSave} />
          </div>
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
