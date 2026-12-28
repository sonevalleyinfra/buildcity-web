import { API_BASE_URL, BACKEND_DIRECT_URL, WEB_URL } from "./api";
import { loginPathAt } from "../utils/loginPath";
import { Capacitor } from "@capacitor/core";
import { createRequestIds } from "../utils/requestId";

const requestIds = createRequestIds();

const TOKEN_KEY = "buildcity_token";
const AUTH_KEY = "buildcity_auth";

/**
 * Saves authenticated JWT to localStorage
 */
export const saveToken = (token) => {
  if (token && typeof token === "string") {
    try {
      localStorage.setItem(TOKEN_KEY, token.trim());
    } catch {}
  }
};

/**
 * Retrieves current JWT from localStorage
 */
export const getToken = () => {
  try {
    const direct = localStorage.getItem(TOKEN_KEY);
    if (direct && direct.trim()) return direct.trim();
    const auth = localStorage.getItem(AUTH_KEY);
    if (auth) {
      const parsed = JSON.parse(auth);
      if (parsed?.token && typeof parsed.token === "string" && parsed.token.trim()) {
        const clean = parsed.token.trim();
        try {
          localStorage.setItem(TOKEN_KEY, clean);
        } catch {}
        return clean;
      }
    }
    return "";
  } catch {
    return "";
  }
};

/**
 * Removes JWT from localStorage
 */
export const clearToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
};

/**
 * Authenticated Fetch Wrapper:
 * - Automatically prefixes API_BASE_URL for relative paths
 * - Automatically routes through Vercel edge reverse-proxy on web
 * - Implements dual-gateway fallback (Vercel Proxy <-> direct backend) on network/DNS drops
 * - Automatically injects Authorization: Bearer <token>
 * - Default Content-Type: application/json (unless FormData)
 * - Handles 401 Unauthorized by retrying direct backend gateway (in case proxy/redirect stripped Authorization header) and syncing AuthContext state if genuinely expired
 */
export const authFetch = async (path, options = {}) => {
  let primaryUrl = path.startsWith("http://") || path.startsWith("https://")
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;

  // In web browsers, if primaryUrl was explicitly prefixed with the direct backend domain,
  // normalize it to relative /api/v1/... so it routes through Vercel edge reverse proxy.
  if (
    typeof window !== "undefined" &&
    !Capacitor.isNativePlatform() &&
    primaryUrl.includes(BACKEND_DIRECT_URL)
  ) {
    primaryUrl = primaryUrl.replace(BACKEND_DIRECT_URL, "");
    if (!primaryUrl.startsWith("/")) primaryUrl = `/${primaryUrl}`;
  }

  const token = getToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  // If body is not FormData and Content-Type is not explicitly set, set application/json
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  // A change is resent below when its answer gets lost: the id lets the server recognise it and not do it twice
  const method = (options.method || "GET").toUpperCase();
  // PUT and PATCH set a value, so twice is harmless; an old id there would bring back an old answer after a newer save.
  const isChange = (method === "POST" || method === "DELETE") && !(options.body instanceof FormData);
  if (isChange) headers.set("X-Request-Id", requestIds.idFor(method, path, options.body || ""));

  let response;
  try {
    response = await fetch(primaryUrl, {
      ...options,
      headers,
    });
  } catch {
    // If primary URL failed (e.g. Failed to fetch due to DNS/network drop),
    // attempt automatic failover to the secondary gateway!
    let fallbackUrl = null;
    if (primaryUrl.startsWith("/")) {
      fallbackUrl = `${BACKEND_DIRECT_URL}${primaryUrl}`;
    } else if (primaryUrl.includes(BACKEND_DIRECT_URL)) {
      fallbackUrl = primaryUrl.replace(BACKEND_DIRECT_URL, WEB_URL);
    } else if (primaryUrl.includes(WEB_URL)) {
      fallbackUrl = primaryUrl.replace(WEB_URL, BACKEND_DIRECT_URL);
    }

    if (fallbackUrl && fallbackUrl !== primaryUrl) {
      try {
        response = await fetch(fallbackUrl, {
          ...options,
          headers,
        });
      } catch {
        throw new Error("Unable to connect to BuildCity servers. Please check your internet connection or try again.");
      }
    } else {
      throw new Error("Unable to connect to BuildCity servers. Please check your internet connection or try again.");
    }
  }

  // 502-504 come from the servers in between, or say "still busy": the change may have been done, so its id is kept
  if (isChange && ![502, 503, 504].includes(response.status)) requestIds.answered(method, path, options.body || "");

  // If 401 occurs even though we had a token, a domain redirect (e.g. www.buildcity.in <-> buildcity.in on APK/Web)
  // may have stripped the Authorization header. Retry directly against the direct backend once before declaring token invalid.
  if (
    response.status === 401 &&
    token &&
    typeof window !== "undefined" &&
    !window.location.hostname.includes("localhost") &&
    !primaryUrl.includes(BACKEND_DIRECT_URL)
  ) {
    const apiPath = primaryUrl.startsWith("http")
      ? primaryUrl.replace(/^https?:\/\/[^/]+/, "")
      : primaryUrl;
    const directBackendUrl = `${BACKEND_DIRECT_URL}${apiPath.startsWith("/") ? "" : "/"}${apiPath}`;
    try {
      const retryRes = await fetch(directBackendUrl, {
        ...options,
        headers,
      });
      if (retryRes.status !== 401) {
        return retryRes;
      }
      response = retryRes;
    } catch {}
  }

  // If 401 Unauthorized occurs, verify if it's a genuine session expiry before clearing local credentials
  if (response.status === 401 && token) {
    const isAuthVerifyCall = primaryUrl.includes("/api/v1/users/me");
    let isExplicitExpiry = false;

    try {
      const cloned = response.clone();
      const body = await cloned.json().catch(() => null);
      if (body?.invalidSession || (body?.error && String(body.error).toLowerCase().includes("session expired"))) {
        isExplicitExpiry = true;
      }
    } catch {}

    // Only purge credentials and redirect if server explicitly confirmed expired session or /users/me verification failed
    if (isExplicitExpiry || isAuthVerifyCall) {
      clearToken();
      try {
        localStorage.removeItem(AUTH_KEY);
      } catch {}

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("buildcity_auth_expired"));
      }

      // Only force redirect if actively inside a protected partner dashboard route
      if (
        typeof window !== "undefined" &&
        (window.location.pathname.startsWith("/admin") ||
         window.location.pathname.startsWith("/vendor") ||
         window.location.pathname.startsWith("/dr"))
      ) {
        window.location.href = loginPathAt(window.location.pathname);
      }
    }
  }

  return response;
};
