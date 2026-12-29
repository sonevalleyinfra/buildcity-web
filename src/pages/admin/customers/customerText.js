import { realName } from "../../../utils/customerName.js";

/** A customer's name, or what is known of someone who never gave one */
export const customerName = (customer) => realName(customer?.name) || "No name given";

export const addressText = (a) => (a ? [a.street, a.city, a.pincode].filter(Boolean).join(", ") : "");
