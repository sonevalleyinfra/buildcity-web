import { useLayoutEffect, useRef, useState } from "react";
import Logo from "../../components/Logo";
import MessagesOff from "../../components/staff/MessagesOff";
import SyncNotice from "../../components/staff/SyncNotice";
import { CloseIcon, LogOutIcon, MenuIcon } from "../../components/ui/Icons";
import useBackCloses from "../../components/ui/useBackCloses";
import usePageTitle from "../../utils/usePageTitle";
import { ADMIN_ITEMS, ADMIN_NAV } from "./adminTabs";

function Badge({ count, tone }) {
  if (!count) return null;
  return (
    <span
      className={`ml-auto inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums ${
        tone === "amber" ? "bg-amber-100 text-amber-800" : tone === "brand" ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"
      }`}
    >
      {count > 999 ? "999+" : count}
    </span>
  );
}

function NavList({ tab, onSelect, badges }) {
  return (
    <nav aria-label="Admin sections" className="space-y-5">
      {ADMIN_NAV.map((g) => (
        <div key={g.group || "top"}>
          {g.group && <p className="mb-1.5 px-3 text-[13px] text-slate-500">{g.group}</p>}
          <ul className="space-y-0.5">
            {g.items.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              const b = badges?.[id];
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onSelect(id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors lg:h-10 lg:text-sm ${
                      active ? "bg-navy-950 text-white" : "text-slate-700 hover:bg-cement-100 hover:text-navy-950"
                    }`}
                  >
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-slate-500"}`} strokeWidth={1.8} />
                    <span className="truncate">{label}</span>
                    {b && <Badge count={b.count} tone={b.tone} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserFooter({ user, onLogout }) {
  const name = user?.name || "Admin";
  return (
    <div className="flex items-center gap-3 border-t border-slate-100 p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-950 text-sm font-semibold text-white">
        {name.trim()[0]?.toUpperCase() || "A"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-navy-950">{name}</p>
        <p className="text-xs text-slate-500">Super admin</p>
      </div>
      <button
        type="button"
        onClick={onLogout}
        aria-label="Logout"
        title="Log out"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700"
      >
        <LogOutIcon className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

function Menu({ tab, onSelect, badges, user, onLogout, onClose }) {
  const ref = useRef(null);
  useBackCloses(true, onClose);
  // The browser's own dialog keeps the focus inside and closes with Escape
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref} data-storefront aria-label="Admin menu" onClick={(e) => e.target === ref.current && onClose()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="bc-drawer-in m-0 h-dvh max-h-none w-[min(20rem,86vw)] max-w-none flex-col bg-white p-0 shadow-2xl outline-none backdrop:bg-slate-950/50 open:flex"
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <Logo size="sm" hideSubtitle />
        <button type="button" onClick={onClose} aria-label="Close menu" className="-mr-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-slate-600 hover:bg-cement-100">
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-2"><NavList tab={tab} onSelect={onSelect} badges={badges} /></div>
      <div className="pb-[env(safe-area-inset-bottom)]"><UserFooter user={user} onLogout={onLogout} /></div>
    </dialog>
  );
}

// The admin's frame: a menu on the left on computers, a bar with a menu button on phones and tablets. messages: from usePhoneMessages.
export default function AdminShell({ tab, onTabChange, user, onLogout, badges, messages, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const current = ADMIN_ITEMS.find((i) => i.id === tab) || ADMIN_ITEMS[0];
  usePageTitle(`${current.label}, admin`);

  const select = (id) => {
    onTabChange(id);
    closeMenu();
  };
  const attention = ["orders", "listings", "vendors"].reduce((sum, id) => sum + (badges[id]?.count || 0), 0);

  return (
    <div data-storefront className="min-h-dvh bg-slate-50 text-navy-950 font-sans">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 shrink-0 items-center gap-2 px-5">
          <Logo size="sm" hideSubtitle />
          <span className="rounded-md bg-cement-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">Admin</span>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4 pt-1">
          <NavList tab={tab} onSelect={select} badges={badges} />
        </div>
        <UserFooter user={user} onLogout={onLogout} />
      </aside>

      {/* Phone / tablet top bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center gap-2 px-2 sm:px-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-navy-950 hover:bg-cement-100"
          >
            <MenuIcon className="h-5 w-5" />
            {attention > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden="true" />}
          </button>
          <Logo size="sm" hideSubtitle />
          <span className="rounded-md bg-cement-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">Admin</span>
        </div>
      </header>

      {menuOpen && <Menu tab={tab} onSelect={select} badges={badges} user={user} onLogout={onLogout} onClose={closeMenu} />}

      <main className="lg:pl-64">
        <div key={tab} className="bc-fade-in mx-auto w-full max-w-7xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6 lg:px-8">
          <MessagesOff {...messages} />
          <SyncNotice />
          {children}
        </div>
      </main>
    </div>
  );
}

