import type { ReactNode } from 'react'
import type { Users } from 'lucide-react'

export function EmptyState({ icon: Icon, title, text, action }: { icon: typeof Users; title: string; text: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong><p>{text}</p>{action}</div>
}
