import { GRADES } from "../../data/servicesData";

/** The materials that come with the work, with the brands of the grade; the customer can ask for other brands. */
export default function MaterialsInPrice({ choice, materials, own, onOwn, onBrands }) {
  const { service, grade, brands } = choice;
  const house = service.id === "construction";
  const title = own ? "Your brands" : house ? `What goes into ${GRADES.find((g) => g.id === grade).name}` : "Brands to choose from";
  const pick = (material, brand) => {
    const { [material]: _, ...others } = brands;
    onBrands(brand ? { ...others, [material]: brand } : others);
  };
  return (
    <section aria-labelledby="materials-title" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="materials-title" className="display text-[24px] text-navy-950 lg:text-[28px]">{title}</h2>
        <button type="button" onClick={() => onOwn(!own)} className="cursor-pointer py-2 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline">
          {own ? "Leave it to the engineer" : "Choose brands myself"}
        </button>
      </div>
      <dl className="border-t-2 border-navy-950">
        {materials.map((m) => (
          <div key={m.id} className={`grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 border-b border-cement-200 sm:grid-cols-[11rem_minmax(0,1fr)] ${own ? "items-center py-2" : "py-3.5"}`}>
            <dt className="text-sm leading-snug text-slate-600">{m.name}</dt>
            <dd className="min-w-0 text-[15px] font-semibold leading-snug text-navy-950">
              {own ? (
                <select
                  aria-label={`Brand of ${m.name.toLowerCase()}`} value={brands[m.name] || ""} onChange={(e) => pick(m.name, e.target.value)}
                  className={`select-arrow h-12 w-full cursor-pointer truncate rounded-xl border border-cement-200 pl-3.5 text-base outline-none transition-[border-color,box-shadow] focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 ${brands[m.name] ? "font-semibold" : "font-normal text-slate-600"}`}
                >
                  <option value="">Any good brand</option>
                  {m.options.map((brand) => <option key={brand}>{brand}</option>)}
                </select>
              ) : (
                <>
                  {m.brands}
                  {m.note && <span className="mt-0.5 block text-sm font-normal text-slate-600">{m.note}</span>}
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {!house && !own && <p className="mt-3 text-sm leading-relaxed text-slate-600">The engineer shows you what fits your grade and your budget.</p>}
    </section>
  );
}
