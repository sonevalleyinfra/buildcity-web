import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { ChatIcon, LogOutIcon, PhoneIcon } from "../../pages/vendor/ui/icons";
import { Button, Card, PageHeader } from "../../pages/vendor/ui/primitives";
import { CardTitle } from "./OverviewParts";

/**
 * The account page of a shop or a district rep: what BuildCity has on record, and whom to call. facts: [[label, value]],
 * those without a value are left out. children: cards between the two.
 */
export default function AccountTab({ facts, children, onLogout }) {
  return (
    <div className="space-y-4 md:max-w-2xl">
      <PageHeader title="Account" />
      <Card className="overflow-hidden">
        <CardTitle>On record</CardTitle>
        <dl className="mt-2 divide-y divide-slate-100 pb-1">
          {facts.filter(([, value]) => value).map(([label, value]) => (
            <div key={label} className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-[15px] sm:px-5">
              <dt className="shrink-0 text-slate-600">{label}</dt>
              <dd className="min-w-0 flex-1 break-words text-right font-medium text-navy-950">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-slate-100 px-4 py-3 text-[13px] text-slate-600 sm:px-5">Something wrong here? Call BuildCity and we&apos;ll change it.</p>
      </Card>
      {children}
      <Card className="overflow-hidden">
        <CardTitle>Talk to BuildCity</CardTitle>
        <div className="grid gap-2 p-4 sm:grid-cols-3 sm:px-5">
          {SUPPORT_PHONES.map(({ href, display }) => (
            <Button key={href} as="a" variant="secondary" href={href} aria-label={`Call ${display}`} className="tabular-nums">
              <PhoneIcon className="h-4 w-4" />
              {display}
            </Button>
          ))}
          <Button as="a" variant="secondary" href={whatsAppLink("Hello BuildCity")} target="_blank" rel="noopener noreferrer">
            <ChatIcon className="h-4 w-4" />
            WhatsApp
          </Button>
        </div>
      </Card>
      <Button variant="danger" className="w-full sm:w-auto" onClick={onLogout}>
        <LogOutIcon className="h-[18px] w-[18px]" />
        Log out
      </Button>
    </div>
  );
}
