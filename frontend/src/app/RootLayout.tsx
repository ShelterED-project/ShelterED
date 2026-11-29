import { Outlet, ScrollRestoration } from 'react-router'
import { useNavHistory } from '@/shared/lib/navHistory'
import GlobalLoader from './GlobalLoader'
import { usePageTitle } from './pageTitle'
import UpdatePrompt from './UpdatePrompt'

export default function RootLayout() {
  useNavHistory()
  usePageTitle()
  return (
    <>
      <Outlet />
      <ScrollRestoration />
      <UpdatePrompt />
      <GlobalLoader />
    </>
  )
}
