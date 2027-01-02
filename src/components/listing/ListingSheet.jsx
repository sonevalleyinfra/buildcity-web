import { useState } from "react";
import { ProductThumb } from "./ListingParts";
import GradeRateForm from "../grade/GradeRateForm";
import PaintRateForm from "../paint/PaintRateForm";
import TmtRateForm from "../tmt/TmtRateForm";
import FormSheet from "../ui/FormSheet";
import useCheckedForm from "../ui/useCheckedForm";
import { checkRates } from "./listingKinds";
import PriceForm from "./PriceForm";
import { priceProblems } from "./priceDraft";

function OnePrice({ id, start, send, ...rest }) {
  const form = useCheckedForm(start, (values) => priceProblems(values, rest.product.unit));
  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send(good);
  };
  return <form id={id} ref={form.formRef} onSubmit={submit} noValidate><PriceForm form={form} {...rest} /></form>;
}

function Rates({ id, kind, start, send, say }) {
  const [draft, setDraft] = useState(start);
  const Form = kind === "tins" ? PaintRateForm : kind === "grades" ? GradeRateForm : TmtRateForm;
  const submit = (e) => {
    e.preventDefault();
    const { value, error } = checkRates(kind, draft);
    say(error || "");
    if (value) send(value);
  };
  const change = (next) => {
    setDraft(next);
    say("");
  };
  return <form id={id} onSubmit={submit} noValidate><Form value={draft} onChange={change} /></form>;
}

/**
 * Everything a shop sets for one product: its price or rates, stock and packs. For a new product and for one on sale.
 * kind and start: from listingKinds. listing: only when it is already on sale; suggested: BuildCity's price, 0 for none.
 * status: a badge; notices: what should be known first; shop: whose product it is, when somebody else fills this in.
 */
export default function ListingSheet({ kind, start, product, listing, suggested, image, shop, status, notices = [], ...sheet }) {
  const Form = kind === "price" ? OnePrice : Rates;
  return (
    <FormSheet
      title={product.name} subtitle={[shop, !shop && product.brand, product.unit].filter(Boolean).join(", ")} losing={`What you typed for ${product.name}`}
      leading={<ProductThumb src={image.src} fallback={image.fallback} alt="" className="h-11 w-11" />} {...sheet}
    >
      {(wired) => (
        <>
          {(status || notices.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {status}
              {notices.map((text) => <p key={text} className="text-sm font-medium leading-snug text-amber-800">{text}</p>)}
            </div>
          )}
          <Form {...wired} kind={kind} start={start} product={product} listing={listing} suggested={suggested} />
        </>
      )}
    </FormSheet>
  );
}
