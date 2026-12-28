import { useMemo } from "react";
import { Link } from "react-router-dom";
import AskForIt from "../AskForIt";
import NeedList from "../calculator/NeedList";
import { jobInWords, jobPath } from "../calculator/jobWords";
import { shareUrl } from "../../config/site";
import { useStorefront } from "../../context/AdminContext";
import { readAsked } from "../../utils/askedList";
import { WORK_FIELDS, estimateMaterials } from "../../utils/materialEstimate";

const sizesOf = (job) => Object.fromEntries(WORK_FIELDS[job.work].map((f) => [f.key, job[f.key]]));
const times = (job) => (job.count > 1 ? `${job.count} × ` : "");

/** What the assistant read, as the calculator's list: the jobs, their materials with prices, and what is still open */
export default function AskedList({ answer }) {
  const { products } = useStorefront();
  const { needs, unclear, elsewhere } = useMemo(() => readAsked(answer, products), [answer, products]);
  const jobs = answer.jobs.map((job) => ({ job, name: `${times(job)}${jobInWords(job.work, sizesOf(job))}`, path: jobPath(job.work, sizesOf(job)), size: estimateMaterials(job.work, job)?.size }));
  if (jobs.length === 0 && needs.length === 0 && unclear.length === 0 && elsewhere.length === 0) return null;
  return (
    <div className="border-t-2 border-navy-950 pt-4">
      {jobs.length > 0 && (
        <ul className="mb-5 space-y-3">
          {jobs.map(({ job, name, path, size }) => (
            <li key={path} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
              <p className="text-[15px] font-semibold leading-snug text-navy-950">
                {name}
                <span className="block text-[13px] font-normal text-slate-600 tabular-nums">
                  {size ? `${size.value.toLocaleString("en-IN")} ${size.unit}${job.count > 1 ? " each" : ""}` : "This size can't be worked out. Please check it."}
                </span>
              </p>
              <Link to={path} className="inline-flex min-h-9 items-center text-[13px] font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-600">Change the size</Link>
            </li>
          ))}
        </ul>
      )}
      {needs.length > 0 && <NeedList needs={needs} title={jobs.length > 0 ? jobs.map((j) => j.name).join("\n") : "My list"} link={shareUrl(jobs.length === 1 && answer.list.length === 0 ? jobs[0].path : "/")} />}

      {unclear.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[15px] font-semibold text-navy-950">Please tell us more about</h3>
          <ul className="mt-2 space-y-2 text-sm leading-snug">
            {unclear.map((line, i) => (
              <li key={i} className="rounded-xl bg-cement-50 px-3.5 py-2.5">
                <span className="break-words font-medium text-navy-950">“{line.said}”</span> <span className="text-slate-600">{line.ask}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {elsewhere.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[15px] font-semibold text-navy-950">Not on BuildCity yet</h3>
          <p className="mt-1 break-words text-sm leading-relaxed text-slate-600">{elsewhere.map((said) => `“${said}”`).join(", ")}</p>
          <AskForIt what={elsewhere.join(", ")} className="mt-3" />
        </div>
      )}
    </div>
  );
}
