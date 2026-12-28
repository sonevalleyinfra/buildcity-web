import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import CatalogRetry from "../../components/CatalogRetry";
import Navbar from "../../components/Navbar";
import ProductCard from "../../components/ProductCard";
import { useOpenLogin } from "../../components/auth/openLogin";
import TinPicker from "../../components/paint/TinPicker";
import BuyBar, { MainButton } from "../../components/product/BuyBar";
import PackBuy from "../../components/product/PackBuy";
import PriceLine from "../../components/product/PriceLine";
import ProductGallery from "../../components/product/ProductGallery";
import ProductReviews, { useReviews } from "../../components/product/ProductReviews";
import LooseBuyPanel from "../../components/tmt/LooseBuyPanel";
import TmtBuyPanel from "../../components/tmt/TmtBuyPanel";
import EmptyState from "../../components/ui/EmptyState";
import { ChevronRightIcon, PackageIcon, RefreshIcon, RupeeIcon, StarIcon, TruckIcon, WhatsAppIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import SectionHeader from "../../components/ui/SectionHeader";
import { shareUrl, whatsAppShare } from "../../config/site";
import { useStorefront } from "../../context/AdminContext";
import { useAuth } from "../../context/AuthContext";
import { useRegion } from "../../context/RegionContext";
import { WorkIcon } from "../../data/works";
import { isAvailable } from "../../utils/availability";
import { brandLogo } from "../../utils/brandLogo";
import { cardFacts, specOf } from "../../utils/cardFacts";
import { martOfCategory } from "../../utils/categoryMarts";
import { usesTinPicker } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { goesWith, listingFor, productFacts, productPhotos, ratingOf, similarTo } from "../../utils/productPage";
import { isLoose, lowestSize } from "../../utils/steelPricing";
import usePageTitle from "../../utils/usePageTitle";

// The job in the material calculator that tells how much of this one needs
const CALCULATOR_WORK = { cement: "slab", steel: "slab", sand: "slab", paints: "paint" };

export default function ProductDetail() {
  const { id } = useParams();
  const { region } = useRegion();
  const { products, productsLoading, catalogFailed } = useStorefront();
  const found = useMemo(() => listingFor(products, id, region), [products, id, region]);

  return (
    <div data-storefront className="min-h-screen bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      {found ? <Product key={found.listing.id} product={found.listing} inDistrict={found.inDistrict} /> : (
        <>
          <MobileHeader title="Product" titleAs="p" fallback="/categories" />
          {productsLoading ? <ProductSkeleton /> : (
            <main className="mx-auto max-w-xl px-4 py-12 sm:py-20">
              {catalogFailed ? <CatalogRetry /> : (
                <EmptyState
                  icon={PackageIcon} title="This product isn't available"
                  description="Its shop may have taken it off sale. Look at what else is sold in your district."
                  actionLabel="Browse materials" actionTo="/categories"
                />
              )}
            </main>
          )}
        </>
      )}
    </div>
  );
}

function Product({ product, inDistrict }) {
  const { products } = useStorefront();
  const { region } = useRegion();
  const [reviews, addReview] = useReviews(product.id);
  const district = region?.name || "your district";
  const mart = martOfCategory(product.categoryName);
  const allOfIt = mart ? `/mart/${mart.slug}` : `/categories?cat=${encodeURIComponent(product.categoryName || "")}`;
  const canBuy = inDistrict && isAvailable(product);
  const rating = ratingOf(reviews);
  const similar = useMemo(() => similarTo(product, products, region), [product, products, region]);
  const alongside = useMemo(() => goesWith(product, products, region), [product, products, region]);
  const work = CALCULATOR_WORK[mart?.slug];
  usePageTitle(product.name);

  const facts = cardFacts(product);
  const share = whatsAppShare([product.name, `${facts.from ? "From " : ""}₹${rupees(facts.price)} / ${facts.unit}`, shareUrl(`/product/${product.id}`)].join("\n"));

  return (
    <>
      <MobileHeader
        title={mart?.name || product.categoryName || "Product"} titleAs="p" fallback={allOfIt} showBell={false}
        actions={
          <a href={share} target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp" className="flex h-10 w-10 items-center justify-center rounded-xl text-navy-900 transition-colors hover:bg-cement-100">
            <WhatsAppIcon className="h-[21px] w-[21px]" />
          </a>
        }
      />
      <main className="mx-auto max-w-6xl px-4 pb-32 sm:px-6 lg:pb-16 lg:pt-6">
        <nav aria-label="Breadcrumb" className="mb-6 hidden items-center gap-1.5 text-sm text-slate-600 lg:flex">
          <Link to="/" className="shrink-0 hover:text-navy-950">Home</Link>
          <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <Link to={allOfIt} className="shrink-0 hover:text-navy-950">{mart?.name || product.categoryName}</Link>
          <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate text-navy-950">{product.name}</span>
          <a href={share} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 font-medium text-navy-950 hover:bg-cement-100">
            <WhatsAppIcon className="h-[18px] w-[18px]" /> Share on WhatsApp
          </a>
        </nav>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-14">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <ProductGallery photos={productPhotos(product)} name={product.name} category={product.categoryName} dimmed={!canBuy} />
          </div>

          <div className="mt-5 space-y-8 lg:mt-0">
            <div className="space-y-5">
              <Heading product={product} rating={rating} />
              {canBuy ? <BuyPanel product={product} /> : <NotForSale product={product} inDistrict={inDistrict} district={district} allOfIt={allOfIt} />}
            </div>

            {canBuy && work && (
              <Link to={`/calculator?work=${work}`} className="flex min-h-16 items-center gap-3.5 rounded-2xl bg-cement-100 px-4 py-3 transition-colors hover:bg-cement-200">
                <WorkIcon work={work} className="h-9 w-9 shrink-0 text-navy-950" />
                <span className="min-w-0 flex-1 text-sm leading-snug text-slate-600">
                  <span className="block text-[15px] font-semibold text-navy-950">Not sure how much you need?</span>
                  {work === "paint" ? "Work it out from the size of your room" : "Work it out from the size of your slab or wall"}
                </span>
                <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500" />
              </Link>
            )}

            <Promises district={district} loose={isLoose(product.tmt)} />

            <section aria-labelledby="details-title">
              <h2 id="details-title" className="display text-[24px] text-navy-950 lg:text-[30px]">Details</h2>
              <dl className="mt-2 divide-y divide-cement-200 text-[15px]">
                {productFacts(product).map((fact) => (
                  <div key={fact.label} className="flex gap-4 py-2.5">
                    <dt className="w-2/5 shrink-0 text-slate-600">{fact.label}</dt>
                    <dd className="selectable-text min-w-0 flex-1 break-words font-medium text-navy-950">{fact.value}</dd>
                  </div>
                ))}
              </dl>
              {product.description?.trim() && <p className="selectable-text mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">{product.description.trim()}</p>}
            </section>

            <ProductReviews product={product} reviews={reviews} rating={rating} onAdd={addReview} />
          </div>
        </div>

        <ProductShelf title="Similar products" products={similar} linkTo={allOfIt} />
        <ProductShelf title="Goes well with it" products={alongside} linkTo="/categories" />
      </main>
    </>
  );
}

function Heading({ product, rating }) {
  const logo = brandLogo(product.brand, product.name);
  const brand = /^generic$/i.test(product.brand || "") ? "" : product.brand;
  return (
    <div>
      {(brand || logo) && (
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-600">
          {logo && <img src={logo} alt="" className="h-7 w-7 rounded-full object-contain ring-1 ring-cement-200" />}
          {brand}
        </p>
      )}
      <h1 className="display selectable-text break-words text-[30px] text-navy-950 lg:text-[42px]">{product.name}</h1>
      {(rating || specOf(product)) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          {specOf(product)}
          {rating && (
            <a href="#reviews" className="inline-flex items-center gap-1 font-medium text-navy-950 underline-offset-4 hover:underline tabular-nums">
              <StarIcon className="h-4 w-4 text-amber-500" /> {rating.average} from {rating.count}
            </a>
          )}
        </p>
      )}
    </div>
  );
}

/** What to choose and what it costs depends on how the material is sold */
function BuyPanel({ product }) {
  const { user } = useAuth();
  const { region } = useRegion();
  const navigate = useNavigate();
  const openLogin = useOpenLogin();

  // Orders this line alone and leaves the cart as it is
  const buyNow = (line) => {
    const directItem = { ...line, addedRegionId: region?.id || null, addedRegionName: region?.name || null };
    if (user) navigate("/checkout", { state: { directItem } });
    else openLogin({ redirect: "/checkout", state: { directItem } });
  };

  if (isLoose(product.tmt)) return <LooseBuyPanel product={product} onBuyNow={buyNow} />;
  if (product.tmt) return <TmtBuyPanel product={product} onBuyNow={buyNow} />;
  if (usesTinPicker(product)) return <TinPicker product={product} onBuyNow={buyNow} />;
  return <PackBuy product={product} onBuyNow={buyNow} />;
}

function NotForSale({ product, inDistrict, district, allOfIt }) {
  const facts = cardFacts(product);
  const soldOut = product.isActive !== false && !product.isVendorSuspended && !(product.tmt && !lowestSize(product.tmt));
  return (
    <div className="space-y-5">
      <PriceLine price={facts.price} mrp={facts.mrp} unit={facts.unit} from={facts.from} />
      <div className="rounded-2xl bg-amber-50 p-4 text-amber-950">
        <p className="font-semibold">{!inDistrict ? `Not deliverable to ${district}` : soldOut ? "This shop has none left" : "Not on sale right now"}</p>
        <Link to={allOfIt} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-600">
          {`See what else is sold in ${district}`}
        </Link>
      </div>
      <BuyBar><MainButton disabled className="flex-1">{!inDistrict ? "Not deliverable here" : soldOut ? "Out of stock" : "Unavailable"}</MainButton></BuyBar>
    </div>
  );
}

function Promises({ district, loose }) {
  const rows = [
    [TruckIcon, `Delivered to your site in ${district}`, "8 am to 8 pm, every day of the week"],
    [RupeeIcon, "Pay when it arrives", "Cash on delivery"],
    loose
      ? [RefreshIcon, "Check the load before it is tipped", "Sand and gitti can't be returned once unloaded"]
      : [RefreshIcon, "Damaged, missing or wrong?", "Tell us within 7 days of delivery"],
  ];
  return (
    <ul className="space-y-4">
      {rows.map(([Icon, title, text]) => (
        <li key={title} className="flex gap-3.5">
          <Icon className="mt-0.5 h-6 w-6 shrink-0 text-navy-950" strokeWidth={1.6} />
          <p className="text-sm leading-snug text-slate-600"><span className="block text-[15px] font-semibold text-navy-950">{title}</span>{text}</p>
        </li>
      ))}
    </ul>
  );
}

/** A row of products that scrolls sideways on phones and is a grid on larger screens */
function ProductShelf({ title, products, linkTo }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-12 lg:mt-20">
      <SectionHeader title={title} linkTo={linkTo} />
      <ul className="no-scrollbar -mx-4 mt-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-4 sm:gap-y-8 sm:px-0 lg:mt-6 lg:grid-cols-5">
        {products.map((p) => <li key={p.id} className="w-[43vw] shrink-0 snap-start sm:w-auto"><ProductCard product={p} /></li>)}
      </ul>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-14 lg:pt-20" aria-busy="true" aria-label="Loading product">
      <div className="bc-skeleton -mx-4 aspect-square max-h-[52svh] sm:mx-0 sm:rounded-3xl lg:max-h-none" />
      <div className="mt-6 space-y-3 lg:mt-0">
        <div className="bc-skeleton h-8 w-4/5 rounded-lg" />
        <div className="bc-skeleton h-4 w-1/3 rounded" />
        <div className="bc-skeleton !mt-6 h-11 w-1/2 rounded-lg" />
        <div className="bc-skeleton !mt-6 h-40 w-full rounded-2xl" />
      </div>
    </main>
  );
}
