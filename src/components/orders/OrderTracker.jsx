import { CheckIcon } from "../ui/Icons";
import { ORDER_STEPS } from "../../utils/orderProgress";

/** The four steps of an order, filled up to `step` */
export default function OrderTracker({ step }) {
  const done = step === ORDER_STEPS.length - 1;
  const fill = done ? "bg-emerald-600" : "bg-navy-950";
  return (
    <ol className="grid grid-cols-4" aria-label="Order progress">
      {ORDER_STEPS.map((label, i) => {
        const reached = i <= step;
        return (
          <li key={label} aria-current={i === step ? "step" : undefined} className="relative flex flex-col items-center text-center">
            {i > 0 && (
              <span aria-hidden="true" className="absolute right-1/2 top-[13px] h-0.5 w-full overflow-hidden bg-cement-200">
                {reached && <span className={`tracker-fill block h-full ${fill}`} style={{ animationDelay: `${(i - 1) * 180}ms` }} />}
              </span>
            )}
            <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full ${reached ? `${fill} text-white` : "bg-white ring-2 ring-inset ring-cement-200"}`}>
              {reached && <CheckIcon className="h-4 w-4" strokeWidth={3} />}
            </span>
            <span className={`mt-2 px-1 text-[13px] leading-tight ${i === step ? `font-semibold ${done ? "text-emerald-700" : "text-navy-950"}` : reached ? "text-navy-950" : "text-slate-600"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
