import { Outlet, ScrollRestoration } from 'react-router'
import { useNavHistory } from '@/shared/lib/navHistory'
import GlobalLoader from './GlobalLoader'
import UpdatePrompt from './UpdatePrompt'

export default function RootLayout() {
  useNavHistory()
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <UpdatePrompt />
      <GlobalLoader />
    </>
  )
}
