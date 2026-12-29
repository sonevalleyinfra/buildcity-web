import { cx } from "../../pages/vendor/ui/format";
import { PlusIcon } from "../../pages/vendor/ui/icons";
import { Button } from "../../pages/vendor/ui/primitives";
import usePageTitle from "../../utils/usePageTitle";
import Logo from "../Logo";
import MessagesOff from "./MessagesOff";
import SyncNotice from "./SyncNotice";

function Count({ count, tone, className }) {
  if (!count) return null;
  return (
    <span aria-hidden="true" className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums", tone === "amber" ? "bg-amber-300 text-amber-950" : "bg-brand-600 text-white", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * The frame of the shop's and the district rep's dashboard: a menu on the left on computers; on phones a bar on top and
 * the tabs at the bottom. tabs: [{ key, label, icon, count, tone, onlyMenu }]; tone "amber" for what needs a decision,
 * onlyMenu: not among the tabs at the bottom. The round button on top of a phone opens the tab "profile".
 * person: whose initial it shows. adds: [{ label, onClick }], the buttons under the menu. messages: from usePhoneMessages.
 */
export default function PartnerShell({ role, name, place, person, tabs, tab, onTab, adds, messages, children }) {
  const bar = tabs.filter((t) => !t.onlyMenu);
  usePageTitle(`${tabs.find((t) => t.key === tab).label}, ${name}`);
  const props = (t) => ({ type: "button", onClick: () => onTab(t.key), "aria-current": t.key === tab ? "page" : undefined, "aria-label": t.count ? `${t.label}, ${t.count}` : undefined });

  return (
    <div data-vendor-app className="min-h-dvh bg-slate-50 text-navy-950">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 shrink-0 items-center gap-2 px-5">
          <Logo size="sm" hideSubtitle />
          <span className="rounded-md bg-cement-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">{role}</span>
        </div>
        <div className="px-5 pb-4 pt-1">
          <p className="break-words text-[15px] font-semibold leading-snug">{name}</p>
          <p className="mt-0.5 text-[13px] text-slate-600">{place}</p>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {tabs.map((t) => {
            const active = t.key === tab;
            const Icon = t.icon;
            return (
              <button key={t.key} {...props(t)} className={cx("flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors", active ? "bg-navy-950 text-white" : "text-slate-700 hover:bg-cement-100 hover:text-navy-950")}>
                <Icon className={cx("h-5 w-5 shrink-0", active ? "text-white" : "text-slate-500")} />
                <span className="flex-1 text-left">{t.label}</span>
                <Count count={t.count} tone={t.tone} />
              </button>
            );
          })}
        </nav>
        <div className="space-y-2 p-3">
          {adds.map((add, i) => (
            <Button key={add.label} variant={i === 0 ? "primary" : "secondary"} className="w-full" onClick={add.onClick}>
              <PlusIcon className="h-4 w-4" strokeWidth={2.25} />
              {add.label}
            </Button>
          ))}
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="flex h-14 items-center gap-2.5 px-4">
          <Logo size="sm" iconOnly />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[15px] font-semibold">{name}</p>
            <p className="truncate text-[13px] text-slate-600">{place}</p>
          </div>
          <button
            type="button" onClick={() => onTab("profile")} aria-label="Account" aria-current={tab === "profile" ? "page" : undefined}
            className={cx("-mr-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[15px] font-semibold transition-colors", tab === "profile" ? "bg-navy-950 text-white" : "bg-cement-100 text-navy-950 hover:bg-cement-200")}
          >
            {(person || name).trim().charAt(0).toUpperCase()}
          </button>
        </div>
      </header>

      <main className="md:pl-64">
        <div key={tab} className="vd-page mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 md:pb-12 md:pt-8 lg:px-8"><MessagesOff {...messages} /><SyncNotice />{children}</div>
      </main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="mx-auto grid h-16 max-w-lg grid-cols-4">
          {bar.map((t) => {
            const active = t.key === tab;
            const Icon = t.icon;
            return (
              <button key={t.key} {...props(t)} className={cx("relative flex cursor-pointer touch-manipulation select-none flex-col items-center justify-center gap-1 text-xs", active ? "font-semibold text-brand-700" : "font-medium text-slate-600")}>
                <span aria-hidden="true" className={cx("absolute top-0 h-0.5 w-8 rounded-b-full bg-brand-500 transition-opacity duration-200", active ? "opacity-100" : "opacity-0")} />
                <span className="relative">
                  <Icon className={cx("h-[22px] w-[22px] transition-colors", active ? "text-brand-600" : "text-slate-500")} strokeWidth={active ? 2.1 : 1.8} />
                  <Count count={t.count} tone={t.tone} className="absolute -top-2 left-3.5 ring-2 ring-white" />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
