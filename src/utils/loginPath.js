// Which sign-in page someone belongs on: admins, partners (vendors and DRs) and customers each have their own.
export const ADMIN_LOGIN = "/admin/login";
export const PARTNER_LOGIN = "/vendor/login";
export const CUSTOMER_LOGIN = "/login";

/** Where to go after logging this user out */
export function loginPathFor(user) {
  const role = (user?.role || "").toLowerCase();
  if (role === "admin") return ADMIN_LOGIN;
  if (role === "vendor" || role === "dr" || user?.vendorInfo || user?.vendorId || user?.drInfo) return PARTNER_LOGIN;
  return CUSTOMER_LOGIN;
}

/** The sign-in page for the part of the website that this address is in */
export function loginPathAt(pathname) {
  if (/^\/admin(\/|$)/.test(pathname)) return ADMIN_LOGIN;
  if (/^\/(vendor|dr)(\/|$)/.test(pathname)) return PARTNER_LOGIN;
  return CUSTOMER_LOGIN;
}
