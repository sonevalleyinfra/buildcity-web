// Combining a customer's saved carts (this device, guest cart, server) without losing what they do meanwhile.

const byId = (items) => new Map((items || []).filter((i) => i && i.id).map((i) => [i.id, i]));

// Every line from every cart once. Details come from the earliest list, quantity is the highest one.
export function mergeCarts(...lists) {
  const merged = new Map();
  for (const list of lists) {
    for (const [id, item] of byId(list)) {
      const existing = merged.get(id);
      merged.set(id, existing ? { ...existing, qty: Math.max(Number(existing.qty) || 1, Number(item.qty) || 1) } : item);
    }
  }
  return [...merged.values()];
}

// The server's cart has arrived. `shown` is what the customer saw when loading began, `current` is what they see now:
// whatever differs between the two was done while waiting, and has to survive the merge.
export function finishCartLoad({ server, shown, current }) {
  const before = byId(shown);
  const now = byId(current);
  const result = [];
  for (const line of mergeCarts(server, shown)) {
    const was = before.get(line.id);
    const is = now.get(line.id);
    now.delete(line.id);
    if (was && !is) continue; // removed while waiting
    if (!is || is === was) result.push(line);
    else if (!was) result.push({ ...is, qty: (Number(line.qty) || 1) + (Number(is.qty) || 1) }); // added on top of the server's line
    else result.push({ ...line, ...is, qty: is.qty === was.qty ? line.qty : is.qty });
  }
  return [...result, ...now.values()];
}

// Changes made on this device that the server never confirmed, applied to the cart it sent.
// `mayHave` is what the server could still hold from before them, `mine` is this device's cart.
export function keepUnsaved({ server, mayHave, mine }) {
  const before = byId(mayHave);
  const now = byId(mine);
  return (server || []).flatMap((line) => {
    const was = before.get(line?.id);
    if (!was) return [line]; // from another device
    const is = now.get(line.id);
    if (!is) return []; // removed here
    return [is.qty === was.qty ? line : { ...line, qty: is.qty }];
  });
}
