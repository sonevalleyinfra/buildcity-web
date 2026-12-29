import { useEffect, useId, useState } from "react";
import { useOpenLogin } from "../auth/openLogin";
import { StarIcon } from "../ui/Icons";
import { API_BASE_URL } from "../../config/api";
import { authFetch } from "../../config/authFetch";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";
import { hasReceived } from "../../utils/productPage";

const REVIEWS_URL = `${API_BASE_URL}/api/v1/reviews`;
const reviewDate = (iso) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

// The last known list, so a page opened again shows its reviews at once
const cacheKey = (productId) => `buildcity_reviews_${productId}`;
function cachedReviews(productId) {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(productId)) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

/** [reviews, addReview] of one product. Use it with key={product.id}. */
export function useReviews(productId) {
  const [reviews, setReviews] = useState(() => cachedReviews(productId));

  useEffect(() => {
    let isOpen = true;
    authFetch(`${REVIEWS_URL}?productId=${encodeURIComponent(productId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((list) => {
        if (isOpen && Array.isArray(list)) setReviews(list);
      })
      .catch(() => {}); // offline: the last known list stays
    return () => {
      isOpen = false;
    };
  }, [productId]);

  useEffect(() => {
    try {
      localStorage.setItem(cacheKey(productId), JSON.stringify(reviews));
    } catch { /* storage is full or switched off */ }
  }, [productId, reviews]);

  return [reviews, (review) => setReviews((list) => [review, ...list.filter((r) => r.id !== review.id)])];
}

export function Stars({ rating, className = "h-4 w-4" }) {
  return (
    <span className="flex" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <StarIcon key={n} className={`${className} ${n <= Math.round(rating) ? "text-amber-500" : "text-cement-200"}`} />)}
    </span>
  );
}

function ReviewForm({ product, onSaved, onCancel }) {
  const { user } = useAuth();
  const name = useId();
  const commentId = useId();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return setError("Write a few words about the product first.");
    setError("");
    setSaving(true);
    try {
      const res = await authFetch(REVIEWS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, rating, comment: comment.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || "Your review couldn't be saved. Try again.");
      onSaved(data);
    } catch {
      setError("Your review couldn't be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="bc-rise-in mt-4 space-y-4 rounded-2xl bg-cement-50 p-4 sm:p-5">
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-navy-950">Your rating</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="relative flex h-11 w-11 cursor-pointer items-center justify-center">
              <input type="radio" name={name} value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} className="peer absolute inset-0 cursor-pointer opacity-0" />
              <StarIcon className={`h-7 w-7 rounded peer-focus-visible:outline-2 peer-focus-visible:outline-brand-600 ${n <= rating ? "text-amber-500" : "text-cement-200"}`} />
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={commentId} className="mb-1.5 block text-sm font-semibold text-navy-950">Your experience</label>
        <textarea
          id={commentId} rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)}
          placeholder="Share your experience with the quality, the packing and the delivery"
          className="block w-full rounded-xl border border-cement-200 bg-white p-3 text-base outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10 sm:text-[15px]"
        />
        <p className="mt-1.5 text-[13px] text-slate-600">Your review is shown with your account name{user?.name ? `, ${user.name}` : ""}.</p>
      </div>
      {error && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="h-11 cursor-pointer rounded-xl bg-brand-600 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98] disabled:opacity-60">
          {saving ? "Saving…" : "Submit Review"}
        </button>
        <button type="button" onClick={onCancel} className="h-11 cursor-pointer rounded-xl px-4 text-[15px] font-semibold text-slate-700 hover:bg-cement-200">Cancel</button>
      </div>
    </form>
  );
}

/** What customers said about a product, and a form for those who have received it */
export default function ProductReviews({ product, reviews, rating, onAdd }) {
  const { user } = useAuth();
  const { orders } = useOrders();
  const openLogin = useOpenLogin();
  const [writing, setWriting] = useState(false);
  const [thanked, setThanked] = useState(false);
  const isCustomer = String(user?.role || "").toLowerCase() === "customer";
  const reviewedKey = `buildcity_reviewed_${user?.id}_${product.id}`;
  const canWrite = isCustomer && hasReceived(orders, product) && !writing && !thanked && localStorage.getItem(reviewedKey) !== "true";

  const saved = (review) => {
    onAdd(review);
    setWriting(false);
    setThanked(true);
    try {
      localStorage.setItem(reviewedKey, "true");
    } catch { /* the server also allows one review only */ }
  };

  const button = "h-11 shrink-0 cursor-pointer rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]";
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="reviews-title" className="display text-[24px] text-navy-950 lg:text-[30px]">Reviews</h2>
          {rating ? (
            <p className="mt-1 flex items-center gap-2 text-sm text-slate-600 tabular-nums"><Stars rating={rating.average} /> {rating.average} from {rating.count}</p>
          ) : (
            <p className="mt-1 text-sm text-slate-600">No reviews yet</p>
          )}
        </div>
        {canWrite && <button type="button" onClick={() => setWriting(true)} className={button}>Write a review</button>}
        {!user && <button type="button" onClick={() => openLogin()} className={button}>Log in to review</button>}
      </div>
      {!canWrite && !writing && !thanked && <p className="mt-1 text-[13px] text-slate-600">Customers can review a product once it has been delivered to them.</p>}

      {thanked && <p role="status" className="bc-fade-in mt-4 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800">Thanks! Your review is now live.</p>}
      {writing && <ReviewForm product={product} onSaved={saved} onCancel={() => setWriting(false)} />}

      {reviews.length > 0 && (
        <ul className="mt-4 divide-y divide-cement-200">
          {reviews.map((r) => (
            <li key={r.id} className="py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars rating={r.rating} className="h-3.5 w-3.5" />
                <span className="text-sm font-semibold text-navy-950">{r.name}</span>
                {r.createdAt && <span className="text-[13px] text-slate-600">{reviewDate(r.createdAt)}</span>}
              </div>
              <p className="selectable-text mt-1.5 whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-700">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
