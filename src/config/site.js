import { Capacitor } from "@capacitor/core";
import { WEB_URL } from "./api";

/** The address to share for a page. The phone apps run from their own files, so they share the website's address. */
export const shareUrl = (path) => `${Capacitor.isNativePlatform() ? WEB_URL : window.location.origin}${path}`;

/** Opens WhatsApp to send this text to anyone (to reach BuildCity itself: whatsAppLink in support.js) */
export const whatsAppShare = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
