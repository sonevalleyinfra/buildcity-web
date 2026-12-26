// One rule for every save: wait for the server. Resolves with what it saved, or throws an Error whose message
// can be shown as it is. Nothing on screen changes before this resolves, so a failed save leaves the old value.
// send: (path, options) => Promise<Response>. The app's version is saveToServer in config/saveToServer.js.
export function createSave(send) {
  return async (method, path, body) => {
    let res;
    try {
      res = await send(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    } catch {
      throw new Error("Not saved. We couldn't reach the server. Check your internet and try again.");
    }
    const data = await res.json().catch(() => null);
    if (res.ok) return data;
    throw Object.assign(new Error(data?.error || data?.message || `Not saved. Please try again. (Error ${res.status})`), { code: data?.code, status: res.status });
  };
}
