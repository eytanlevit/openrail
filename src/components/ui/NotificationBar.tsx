'use client';

import React, { useEffect } from 'react';
import { useGameContext, Notification } from '@/context/GameContext';

const TYPE_STYLES: Record<Notification['type'], string> = {
  info: 'bg-blue-900/90 border-blue-500',
  warning: 'bg-yellow-900/90 border-yellow-500',
  success: 'bg-green-900/90 border-green-500',
  revenue: 'bg-emerald-900/90 border-emerald-400',
};

const TYPE_ICONS: Record<Notification['type'], string> = {
  info: 'ℹ️',
  warning: '⚠️',
  success: '✅',
  revenue: '💰',
};

export default function NotificationBar() {
  const { notifications, dismissNotification } = useGameContext();

  // Auto-dismiss after 5 seconds
  useEffect(() => {
    const timers = notifications.map(n =>
      setTimeout(() => dismissNotification(n.id), 5000)
    );
    return () => timers.forEach(clearTimeout);
  }, [notifications, dismissNotification]);

  if (notifications.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-80">
      {notifications.slice(-5).map((notif) => (
        <div
          key={notif.id}
          onClick={() => dismissNotification(notif.id)}
          className={`${TYPE_STYLES[notif.type]} border-l-4 rounded-r-lg px-3 py-2 text-white text-xs cursor-pointer backdrop-blur-sm animate-slide-in hover:opacity-80 transition-opacity`}
        >
          <span className="mr-1">{TYPE_ICONS[notif.type]}</span>
          {notif.message}
        </div>
      ))}
    </div>
  );
}
