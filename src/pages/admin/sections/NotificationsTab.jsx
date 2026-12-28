import { useEffect, useState } from "react";
import NoticeRow from "../../../components/NoticeRow";
import Choices from "../../../components/ui/Choices";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { API_BASE_URL } from "../../../config/api";
import { authFetch } from "../../../config/authFetch";
import { saveToServer } from "../../../config/saveToServer";
import { useAlert } from "../../../context/AlertContext";
import { useNotifications } from "../../../context/NotificationContext";
import { readNotice } from "../../../utils/noticeType";
import useSaveAction from "../../../utils/useSaveAction";
import { InboxIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader, SectionTitle, Spinner } from "../../vendor/ui/primitives";

const KINDS = [
  { value: "offer", label: "Offer" },
  { value: "price", label: "Price change" },
  { value: "info", label: "News" },
];
const LONGEST = { title: 60, message: 240 };
const START = { type: "offer", title: "", message: "" };
const problemsOf = ({ title, message }) => ({
  title: title.trim() ? "" : "Enter a title.",
  message: message.trim() ? "" : "Write what customers should know.",
});

/** Every message sent so far, from the server: { sent: null until loaded, failed, load } */
function useSentMessages() {
  const [sent, setSent] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/notifications/me`);
      if (!res.ok) throw new Error();
      const rows = await res.json();
      setSent(rows.filter((n) => n.isBroadcast).map((n) => ({ ...readNotice(n), id: n.id, message: n.message, timestamp: new Date(n.createdAt).getTime() })));
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
  }, []);
  return { sent, failed, load };
}

/** A message to every customer, and those sent before. say(text) shows what was done. */
export default function NotificationsTab({ say }) {
  const { showConfirm } = useAlert();
  const { sendBroadcastNotification } = useNotifications();
  const { sent, failed, load } = useSentMessages();
  const { busy, run } = useSaveAction();
  const form = useCheckedForm(START, problemsOf);
  const { type, title, message } = form.values;

  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (!good) return;
    const notice = { type: good.type, title: good.title.trim(), message: good.message.trim() };
    showConfirm({
      title: "Send to every customer?",
      message: `“${notice.title}”\n${notice.message}`,
      confirmText: "Send to everyone",
      cancelText: "Go back",
      onConfirm: async () => {
        if (!(await run("send", () => sendBroadcastNotification(notice), "Not sent"))) return;
        form.reset(START);
        say("Sent. Customers see it the next time they open BuildCity.");
        load();
      },
    });
  };
  const takeBack = (notice) =>
    showConfirm({
      title: "Take this message back?",
      message: `“${notice.title}” goes away for every customer. This can't be undone.`,
      type: "warning",
      confirmText: "Take back",
      cancelText: "Keep it",
      onConfirm: async () => {
        if (!(await run(notice.id, () => saveToServer("DELETE", `/api/v1/notifications/${notice.id}`), "Still there"))) return;
        say("Taken back.");
        load();
      },
    });

  return (
    <div>
      <PageHeader title="Send a notification" subtitle="Customers see it under the bell. It doesn't ring their phone." />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="p-4 sm:p-5">
          <form ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
            <Choices legend="What is it about?" options={KINDS} value={type} onChange={(next) => form.set("type", next)} layout="wrap" compact />
            <Field label="Title" {...form.field("title")} maxLength={LONGEST.title} autoComplete="off" placeholder="e.g. Special cement rates live today" hint={`${LONGEST.title - title.length} characters left`} />
            <Field label="Message" {...form.field("message")} rows={3} maxLength={LONGEST.message} placeholder="e.g. UltraTech and Ambuja at lower rates, delivered the same day in Varanasi." hint={`${LONGEST.message - message.length} characters left`} />
            <Button type="submit" disabled={busy !== null} className="min-h-12 w-full text-[15px] sm:w-auto sm:px-6">
              {busy === "send" ? <><Spinner /> Sending</> : "Send to every customer"}
            </Button>
          </form>
        </Card>
        <Card className="p-4 sm:p-5">
          <h2 className="mb-4 text-base font-semibold text-navy-950">How customers see it</h2>
          <NoticeRow isNew notice={{ type, title: title.trim() || "Your title", message: message.trim() || "Your message" }} />
        </Card>
      </div>

      <Card className="mt-4">
        <SectionTitle>Sent before</SectionTitle>
        {sent?.length > 0 ? (
          <ul className="divide-y divide-slate-100 px-4 pb-2 sm:px-5">
            {sent.map((notice) => (
              <li key={notice.id} className="flex flex-wrap items-start justify-end gap-x-4 gap-y-1 py-4">
                <div className="min-w-0 flex-[1_1_16rem]"><NoticeRow notice={notice} /></div>
                <Button variant="ghost" disabled={busy !== null} onClick={() => takeBack(notice)} aria-label={`Take back ${notice.title}`} className="text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                  {busy === notice.id && <Spinner />}
                  Take back
                </Button>
              </li>
            ))}
          </ul>
        ) : failed ? (
          <EmptyState icon={InboxIcon} title="Sent messages couldn't be loaded" description="Check your internet connection, then try again." action={<Button variant="secondary" onClick={load}>Try again</Button>} />
        ) : sent ? (
          <EmptyState icon={InboxIcon} title="Nothing sent yet" />
        ) : (
          <div className="space-y-3 px-4 pb-5 sm:px-5" aria-hidden="true">{[0, 1].map((n) => <div key={n} className="vd-skeleton h-14 rounded-xl" />)}</div>
        )}
      </Card>
    </div>
  );
}
