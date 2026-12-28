import { Link, useNavigate } from "react-router-dom";
import ListSlip from "../ask/ListSlip";
import PhotoButtons from "../ask/PhotoButtons";
import { handOverPhoto } from "../ask/photo";
import { useStorefront } from "../../context/AdminContext";

/** The way into the assistant: a mason's list becomes a priced one. Only here while the assistant is switched on. */
export default function SendList() {
  const { assistantOpen } = useStorefront();
  const navigate = useNavigate();
  if (!assistantOpen) return null;
  const send = (photo) => {
    handOverPhoto(photo);
    navigate("/ask");
  };
  return (
    <section aria-labelledby="send-list-title" className="-mx-4 bg-cement-100 px-4 pb-6 pt-5 sm:mx-0 sm:rounded-3xl sm:px-6 md:grid md:grid-cols-[minmax(0,1fr)_24rem] md:items-center md:gap-8 md:py-7 lg:grid-cols-[minmax(0,1fr)_33rem] lg:gap-14 lg:px-12 lg:py-11">
      <ListSlip className="md:order-2" />
      <div className="mt-5 md:mt-0">
        <h2 id="send-list-title" className="display text-[26px] text-navy-950 lg:text-[44px]">Got a list from your mason? Send a photo.</h2>
        <p className="mt-2 max-w-[46ch] text-pretty text-sm leading-relaxed text-slate-700 lg:mt-4 lg:text-base">
          You get today's price for every line and put it all in the cart with one tap. Handwriting in Hindi is fine.
        </p>
        <PhotoButtons onPhoto={send} className="mt-4 lg:mt-6" />
        <Link to="/ask" className="mt-1.5 inline-flex min-h-11 items-center text-[15px] font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-600">
          Or write your list or a question
        </Link>
      </div>
    </section>
  );
}
