import { useState } from "react";
import { CameraIcon, ImageIcon } from "../ui/Icons";
import { preparePhoto } from "./photo";

const LOOKS = {
  primary: "bg-brand-600 text-white hover:bg-brand-700",
  quiet: "bg-white text-navy-950 ring-1 ring-inset ring-slate-300 hover:bg-cement-50",
};

function PhotoButton({ icon: Icon, label, look, busy, camera = false, onFile, className = "" }) {
  return (
    <label
      className={`relative inline-flex min-h-12 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[15px] font-semibold sm:px-5 transition-colors active:scale-[0.98] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500 has-[:disabled]:cursor-default has-[:disabled]:opacity-60 ${LOOKS[look]} ${className}`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {label}
      <input
        type="file" accept="image/*" capture={camera ? "environment" : undefined} disabled={busy} className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const [file] = e.target.files;
          e.target.value = ""; // the same photo can be chosen again
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

/** Take a photo (on phones) or choose one. onPhoto gets it ready to show and send. */
export default function PhotoButtons({ onPhoto, className = "", children }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const open = async (file) => {
    setBusy(true);
    setProblem("");
    try {
      const photo = await preparePhoto(file);
      setBusy(false);
      onPhoto(photo);
    } catch (error) {
      setBusy(false);
      setProblem(error.message);
    }
  };
  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        <PhotoButton camera icon={CameraIcon} label="Take a photo" look="primary" busy={busy} onFile={open} className="flex-1 pointer-fine:hidden" />
        <PhotoButton icon={ImageIcon} label="Choose a photo" look="quiet" busy={busy} onFile={open} className="flex-1 pointer-fine:flex-none pointer-fine:bg-brand-600 pointer-fine:text-white pointer-fine:ring-0 pointer-fine:hover:bg-brand-700" />
        {children}
      </div>
      <p role="alert" className="text-sm text-rose-700">{problem && <span className="mt-2 block">{problem}</span>}</p>
    </div>
  );
}
