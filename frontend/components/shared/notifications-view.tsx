'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader, Panel } from '@/components/shared/page-header'
import { formatDateTime } from '@/lib/format'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

export function NotificationsView() {
  const { ready, myNotifications, markNotification, markAllNotifications } = useStore()
  const router = useRouter()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  if (!ready) return null

  const unreadCount = myNotifications.filter((n) => !n.read).length
  const visible = filter === 'unread' ? myNotifications.filter((n) => !n.read) : myNotifications

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifikasi"
        description={`${unreadCount} notifikasi belum dibaca dari total ${myNotifications.length}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant={filter === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('all')}>
              Semua ({myNotifications.length})
            </Button>
            <Button variant={filter === 'unread' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('unread')}>
              Belum dibaca ({unreadCount})
            </Button>
            {unreadCount > 0 && (
              <Button variant="outline" size="sm" onClick={markAllNotifications}>
                <CheckCheck /> Tandai semua dibaca
              </Button>
            )}
          </div>
        }
      />

      <Panel bodyClassName="p-0">
        <ul className="divide-y">
          {visible.length === 0 && (
            <li className="px-5 py-12 text-center text-xs text-muted-foreground">
              <Bell className="mx-auto mb-2 size-5 text-subtle" aria-hidden />
              Tidak ada notifikasi pada filter ini.
            </li>
          )}
          {visible.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={async () => {
                  await markNotification(n.id)
                  router.push(n.href)
                }}
                className={cn(
                  'flex w-full flex-col gap-1 px-5 py-4 text-left transition-colors hover:bg-pale/70',
                  !n.read && 'bg-pale/50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    {!n.read && <span className="size-2 rounded-full bg-brand-2" aria-hidden />}
                    {n.title}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(n.ts)}</span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{n.body}</p>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}
