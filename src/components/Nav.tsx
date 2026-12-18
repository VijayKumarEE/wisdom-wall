import type { Route } from '../lib/routing.ts'

interface NavProps {
  route: Route
}

function Nav({ route }: NavProps) {
  const isActive = (name: Route['name']): boolean => route.name === name

  return (
    <nav className="top-nav" aria-label="Main navigation">
      <a
        href="#/"
        className={`nav-tab ${isActive('wall') ? 'active' : ''}`}
        aria-current={isActive('wall') ? 'page' : undefined}
      >
        Wall
      </a>
      <a
        href="#/spotlight"
        className={`nav-tab ${isActive('spotlight') ? 'active' : ''}`}
        aria-current={isActive('spotlight') ? 'page' : undefined}
      >
        Spotlight
      </a>
      <a
        href="#/draw"
        className={`nav-tab ${isActive('draw') ? 'active' : ''}`}
        aria-current={isActive('draw') ? 'page' : undefined}
      >
        Draw
      </a>
    </nav>
  )
}

export default Nav