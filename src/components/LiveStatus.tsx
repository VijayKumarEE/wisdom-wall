import { useEffect } from 'react'
import { subscribeToLive, useLiveStatus } from '../lib/live.ts'

function LiveStatus() {
  const live = useLiveStatus()

  useEffect(() => {
    return subscribeToLive({
      onPost: () => {},
      onReaction: () => {},
    })
  }, [])

  return (
    <span className="live-status header-live">
      <span
        className={`live-dot ${live ? 'live' : 'off'}`}
        role="status"
        aria-label={live ? 'Live' : 'Reconnecting…'}
      ></span>
      <span className={`live-text ${live ? '' : 'off'}`}>{live ? 'Live' : 'Reconnecting…'}</span>
    </span>
  )
}

export default LiveStatus