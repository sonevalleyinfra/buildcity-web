import { useState } from "react";
import { whatsAppLink } from "../../config/support";
import { ProductThumb } from "./ListingParts";
import { CheckIcon, SearchIcon } from "../../pages/vendor/ui/icons";
import { Button, Chip, ChipRow, EmptyState, SearchField, Sheet } from "../../pages/vendor/ui/primitives";
import { rupees } from "../../utils/priceDisplay";
import ListingSheet from "./ListingSheet";
import { formForMaster, offerFrom } from "./listingKinds";

const words = (text) => String(text || "").toLowerCase();

function Suggested({ master }) {
  if (!(Number(master.suggestedPrice) > 0)) return "You set the price";
  return (
    <>
      Suggested {master.customPacks?.sizeRates ? "from " : ""}
      <span className="font-semibold tabular-nums text-slate-800">₹{rupees(master.suggestedPrice)}</span>
    </>
  );
}

/**
 * Pick a product from BuildCity's catalogue, set the price, send it. For a shop, and for the DR on behalf of one.
 * isListed(master): already sold by the shop. onAdd(master, offer) sends it. children: shown above the list, where the
 * DR chooses the shop; blocked: until then nothing can be added.
 */
export default function AddProduct({ masters, categories, isListed, imageFor, action, note, blocked, onAdd, onClose, children }) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [chosen, setChosen] = useState(null);

  const wanted = words(search).split(/\s+/).filter(Boolean);
  const shown = masters.filter((m) => {
    if (categoryId !== "ALL" && m.categoryId !== categoryId) return false;
    const text = [m.name, m.brand, m.categoryName, m.subCategoryName, m.type, m.grade].map(words).join(" ");
    return wanted.every((word) => text.includes(word));
  });
  const used = categories.filter((c) => masters.some((m) => m.categoryId === c.id));

  return (
    <>
      <Sheet onClose={onClose} title="Add product" subtitle={`${masters.length} products in the catalogue`} size="lg" fullHeightMobile hero>
        {children && <div className="border-b border-slate-100 px-4 py-4 sm:px-5">{children}</div>}
        <div className="sticky top-0 z-10 space-y-3 border-b border-slate-100 bg-white px-4 py-3 sm:px-5">
          <SearchField value={search} onChange={setSearch} placeholder="Search brand, product or type" />
          <ChipRow>
            <Chip active={categoryId === "ALL"} onClick={() => setCategoryId("ALL")}>All</Chip>
            {used.map((c) => <Chip key={c.id} active={categoryId === c.id} onClick={() => setCategoryId(c.id)}>{c.name}</Chip>)}
          </ChipRow>
        </div>

        {shown.length === 0 ? (
          <EmptyState
            icon={SearchIcon} title="Not in the catalogue yet" description="Tell us the brand and the product. We add it, then you can set your price."
            action={
              <Button as="a" variant="secondary" href={whatsAppLink(`Please add this product to the BuildCity catalogue: ${search.trim()}`)} target="_blank" rel="noopener noreferrer">
                Ask us to add it
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100 pb-[env(safe-area-inset-bottom)]">
            {shown.map((master) => {
              const image = imageFor(master);
              return (
                <li key={master.id} id={`catalog-product-row-${master.id}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <ProductThumb src={image.src} fallback={image.fallback} alt="" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-medium leading-snug text-slate-900">{master.name}</p>
                    <p className="mt-0.5 truncate text-[13px] text-slate-600">{[master.brand, master.unit].filter(Boolean).join(", ")}</p>
                    <p className="mt-0.5 text-[13px] text-slate-600"><Suggested master={master} /></p>
                  </div>
                  {isListed(master) ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-emerald-700">
                      <CheckIcon className="h-4 w-4" strokeWidth={2.25} />
                      Added
                    </span>
                  ) : (
                    <Button variant="secondary" disabled={blocked} onClick={() => setChosen(master)} className="shrink-0">Add</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>

      {chosen && (
        <ListingSheet
          key={chosen.id} {...formForMaster(chosen)} product={chosen} suggested={Number(chosen.suggestedPrice) || 0} image={imageFor(chosen)} action={action} note={note}
          onClose={() => setChosen(null)}
          onSend={async (value) => {
            await onAdd(chosen, offerFrom(formForMaster(chosen).kind, value, chosen));
            setChosen(null);
          }}
        />
      )}
    </>
  );
}
