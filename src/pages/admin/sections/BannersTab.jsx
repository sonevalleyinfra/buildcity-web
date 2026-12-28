import { useState } from "react";
import BannerPicture from "../../../components/home/BannerPicture";
import { RowButton } from "../../../components/staff/StaffRow";
import FormSheet from "../../../components/ui/FormSheet";
import { ChevronDownIcon, ImageIcon } from "../../../components/ui/Icons";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { constructionServices } from "../../../data/servicesData";
import useSaveAction from "../../../utils/useSaveAction";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader } from "../../vendor/ui/primitives";
import { bannerPages, bannerProblems, pageName } from "../bannerPages";

const PAGES = bannerPages(constructionServices);
const isNamed = (path) => PAGES.some((group) => group.pages.some((page) => page.path === path));
const nameOf = (banner, place) => banner.title?.trim() || banner.tag?.trim() || `Banner ${place}`;

/** The picture as the home page shows it. A wrong address says so instead of leaving the frame empty. */
function Preview({ banner, className = "" }) {
  const [broken, setBroken] = useState("");
  const isMissing = !banner.imageUrl || broken === banner.imageUrl;
  return (
    <div className={`relative aspect-[5/2] overflow-hidden rounded-xl bg-cement-100 ${className}`}>
      {isMissing ? (
        <p className="flex h-full items-center justify-center gap-2 px-4 text-center text-sm text-slate-600"><ImageIcon className="h-5 w-5 shrink-0" />{banner.imageUrl ? "This picture can't be loaded" : "The picture shows here"}</p>
      ) : (
        <BannerPicture banner={banner} sizes="(min-width: 640px) 40rem, 100vw" onError={() => setBroken(banner.imageUrl)} />
      )}
    </div>
  );
}

function BannerForm({ id, send, banner }) {
  const target = banner?.targetUrl || "/categories";
  const form = useCheckedForm(
    { imageUrl: banner?.imageUrl || "", tag: banner?.tag || "", title: banner?.title || "", page: isNamed(target) ? target : "other", other: isNamed(target) ? "" : target },
    bannerProblems
  );
  const { field, values } = form;
  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send({ imageUrl: good.imageUrl.trim(), tag: good.tag.trim(), title: good.title.trim(), targetUrl: good.page === "other" ? good.other.trim() : good.page });
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
      <Preview banner={{ ...values, imageUrl: values.imageUrl.trim() }} />
      <Field label="Picture address" {...field("imageUrl")} type="url" inputMode="url" autoComplete="off" placeholder="https://" hint="Wide pictures fit best, for example 1500 by 600." />
      <Field label="Leads to" {...field("page")}>
        {PAGES.map((group) => (
          <optgroup key={group.label} label={group.label}>{group.pages.map((page) => <option key={page.path} value={page.path}>{page.name}</option>)}</optgroup>
        ))}
        <option value="other">Another page</option>
      </Field>
      {values.page === "other" && <Field label="Address of the page" {...field("other")} autoComplete="off" placeholder="/search?q=primer" />}
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <Field label="Words on the picture" optional {...field("title")} maxLength={60} autoComplete="off" hint="Leave this empty when the picture has its own words." />
        <Field label="Label" optional {...field("tag")} maxLength={20} autoComplete="off" placeholder="e.g. New" />
      </div>
    </form>
  );
}

/** The pictures at the top of the home page, in their order. say(text) shows what was done. */
export default function BannersTab({ say }) {
  const { banners, addBanner, updateBanner, toggleBannerActive, setBannerPosition, removeBanner } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [editing, setEditing] = useState(null); // a banner, or {} for a new one
  const sorted = [...banners].sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));

  const save = async (values) => {
    if (editing.id) await updateBanner(editing.id, values);
    else await addBanner({ ...values, isActive: true, displayOrder: sorted.length + 1 });
    say(editing.id ? "Saved." : "The banner is on the home page now.");
    setEditing(null);
  };
  const toggle = async (banner) => {
    if (await run(`toggle ${banner.id}`, () => toggleBannerActive(banner))) say(banner.isActive === false ? "It is on the home page again." : "Customers don't see it now.");
  };
  const remove = (banner, name) =>
    showConfirm({
      title: `Delete ${name}?`,
      message: "It goes away from the home page. To bring it back later, hide it instead.",
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(`delete ${banner.id}`, () => removeBanner(banner.id), "Not deleted")) say(`${name} is deleted.`);
      },
    });
  const addButton = <Button size="sm" onClick={() => setEditing({})}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add banner</Button>;

  return (
    <div>
      <PageHeader title="Banners" subtitle="Pictures customers swipe through on the home page, in this order." actions={sorted.length > 0 && addButton} />
      <Card className="overflow-hidden">
        {sorted.length === 0 ? (
          <EmptyState icon={ImageIcon} title="No banners" description="The home page works without them. Add one for an offer or news." action={addButton} />
        ) : (
          <ol className="divide-y divide-slate-100">
            {sorted.map((banner, i) => {
              const name = nameOf(banner, i + 1);
              const isShown = banner.isActive !== false;
              const move = (place) => run(`move ${banner.id}`, () => setBannerPosition(banner.id, place), "Not moved");
              return (
                <li key={banner.id} data-testid="banner-row" className="grid gap-x-5 gap-y-3 px-4 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:px-5">
                  <Preview banner={banner} className={isShown ? "" : "opacity-40"} />
                  <div className="flex min-w-0 flex-col justify-between gap-3">
                    <div>
                      <p className="break-words text-[15px] font-semibold leading-snug text-navy-950">{banner.title || banner.tag ? `${i + 1}. ${name}` : name}</p>
                      <p className="mt-0.5 break-words text-[13px] leading-snug text-slate-600">{isShown ? "" : "Hidden from customers. "}Leads to {pageName(banner.targetUrl || "/categories", constructionServices)}.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <RowButton disabled={busy !== null || i === 0} working={busy === `move ${banner.id}`} onClick={() => move(i)} aria-label={`Move ${name} up`} icon={<ChevronDownIcon className="h-4 w-4 rotate-180" />} />
                      <RowButton disabled={busy !== null || i === sorted.length - 1} onClick={() => move(i + 2)} aria-label={`Move ${name} down`} icon={<ChevronDownIcon className="h-4 w-4" />} />
                      <RowButton onClick={() => setEditing(banner)} aria-label={`Edit ${name}`}>Edit</RowButton>
                      <RowButton tone={isShown ? "quiet" : "good"} disabled={busy !== null} working={busy === `toggle ${banner.id}`} onClick={() => toggle(banner)}>{isShown ? "Hide" : "Show"}</RowButton>
                      <RowButton tone="delete" disabled={busy !== null} working={busy === `delete ${banner.id}`} onClick={() => remove(banner, name)} aria-label={`Delete ${name}`}>Delete</RowButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
      {editing && (
        <FormSheet title={editing.id ? "Edit banner" : "Add a banner"} action={editing.id ? "Save changes" : "Add banner"} onSend={save} onClose={() => setEditing(null)}>
          {(wired) => <BannerForm {...wired} banner={editing.id ? editing : null} />}
        </FormSheet>
      )}
    </div>
  );
}
