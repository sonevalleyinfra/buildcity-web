// The one place for BuildCity's contact numbers. Customers and shops may call either number.
export const SUPPORT_PHONES = [
  { href: "tel:+919956886527", display: "99568 86527" },
  { href: "tel:+916291782061", display: "62917 82061" },
];
export const SUPPORT_PHONES_TEXT = SUPPORT_PHONES.map((p) => p.display).join(" or ");
export const SUPPORT_WHATSAPP_NUMBER = "919956886527";
export const whatsAppLink = (text) => `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
