import { redirect } from 'next/navigation'
import { APP_SEGMENTS, segmentOf } from '../../../src/lib/appRouteNames'

// /app and the address of each screen are built ahead of time. Anything else is sent back to /app.
// The page draws nothing itself: the app is in the layout above and reads the screen from the address.
export function generateStaticParams() {
  return [{ view: [] as string[] }, ...APP_SEGMENTS.map((s) => ({ view: [s] }))]
}

export default async function AppPage({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params
  if (view.length > 0 && segmentOf(`/app/${view.join('/')}`) === null) redirect('/app')
  return null
}
