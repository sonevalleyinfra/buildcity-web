import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useNavigationType, useSearchParams } from "react-router-dom";
import Navbar from "../../components/Navbar";
import Answer, { Reply } from "../../components/ask/Answer";
import Composer from "../../components/ask/Composer";
import ListSlip from "../../components/ask/ListSlip";
import PhotoButtons from "../../components/ask/PhotoButtons";
import { handOverPhoto, waitingPhoto } from "../../components/ask/photo";
import useAsk from "../../components/ask/useAsk";
import { LoginLink } from "../../components/auth/LoginLink";
import CatalogRetry from "../../components/CatalogRetry";
import EmptyState from "../../components/ui/EmptyState";
import { ChatIcon, ChevronRightIcon, PhoneIcon, WhatsAppIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import useWide from "../../components/ui/useWide";
import { SUPPORT_PHONES, whatsAppLink } from "../../config/support";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { HINDI } from "../../data/hindiWords";
import usePageTitle from "../../utils/usePageTitle";

const EXAMPLES = [
  { text: "15 by 20 feet ki chhat mein kitna saman lagega?" },
  { text: "50 bori cement, 2 quintal 12 mm sariya aur 1 trolley balu" },
  { text: "प्लास्टर के लिए कौन सा सीमेंट अच्छा है?", lang: "hi" },
  { text: "Which cement is the cheapest today?" },
];
const STILL_MS = 9000;

function Waiting({ hasPhoto }) {
  const [isLong, setIsLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), STILL_MS);
    return () => clearTimeout(timer);
  }, []);
  const text = hasPhoto ? (isLong ? "Still reading. A long list can take a minute." : "Reading your list") : isLong ? "Still working on it" : "Looking at today's prices";
  return (
    <div className="bc-fade-in">
      <p className="text-[15px] font-medium text-slate-600">{text}</p>
      <div aria-hidden="true" className="mt-4 space-y-4">
        {["w-11/12", "w-4/5", "w-3/5"].map((width) => <span key={width} className={`bc-skeleton block h-4 rounded ${width}`} />)}
      </div>
    </div>
  );
}

// Kept as they are while something is being written below them
const Exchange = memo(function Exchange({ question, answer, isLast, opensHere, asking, problem, onAsk, onAgain }) {
  const place = useRef(null);
  useEffect(() => {
    if (opensHere) place.current.scrollIntoView({ block: "start", behavior: "instant" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The question goes to the top of the page and the answer opens under it
  useEffect(() => {
    if (isLast && asking) place.current.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [isLast, asking]);
  return (
    <section ref={place} className={`scroll-mt-20 lg:scroll-mt-24 ${isLast ? "min-h-[calc(100dvh-16rem)]" : ""}`}>
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-navy-950 p-1.5 text-white">
          {question.preview && <img src={question.preview} alt="Your photo" className="max-h-72 w-auto rounded-[1.1rem]" />}
          {question.photo && !question.preview && <p className="px-3 pt-1.5 text-sm text-slate-300">Photo of a list</p>}
          {question.text ? <h2 className="selectable-text whitespace-pre-line break-words px-3 py-1.5 text-base leading-snug">{question.text}</h2> : <h2 className="sr-only">Your photo</h2>}
        </div>
      </div>
      <div className="mt-6 space-y-5">
        <div role={isLast ? "status" : undefined}>
          {asking && <Waiting hasPhoto={Boolean(question.photo)} />}
          {answer?.reply && <Reply text={answer.reply} />}
        </div>
        {answer && <Answer answer={answer} question={question.text} isLast={isLast} onAsk={onAsk} />}
        {problem && (
          <div role="alert" className="rounded-2xl bg-cement-50 px-4 py-4">
            <p className="text-[15px] leading-snug text-navy-950">{problem.text}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {problem.login && <LoginLink className="inline-flex h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700">Log in</LoginLink>}
              <button type="button" onClick={onAgain} className="h-11 cursor-pointer rounded-xl bg-white px-5 text-sm font-semibold text-navy-950 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-cement-100">Try again</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
});

function NotOpen() {
  return (
    <EmptyState icon={ChatIcon} title="This isn't open yet" description="Soon you can ask here and send a photo of your list. Until then we are happy to help you ourselves.">
      <div className="mt-6 flex flex-col gap-2.5">
        <a href={whatsAppLink("Hello BuildCity, here is my list:")} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-[#128C7E] px-6 text-[15px] font-semibold text-white"><WhatsAppIcon className="h-5 w-5" /> Send your list on WhatsApp</a>
        {SUPPORT_PHONES.map((phone) => (
          <a key={phone.href} href={phone.href} className="inline-flex h-12 items-center justify-center gap-2.5 rounded-xl bg-cement-100 px-6 text-[15px] font-semibold text-navy-950 tabular-nums"><PhoneIcon className="h-5 w-5" /> Call {phone.display}</a>
        ))}
      </div>
    </EmptyState>
  );
}

const Title = ({ className = "" }) => (
  <div className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 ${className}`}>
    <h1 className="display text-[32px] text-navy-950 lg:text-[52px]">Ask BuildCity</h1>
    <p lang="hi" className="hindi text-[25px] leading-tight text-brand-600 lg:text-[38px]">{HINDI.ask}</p>
  </div>
);

export default function Ask() {
  const { assistantOpen, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const [params, setParams] = useSearchParams();
  const wide = useWide();
  const { turns, asking, problem, ask, again, stop, startOver } = useAsk();
  // Coming back to an earlier conversation opens its latest answer; Back returns to where the visitor was
  const navigationType = useNavigationType();
  const [opensAtEnd] = useState(turns.length > 0 && navigationType !== "POP");
  // The writing box starts with words from the search page, a photo from the home page, or a question that was stopped
  const [draft, setDraft] = useState(() => ({ key: 0, text: params.get("q") || "" }));
  const [photo, setPhoto] = useState(waitingPhoto);
  usePageTitle("Ask BuildCity");
  // Both are in the box now; coming back to this page must not put them there again
  useEffect(() => {
    handOverPhoto(null);
    if (params.has("q")) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const askText = useCallback((text) => ask({ text }), [ask]);
  const send = (text) => {
    setDraft((now) => ({ ...now, text: "" }));
    setPhoto(null);
    ask({ text, photo });
  };
  const takeBack = () => {
    const question = stop();
    setDraft((now) => ({ key: now.key + 1, text: question?.text || "" }));
    setPhoto(question?.photo || null);
  };

  const started = turns.length > 0;
  const exchanges = turns.flatMap((turn, i) => (turn.role === "user" ? [{ question: turn, answer: turns[i + 1]?.answer }] : []));
  const composer = (className = "") => (
    <Composer
      key={`${draft.key}-${started}`} start={draft.text} photo={photo} onPhoto={setPhoto} asking={asking} onSend={send} onStop={takeBack}
      placeholder={started ? "Ask something else" : "Write your question or list"} className={className}
    />
  );

  let content;
  if (assistantOpen === false) content = <NotOpen />;
  else if (!assistantOpen) {
    content = catalogFailed ? <CatalogRetry /> : (
      <div role="status" aria-label="Loading" className="bc-fade-in flex min-h-[60vh] items-center justify-center [animation-delay:200ms]">
        <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-cement-200 border-t-brand-600 motion-reduce:animate-pulse" />
      </div>
    );
  } else if (!started) {
    content = (
      <div className="bc-fade-in lg:grid lg:grid-cols-[minmax(0,1fr)_33rem] lg:gap-14 lg:pt-6">
        <div>
          <Title />
          <p className="mt-2 max-w-[48ch] text-pretty text-[15px] leading-relaxed text-slate-700 lg:mt-4 lg:text-lg">
            Send a list or ask a question, in Hindi or English. You get today's prices in {region?.name || "your district"} and can order right away.
          </p>
          {wide ? composer("mt-7") : <><ListSlip className="mt-5" /><PhotoButtons onPhoto={setPhoto} className="mt-4" /></>}
          <h2 className="mt-7 text-[15px] font-semibold text-navy-950 lg:mt-9">For example</h2>
          <ul className="mt-2 divide-y divide-cement-200 border-t-2 border-navy-950">
            {EXAMPLES.map((example) => (
              <li key={example.text}>
                <button type="button" onClick={() => askText(example.text)} className="group flex min-h-13 w-full cursor-pointer items-center justify-between gap-3 py-3 text-left text-[15px] leading-snug text-navy-950">
                  <span lang={example.lang} className="group-hover:text-brand-700">{example.text}</span>
                  <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        {wide && (
          <div className="self-start rounded-3xl bg-cement-100 p-8 pb-9">
            <ListSlip />
            <h2 className="display mt-6 text-[28px] text-navy-950">Got a list from your mason?</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-700">Take a photo of it. We read every line and show what it costs today.</p>
            <PhotoButtons onPhoto={setPhoto} className="mt-4" />
          </div>
        )}
      </div>
    );
  } else {
    content = (
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 hidden items-end justify-between gap-4 lg:flex">
          <Title />
          <button type="button" onClick={startOver} className="mb-1 h-11 cursor-pointer rounded-xl bg-cement-100 px-5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200">Start again</button>
        </div>
        <div className="space-y-10">
          {exchanges.map(({ question, answer }, i) => {
            const isLast = i === exchanges.length - 1;
            return <Exchange key={i} question={question} answer={answer} isLast={isLast} opensHere={isLast && opensAtEnd} asking={isLast && asking} problem={isLast && !asking ? problem : null} onAsk={askText} onAgain={again} />;
          })}
        </div>
      </div>
    );
  }

  return (
    <div data-storefront className="flex min-h-dvh flex-col bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader
        title="Ask BuildCity" titleAs={assistantOpen && !started ? "p" : "h1"} showBell={false}
        actions={started && <button type="button" onClick={startOver} className="mr-1 h-10 cursor-pointer rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-cement-100">Start again</button>}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 pt-5 sm:px-6 lg:pt-8">{content}</main>
      {assistantOpen && (started || !wide) && (
        <div className="sticky bottom-0 z-20 border-t border-cement-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto max-w-3xl">{composer()}</div>
        </div>
      )}
    </div>
  );
}
