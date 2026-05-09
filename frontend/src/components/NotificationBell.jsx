import React, { useState, useEffect, useCallback } from 'react';
import { Bell } from 'lucide-react';
import { notificationsAPI } from '../services/api.js';

export default function NotificationBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await notificationsAPI.list({ limit: 20 });
      setItems(r.notifications || []);
      setUnread(typeof r.unreadCount === 'number' ? r.unreadCount : 0);
    } catch {
      /* offline / 401 */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const markRead = async (id) => {
    try {
      await notificationsAPI.markRead(id);
      await load();
    } catch { /* ignore */ }
  };

  return (
    <div className="bp-notif-bell-wrap">
      <button
        type="button"
        className="bp-notif-bell-btn"
        aria-label="Notifications"
        onClick={() => {
          setOpen((v) => !v);
          load();
        }}
      >
        <Bell size={18} strokeWidth={1.8} />
        {unread > 0 && <span className="bp-notif-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="bp-notif-dropdown">
          <div className="bp-notif-dropdown__head">Notifications</div>
          {items.length === 0 ? (
            <div className="bp-notif-empty">No notifications yet.</div>
          ) : (
            <ul className="bp-notif-list">
              {items.map((n) => (
                <li key={n._id} className={n.read ? 'bp-notif-item read' : 'bp-notif-item'}>
                  <div className="bp-notif-item__title">{n.title}</div>
                  {n.body && <div className="bp-notif-item__body">{n.body}</div>}
                  {!n.read && (
                    <button type="button" className="bp-notif-mark" onClick={() => markRead(n._id)}>
                      Mark read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
