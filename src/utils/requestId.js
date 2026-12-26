// The id a change is sent with. The server does a change once per id, so a request that is sent again because its
// answer never arrived must carry the id it had. After an answer, the same change is a new one and gets a new id.
const newId = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

export function createRequestIds() {
  const unanswered = new Map();
  return {
    idFor(method, path, body) {
      const key = `${method} ${path} ${body}`;
      if (!unanswered.has(key)) unanswered.set(key, newId());
      return unanswered.get(key);
    },
    answered(method, path, body) {
      unanswered.delete(`${method} ${path} ${body}`);
    },
  };
}
