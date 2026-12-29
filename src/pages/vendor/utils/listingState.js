/** Approved, but switched off by the vendor */
export const isDisabled = (p) => (p.approvalStatus || "APPROVED") === "APPROVED" && p.isActive === false;

/** APPROVED, PENDING_REVIEW or REJECTED. Listings from before reviews existed have no status of their own. */
export const reviewStatus = (p) => p.approvalStatus || (p.isActive ? "APPROVED" : "PENDING_REVIEW");

/** What the status badge shows */
export const listingStatus = (p) => (isDisabled(p) ? "DISABLED" : p.approvalStatus);

const rank = (p) => (isDisabled(p) ? 2 : (p.approvalStatus || "APPROVED") === "APPROVED" ? 0 : 1);

/** Live products first, then in review or rejected, then disabled; otherwise the order they came in */
export const liveFirst = (products) => [...products].sort((a, b) => rank(a) - rank(b));
