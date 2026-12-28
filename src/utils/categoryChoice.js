// The Categories page keeps what the customer chose in the address, so Back, refresh and a shared link return to it.

export const chosenCategory = (params) => ({ cat: params.get("cat") || "All", sub: params.get("sub") || "All" });

// The address after a new choice. "All" is the default and is left out. Choosing a category clears the sub-category.
export function withChoice(params, { cat, sub, sort }) {
  const next = new URLSearchParams(params);
  const put = (key, value) => (value && value !== "All" ? next.set(key, value) : next.delete(key));
  if (cat !== undefined) {
    put("cat", cat);
    next.delete("sub");
  }
  if (sub !== undefined) put("sub", sub);
  if (sort !== undefined) put("sort", sort);
  return next;
}
