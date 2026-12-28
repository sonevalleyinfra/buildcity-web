import { Capacitor } from "@capacitor/core";

export const SITE_URL = "https://www.buildcity.in";

/** The address to share for a page. The phone apps run from their own files, so they share the website's address. */
export const shareUrl = (path) => `${Capacitor.isNativePlatform() ? SITE_URL : window.location.origin}${path}`;

/** Opens WhatsApp to send this text to anyone (to reach BuildCity itself: whatsAppLink in support.js) */
export const whatsAppShare = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
