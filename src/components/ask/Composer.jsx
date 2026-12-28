import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpIcon, CameraIcon, CloseIcon, StopIcon } from "../ui/Icons";
import PhotoButtons from "./PhotoButtons";
import { preparePhoto } from "./photo";

const MAX_LETTERS = 1500;
const hasMouse = () => window.matchMedia("(pointer: fine)").matches;
const ROUND = "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors";

/** Where the customer writes, or adds a photo. start: the text already in it. onSend(text) */
export default function Composer({ start = "", photo, onPhoto, asking, onSend, onStop, placeholder, className = "" }) {
  const [text, setText] = useState(start);
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState("");
  const id = useId();
  const field = useRef(null);
  const ready = Boolean(text.trim() || photo);

  // On a phone the keyboard would jump up over the page, so only a computer starts writing at once
  useEffect(() => {
    if (!hasMouse()) return;
    field.current.focus({ preventScroll: true });
    field.current.setSelectionRange(field.current.value.length, field.current.value.length);
  }, []);

  const attach = (next) => {
    onPhoto(next);
    setChoosing(false);
    setProblem("");
  };
  const send = (e) => {
    e?.preventDefault();
    if (asking || !ready) return;
    onSend(text);
    setText("");
    setChoosing(false);
    // On a phone the keyboard makes room for the answer
    if (!hasMouse()) field.current.blur();
  };
  const paste = async (e) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (!file) return;
    e.preventDefault();
    try {
      attach(await preparePhoto(file));
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <form onSubmit={send} className={className}>
      {choosing && !photo && <PhotoButtons onPhoto={attach} className="bc-rise-in pb-3" />}
      <div className="rounded-3xl bg-white ring-1 ring-inset ring-slate-300 transition-shadow focus-within:ring-2 focus-within:ring-navy-950">
        {photo && (
          <div className="flex items-center gap-3 px-3 pt-3">
            <span className="relative block shrink-0">
              <img src={photo} alt="Your photo" className="h-20 w-20 rounded-xl bg-cement-100 object-cover" />
              <button type="button" onClick={() => onPhoto(null)} aria-label="Remove photo" className="absolute -right-2 -top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-navy-950 text-white ring-2 ring-white">
                <CloseIcon className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </span>
            <p className="text-sm leading-snug text-slate-600">Can you read every line in it? Then send it.</p>
          </div>
        )}
        <div className="flex items-end gap-1 p-1.5">
          <button type="button" onClick={() => setChoosing((now) => !now)} aria-expanded={choosing} aria-label="Add a photo" className={`${ROUND} text-navy-950 hover:bg-cement-100`}>
            <CameraIcon className="h-6 w-6" />
          </button>
          <label htmlFor={id} className="sr-only">Your question or list</label>
          <textarea
            id={id} ref={field} rows={1} value={text} maxLength={MAX_LETTERS} onChange={(e) => setText(e.target.value)} onPaste={paste}
            onKeyDown={(e) => {
              // With a real keyboard Enter sends; on a phone it starts the next line of a list
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && hasMouse()) send(e);
            }}
            placeholder={photo ? "Add a note, if you like" : placeholder}
            className="field-sizing-content max-h-40 min-h-11 w-full min-w-0 resize-none bg-transparent px-1.5 py-2.5 text-base leading-6 text-navy-950 placeholder:text-slate-500"
          />
          {asking ? (
            <button type="button" onClick={onStop} aria-label="Stop" className={`${ROUND} bg-navy-950 text-white hover:bg-navy-900`}><StopIcon className="h-6 w-6" /></button>
          ) : (
            <button type="submit" disabled={!ready} aria-label="Send" className={`${ROUND} bg-brand-600 text-white hover:bg-brand-700 disabled:cursor-default disabled:bg-cement-200 disabled:text-slate-500`}><ArrowUpIcon className="h-6 w-6" strokeWidth={2.2} /></button>
          )}
        </div>
      </div>
      <p role="alert" className="text-sm text-rose-700">{problem && <span className="mt-2 block">{problem}</span>}</p>
      <p className="mt-2 text-center text-xs leading-snug text-slate-600">
        An AI writes the answers and can be wrong. Never send passwords or OTPs. <Link to="/privacy" className="whitespace-nowrap underline underline-offset-2">Privacy</Link>
      </p>
    </form>
  );
}
