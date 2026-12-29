// The conversation with the assistant as the page keeps it, oldest first:
// { role: "user", text, photo?: true, preview? } and { role: "assistant", answer }. The server saves nothing, so every
// question goes there together with the turns before it. The browser forgets them when the tab closes or on logout.
const KEY = "buildcity_ask";
const MAX_SENT = 12;
const MAX_KEPT = 30;

const isTurn = (t) => (t?.role === "user" && typeof t.text === "string") || (t?.role === "assistant" && typeof t.answer?.reply === "string");

/** Without a question at the end that never got its answer */
export const answered = (turns) => (turns.at(-1)?.role === "user" ? turns.slice(0, -1) : turns);

/** The turns the server needs. A photo is sent once; later it is only mentioned. */
export const turnsToSend = (turns) =>
  turns.slice(-MAX_SENT).map((t) => (t.role === "user" ? { role: "user", text: t.text, ...(t.photo ? { photo: true } : {}) } : { role: "assistant", answer: t.answer }));

export function savedTurns(store = globalThis.sessionStorage) {
  try {
    const turns = JSON.parse(store.getItem(KEY));
    return Array.isArray(turns) && turns.every(isTurn) ? answered(turns) : [];
  } catch {
    return [];
  }
}

export function saveTurns(turns, store = globalThis.sessionStorage) {
  const kept = answered(turns).slice(-MAX_KEPT);
  // Every kept answer has its question
  if (kept[0]?.role === "assistant") kept.shift();
  try {
    if (kept.length === 0) store.removeItem(KEY);
    else store.setItem(KEY, JSON.stringify(kept.map(({ preview: _photo, ...turn }) => turn)));
  } catch {}
}

export const forgetTurns = (store = globalThis.sessionStorage) => saveTurns([], store);
