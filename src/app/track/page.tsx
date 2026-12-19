import { Suspense } from 'react'
import { TrackPage } from '../../features/tracking/TrackPage'

// Reads ?number= on the server too, so a tracking link renders with the form already filled (the phone stays in #phone=)
export const dynamic = 'force-dynamic'

export default function Track() {
  return (
    <Suspense>
      <TrackPage />
    </Suspense>
  )
}
