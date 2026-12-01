import MessagesBell from '@/features/messages/MessagesBell'
import { navRoutes } from '../content'

export default function BellButton() {
  return <MessagesBell to={navRoutes.messages ?? '/parent'} />
}
