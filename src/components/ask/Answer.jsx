import { useState } from "react";
import { Link } from "react-router-dom";
import AskedList from "./AskedList";
import { LoginLink } from "../auth/LoginLink";
import OrderRow from "../orders/OrderRow";
import useMyOrders from "../orders/useMyOrders";
import ProductGrid from "../ui/ProductGrid";
import { PhoneIcon, WhatsAppIcon } from "../ui/Icons";
import { saveToServer } from "../../config/saveToServer";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { useStorefront } from "../../context/AdminContext";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";

const MAX_ORDERS = 3;
const BUTTON = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-5 text-[15px] font-semibold transition-colors active:scale-[0.98]";
const QUIET = `${BUTTON} bg-cement-100 text-navy-950 hover:bg-cement-200`;
const isHindi = (text) => /[\u0900-\u097F]/.test(text);

export const Reply = ({ text }) => <p lang={isHindi(text) ? "hi" : undefined} className="selectable-text whitespace-pre-line text-pretty text-[17px] leading-relaxed text-navy-950">{text}</p>;

function MyOrders() {
  const { user } = useAuth();
  const { ordersState } = useOrders();
  const orders = useMyOrders();
  if (!user) return <LoginLink className={`${BUTTON} bg-brand-600 text-white hover:bg-brand-700`}>Log in to see your orders</LoginLink>;
  if (orders.length === 0) {
    if (ordersState === "loading") return <span role="status" aria-label="Loading orders" className="bc-skeleton block h-24 w-full rounded-xl" />;
    return <Link to="/orders" className={QUIET}>Open my orders</Link>;
  }
  return (
    <div>
      <ul className="divide-y divide-cement-200 border-y border-cement-200 border-t-navy-950 border-t-2">{orders.slice(0, MAX_ORDERS).map((order) => <OrderRow key={order.id} order={order} />)}</ul>
      {orders.length > MAX_ORDERS && <Link to="/orders" className={`${QUIET} mt-4`}>See all orders</Link>}
    </div>
  );
}

function Contact() {
  return (
    <div className="flex flex-wrap gap-2.5">
      <a href={whatsAppLink("Hello BuildCity, I need help.")} target="_blank" rel="noopener noreferrer" className={`${BUTTON} bg-[#128C7E] text-white hover:bg-[#0f7a6e]`}><WhatsAppIcon className="h-5 w-5" /> Chat on WhatsApp</a>
      {SUPPORT_PHONES.map((phone) => <a key={phone.href} href={phone.href} className={`${QUIET} tabular-nums`}><PhoneIcon className="h-5 w-5" /> {phone.display}</a>)}
    </div>
  );
}

const SMALL = "inline-flex min-h-9 cursor-pointer items-center text-[13px] font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-navy-950 disabled:cursor-default disabled:opacity-60";

/** Wrong, or not all right: the customer can tell us, inside the app */
function Report({ question, reply }) {
  const [step, setStep] = useState("closed"); // closed, sure, sending, sent
  const [problem, setProblem] = useState("");
  const report = async () => {
    setStep("sending");
    setProblem("");
    try {
      await saveToServer("POST", "/api/v1/assistant/report", { question, reply });
      setStep("sent");
    } catch (error) {
      setProblem(error.message);
      setStep("sure");
    }
  };
  if (step === "sent") return <p role="status" className="py-2 text-[13px] text-slate-600">Thank you. We will look at this answer.</p>;
  if (step === "closed") return <button type="button" onClick={() => setStep("sure")} className={SMALL}>Report this answer</button>;
  return (
    <div className="flex flex-wrap items-center gap-x-4 text-[13px] text-slate-600">
      <p>Send it to us to check?</p>
      <button type="button" onClick={report} disabled={step === "sending"} className={`${SMALL} font-semibold text-brand-700`}>Send</button>
      <button type="button" onClick={() => setStep("closed")} disabled={step === "sending"} className={SMALL}>Cancel</button>
      <p role="alert" className="w-full text-rose-700">{problem}</p>
    </div>
  );
}

/** What the site shows under the reply. onAsk(text): asks one of the suggested questions. */
export default function Answer({ answer, question, isLast, onAsk }) {
  const { products } = useStorefront();
  const cards = answer.products.map((id) => products.find((p) => p.id === id)).filter(Boolean);
  return (
    <div className="space-y-5">
      <AskedList answer={answer} />
      {cards.length > 0 && <ProductGrid products={cards} className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-4" />}
      {answer.show === "orders" && <div><MyOrders /></div>}
      {answer.show === "contact" && <Contact />}
      {isLast && answer.next.length > 0 && (
        <ul aria-label="Ask next" className="flex flex-wrap gap-2">
          {answer.next.map((text) => (
            <li key={text}>
              <button type="button" onClick={() => onAsk(text)} lang={isHindi(text) ? "hi" : undefined} className="min-h-11 cursor-pointer rounded-2xl bg-cement-100 px-4 py-2 text-left text-sm font-semibold leading-snug text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]">
                {text}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Report question={question} reply={answer.reply} />
    </div>
  );
}
