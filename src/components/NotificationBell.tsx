import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications';

export const NotificationBell: React.FC<{ userId: string }> = ({ userId }) => {
  const { notifications, unreadCount, markAsRead, markAllAsRead, reload } = useNotifications(userId);
  const [open, setOpen] = useState(false);

  const handleMarkAll = async () => {
    await markAllAsRead();
    await reload();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#EBD5FF] bg-white text-[#191322] transition hover:bg-[#FBF7FF]"
      >
        <Bell className="h-4 w-4 text-[#7629D9]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#7629D9] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[#EBD5FF] bg-white shadow-hope sm:w-96">
          <div className="flex items-center justify-between border-b border-[#F3E8FF] px-4 py-3">
            <span className="text-sm font-bold text-[#191322]">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#7629D9] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 divide-y divide-[#F3E8FF] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#645A75]">No notifications yet.</div>
            ) : (
              notifications.slice(0, 15).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => !n.is_read && void markAsRead(n.id)}
                  className={`block w-full px-4 py-3 text-left transition hover:bg-[#FBF7FF] ${
                    n.is_read ? 'opacity-75' : 'bg-[#FBF7FF]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#191322]">{n.title}</p>
                    {!n.is_read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#7629D9]" />}
                  </div>
                  <p className="mt-1 text-xs text-[#645A75]">{n.message}</p>
                  <p className="mt-1 text-[10px] text-[#9A8FB0]">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
