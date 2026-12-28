// The look of a box for a number with its unit inside, and what may be typed into it
export const BOX = "flex h-12 items-center rounded-xl bg-white ring-1 ring-slate-300 transition-shadow focus-within:ring-2 focus-within:ring-brand-600";
export const INPUT = "h-full w-full min-w-0 bg-transparent text-[17px] font-semibold text-navy-950 tabular-nums outline-none placeholder:font-normal placeholder:text-slate-400";

export const cleanNumber = (text, whole = false) => text.replace(whole ? /\D/g : /[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 7);
