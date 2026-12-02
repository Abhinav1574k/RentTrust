import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { markAllNotificationsRead, markNotificationRead } from '../services/api';
import { formatISTDateTime } from './ApplicationStatusBadge';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

export function NotificationsPanel({
  notifications = [],
  unreadCount = 0,
  role = 'tenant',
  onUpdated,
}) {
  const [busy, setBusy] = useState(false);

  const linkPrefix = role === 'owner' ? '/owner/applications' : '/tenant/applications';
  const msgBasePath = role === 'owner' ? '/owner/messages' : '/tenant/messages';

  const getNotificationTarget = (item) => {
    if (item.event_type === 'message_new') {
      return `${msgBasePath}${item.conversation_id ? `?conversation=${item.conversation_id}` : ''}`;
    }
    return `${linkPrefix}/${item.application_id}`;
  };

  const handleMarkOne = async (notificationId) => {
    setBusy(true);
    try {
      await markNotificationRead(notificationId);
      await onUpdated?.();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAll = async () => {
    setBusy(true);
    try {
      await markAllNotificationsRead();
      await onUpdated?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#133A2E]" />
          <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
            Application &amp; Visit Notifications
          </h2>
          {unreadCount > 0 && <Badge tone="gold">{unreadCount} Unread</Badge>}
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={handleMarkAll}
            className="text-xs"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </Button>
        )}
      </div>

      <p className="mt-1.5 text-[11px] text-[#6B7773]">
        In-app activity notifications (SMTP email delivery is not configured in development).
      </p>

      {notifications.length === 0 ? (
        <p className="mt-4 text-xs text-[#5D6965]">
          No application or visit notifications yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {notifications.slice(0, 10).map((item) => (
            <li
              key={item.notification_id}
              className={`rounded-xl border p-3 transition-colors ${
                item.read
                  ? 'border-[#ECEFED] bg-[#FAF9F6]'
                  : 'border-[#C8DBD2] bg-[#E7F0EC]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <Link
                  to={getNotificationTarget(item)}
                  className="text-xs font-semibold text-[#133A2E] hover:underline"
                >
                  {item.title}
                </Link>
                {!item.read && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkOne(item.notification_id)}
                    className="text-[11px] font-medium text-[#236B62] hover:underline shrink-0 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-[#454E4B]">{item.message}</p>
              <p className="mt-1 text-[10px] text-[#7A8682]">
                {formatISTDateTime(item.created_at)} IST
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

