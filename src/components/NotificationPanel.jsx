import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotifications } from "../context/NotificationContext";
import NoticeRow from "./NoticeRow";
import { BellIcon, CloseIcon } from "./ui/Icons";
import SlideSheet from "./ui/SlideSheet";

const LOOK = "relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100 active:bg-cement-200";

/** The bell, and the sheet with the customer's notifications: news about their orders, and BuildCity's offers */
export default function NotificationPanel({ className = LOOK }) {
  const id = useId();
  const navigate = useNavigate();
  const { notifications, markAsRead, markAllAsRead, clearAllNotifications, removeNotification, unreadCount } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  // Opening the list counts as reading it; what was new then stays marked while it is open
  const [newIds, setNewIds] = useState([]);

  const open = () => {
    setNewIds(notifications.filter((n) => !n.read).map((n) => n.id));
    setIsOpen(true);
    if (unreadCount > 0) markAllAsRead();
  };
  const follow = (notice) => {
    markAsRead(notice.id);
    if (!notice.link) return;
    setIsOpen(false);
    navigate(notice.link);
  };

  return (
    <>
      <button type="button" onClick={open} title="Notifications" aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"} className={className}>
        <BellIcon className="h-[22px] w-[22px]" />
        {unreadCount > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand-600 ring-2 ring-white" aria-hidden="true" />}
      </button>

      <SlideSheet open={isOpen} onClose={() => setIsOpen(false)} labelledBy={id}>
        <h2 id={id} className="display pr-12 text-[26px] text-navy-950">Notifications</h2>
        {notifications.length === 0 ? (
          <p className="mt-2 pb-2 text-[15px] leading-relaxed text-slate-700">Nothing yet. News about your orders and today&apos;s offers show up here.</p>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-cement-200">
              {notifications.map((notice) => (
                <li key={notice.id} className="flex items-start gap-1">
                  <button type="button" onClick={() => follow(notice)} className="min-w-0 flex-1 cursor-pointer rounded-xl py-3.5 transition-colors hover:bg-cement-50">
                    <NoticeRow notice={notice} isNew={newIds.includes(notice.id)} />
                  </button>
                  <button
                    type="button" onClick={() => removeNotification(notice.id)} aria-label={`Remove ${notice.title}`}
                    className="-mr-2 mt-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-cement-100 hover:text-navy-950"
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={clearAllNotifications} className="mt-2 min-h-11 cursor-pointer text-[15px] font-semibold text-slate-700 underline-offset-4 hover:text-navy-950 hover:underline">
              Clear all
            </button>
          </>
        )}
      </SlideSheet>
    </>
  );
}
