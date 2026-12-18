import type { Route } from '../lib/routing.ts'

interface NavProps {
  route: Route
}

function Nav({ route }: NavProps) {
  const isActive = (name: Route['name']): boolean => route.name === name

  const tabs: { name: Route['name']; href: string; label: string }[] = [
    { name: 'wall', href:'#/', label: 'Wall' },
    { name: 'spotlight', href:'#/spotlight', label: 'Spotlight' },
    { name: 'draw', href:'#/draw', label: 'Draw' },
    { name: 'hotseat', href:'#/hotseat', label: 'Hot Seat' },
    { name: 'kudos', href:'#/kudos', label: 'Kudos' },
  ]

  return (
    <nav className="top-nav" aria-label="Main navigation">
      {tabs.map((tab) => (
        <a
          key={tab.name}
          href={tab.href}
          className={`nav-tab ${isActive(tab.name) ? 'active' : ''}`}
          aria-current={isActive(tab.name) ? 'page' : undefined}
        >
          {tab.label}
        </a>
      ))}
    </nav>
  )
}

export default Nav