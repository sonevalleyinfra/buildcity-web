// Official BuildCity Legal Policies & Company Compliance Information
// From BuildCity's regulatory documentation. The refund sections were corrected with the owner's approval on 26 December 2026.

import { WEB_URL } from "../config/api";
import { SUPPORT_PHONES_TEXT } from "../config/support";

export const COMPANY_CONTACT = {
  companyName: "BuildCity",
  tagline: "India's Leading B2B & B2C Construction & Building Materials Platform",
  website: `${WEB_URL}/`,
  email: "sonevalleyinfra@gmail.com",
  address: "Ganeshpuri Colony, Suswahi, Chitaipur",
  city: "Varanasi",
  state: "Uttar Pradesh",
  grievanceOfficer: {
    name: "Aishwarya",
    designation: "Grievance Officer",
    contact: "6291782061",
    email: "sonevalleyinfra@gmail.com",
  },
};

export const POLICIES = {
  refund: {
    id: "refund",
    slug: "refund",
    title: "Return & Refund Policy",
    subtitle: "Simple, transparent, and prompt customer returns and refunds",
    lastUpdated: "December 2026",
    sections: [
      {
        heading: "Overview",
        content:
          "At BuildCity, we aim to provide a simple and transparent return and refund experience for all our retail, commercial, and enterprise construction material buyers.",
      },
      {
        heading: "Returns Eligibility",
        content:
          "Returns and refund requests are accepted within 7-10 Days of delivery in the following cases:\n• Product quality issues\n• Damaged products upon arrival\n• Missing products or quantities\n• Wrong product delivered against confirmed order specifications",
      },
      {
        heading: "Important Note on Return Eligibility",
        content:
          "Returns are not accepted for incorrect, excess, or unwanted orders when there is no issue with the product. Eligible products should be unused and in original packaging, wherever applicable.",
      },
      {
        heading: "Refund Settlement Process",
        content:
          "Once a return is approved after inspection, the value of the returned products is refunded in cash by a BuildCity representative. Wallet money used on the returned products goes back to the BuildCity wallet. Cashback already received for them is adjusted in the refund. The delivery charge is not refundable.",
      },
      {
        heading: "Refund Timeline",
        content:
          "The refund is made after the products have been inspected and the return is approved. Money returned to the BuildCity wallet appears in the app as soon as the return is recorded.",
      },
      {
        heading: "How to Request a Return / Refund",
        content:
          `Contact BuildCity within the return period and tell us the order number and the problem:\n• Call ${SUPPORT_PHONES_TEXT}\n• Or open the order in My Orders and tap WhatsApp to send us the details and photos.`,
      },
      {
        heading: "Refunds Only Through BuildCity",
        content:
          "Refunds are made only for returns approved by BuildCity. Please do not accept or arrange a refund privately with a driver or shop, because it will not be recorded on your order.",
      },
    ],
  },

  privacy: {
    id: "privacy",
    slug: "privacy",
    title: "Privacy Policy",
    subtitle: "Our strict commitment to protecting your personal & business information",
    lastUpdated: "December 2026",
    sections: [
      {
        heading: "Privacy Commitment",
        content:
          "At BuildCity, we respect your privacy and are committed to protecting your personal and transaction information with high-standard security measures.",
      },
      {
        heading: "Information We Collect",
        content:
          "We may collect the following details to service your construction material orders:\n• Name, mobile number, and email address\n• Delivery site address and billing address\n• Order, payment, and transaction details\n• Information provided while using our web and mobile applications",
      },
      {
        heading: "How We Use Your Information",
        content:
          "Your information may be used strictly to:\n• Process, pack, and deliver your site material orders\n• Provide customer support and dispatch coordination\n• Send real-time order updates, OTPs, and delivery notifications\n• Improve our products, catalogue offerings, and platform services\n• Prevent fraudulent activities and maintain platform security",
      },
      {
        heading: "Information Sharing & Third Parties",
        content:
          "We do not sell or rent your personal information to any third party. Information may only be shared with trusted service providers such as verified payment gateways, licensed delivery partners, and technology infrastructure providers solely when required to fulfill our services.",
      },
      {
        // What the assistant really does with a question: server/src/assistant. Change both together.
        heading: "Ask BuildCity (AI Assistant)",
        content:
          "When you use Ask BuildCity, your question or photo, the earlier questions and answers of that conversation, and today's price list of your district are sent to Anthropic, a company in the USA whose AI writes the answer. We do not send your name, address, or orders, and we take out mobile numbers and OTPs that we recognise in your text.\n" +
          "• BuildCity does not save your questions or photos. The conversation stays in your browser until you close the tab, start again, or log out.\n" +
          "• Photos are made smaller on your device first. This also removes the place and time stored in the photo.\n" +
          "• Anthropic may keep what it receives for up to 30 days, or longer where the law or its safety rules require it.\n" +
          "• If you report an answer, the question and the answer are sent to our team, who check them.\n" +
          "Please do not send passwords, OTPs, bank details, or other people's personal information. Answers can be wrong. The price in your cart and at checkout is the one that applies.",
      },
      {
        heading: "Data Security",
        content:
          "We use reasonable industry-standard administrative and technical security measures to protect your personal information from unauthorized access, misuse, alteration, or disclosure.",
      },
      {
        heading: "Payment Security",
        content:
          "Payment information is processed securely through authorized payment gateways. BuildCity does not unnecessarily store sensitive payment credentials such as debit/credit card CVVs, passwords, or banking PINs.",
      },
      {
        heading: "Your Privacy Rights & Choices",
        content:
          "You may contact us at any time to request review, correction, or update of your personal information, subject to applicable regulatory requirements.",
      },
      {
        heading: "Account and Associated Data Deletion Policy",
        content:
          "BuildCity provides all users and partner vendors with complete control over their personal data.\n\n" +
          "• How to Request Account Deletion:\n" +
          "Users and vendors can request permanent deletion of their BuildCity account and associated data by sending an email from their registered email address or mobile number to sonevalleyinfra@gmail.com with the subject line 'Account Deletion Request' or by contacting our Grievance Officer at +91 6291782061.\n\n" +
          "• Types of Data That Will Be Deleted:\n" +
          "Upon verification, we will permanently purge your login credentials, user profile information (name, email, phone number), uploaded store listings, product catalogues, and personal preferences from our active systems within 30 days.\n\n" +
          "• Data Retention Period & Exceptions:\n" +
          "Completed commercial order invoices, payment transaction receipts, and GST/statutory compliance logs will be retained for the minimum statutory period strictly required under applicable Indian laws, tax regulations, and accounting standards.",
      },
      {
        heading: "Contact for Privacy Matters",
        content:
          `For any privacy-related queries or grievances, contact:\nBuildCity Customer Support\nEmail: sonevalleyinfra@gmail.com\nPhone: ${SUPPORT_PHONES_TEXT}\nAddress: Ganeshpuri Colony, Suswahi, Chitaipur`,
      },
    ],
  },

  terms: {
    id: "terms",
    slug: "terms",
    title: "Terms & Conditions",
    subtitle: "Standard operating terms governing access and purchase on BuildCity",
    lastUpdated: "September 2026",
    sections: [
      {
        heading: "1. About BuildCity",
        content:
          "BuildCity is a specialized B2B & B2C online platform offering construction and building materials from various suppliers, vendors, and brands to retailers, dealers, individual customers, contractors, builders, government builders, and other commercial users.",
      },
      {
        heading: "2. Registration & Account",
        content:
          "Users must register or login to use BuildCity services. Users are responsible for providing accurate and truthful information. Fake, misleading, or incorrect information may result in immediate account suspension/termination and legal action where applicable.",
      },
      {
        heading: "3. Products & Orders",
        content:
          "Product details, prices, availability, and technical specifications may change from time to time. Orders placed through BuildCity are automatically processed and confirmed, subject to real-time product availability at regional supply hubs.",
      },
      {
        heading: "4. Order Cancellation",
        content:
          "Customers can cancel an order before dispatch. No reason is required for pre-dispatch cancellation. After material dispatch has commenced, cancellation may not be available.",
      },
      {
        heading: "5. Payment Terms",
        content:
          "Currently, BuildCity accepts Cash on Delivery (COD) only. No credit, udhaar, or unverified credit-limit facility is provided on the platform.",
      },
      {
        heading: "6. Delivery",
        content:
          "BuildCity provides delivery within the applicable district and serviceable coverage zone. Delivery charges, if applicable, are payable by the customer. Delivery time may vary depending on product availability and operational conditions.",
      },
      {
        heading: "7. Return & Refund",
        content:
          "Eligible returns and refunds can be requested within 7–10 days, subject to BuildCity's Return & Refund Policy and applicable product conditions.",
      },
      {
        heading: "8. Rewards & Offers",
        content:
          "BuildCity may provide promotional rewards, volume discounts, coupons, or benefits. BuildCity reserves the right to modify, suspend, or withdraw such benefits and their governing terms at any time.",
      },
      {
        heading: "9. Prohibited Activities",
        content:
          "Users must not provide false information, place fraudulent or fictitious orders, misuse the platform, attempt unauthorized system access, reverse-engineer code, or use BuildCity services for unlawful activities.",
      },
      {
        heading: "10. Account Suspension & Termination",
        content:
          "BuildCity may suspend or terminate user accounts for fraudulent activity, incorrect information, misuse of services, violation of these Terms, or other legitimate operational reasons. Legal action may also be initiated where applicable.",
      },
      {
        heading: "11. Intellectual Property",
        content:
          "BuildCity's trade name, logo, website, application, UI design, content, graphics, and other proprietary materials may not be copied, reproduced, scraped, or used without prior written authorization.",
      },
      {
        heading: "12. Changes to Terms",
        content:
          "BuildCity may update these Terms & Conditions periodically. Continued use of the platform after updates constitutes acceptance of the modified Terms.",
      },
      {
        heading: "13. Governing Law & Jurisdiction",
        content:
          "These Terms & Conditions shall be governed by and construed in accordance with the applicable laws of the Republic of India.",
      },
      {
        heading: "14. Grievance Redressal Officer",
        content:
          "In accordance with the Information Technology Act and rules made thereunder, the contact details of the Grievance Officer are provided below:\n• Name: Aishwarya\n• Designation: Grievance Officer\n• Contact Phone: 6291782061\n• Official Email: sonevalleyinfra@gmail.com",
      },
      {
        heading: "15. Contact Information",
        content:
          "BuildCity Corporate Office\nWebsite: " + WEB_URL + "/\nAddress: Ganeshpuri Colony, Suswahi, Chitaipur\nEmail: sonevalleyinfra@gmail.com\n\nBy registering, accessing, or using BuildCity, all users agree to these Terms & Conditions.",
      },
    ],
  },

  shipping: {
    id: "shipping",
    slug: "shipping",
    title: "Shipping & Delivery Policy",
    subtitle: "Transparent delivery schedules, district fulfillment, and site dispatch rules",
    lastUpdated: "September 2026",
    sections: [
      {
        heading: "1. Order Processing & Confirmation",
        content:
          "BuildCity aims to process orders as quickly as possible. Orders require a minimum processing time of 2 hours. After processing, BuildCity will make reasonable efforts to deliver the order as quickly as possible based on the delivery distance, location, product availability, and operational conditions.",
      },
      {
        heading: "2. Delivery Timeframe",
        content:
          "• Deliveries are made between 8:00 AM and 8:00 PM.\n• Delivery is available 7 days a week.\n• Delivery time may vary depending on the delivery distance and other operational factors.\n• BuildCity provides delivery within the applicable district / serviceable area.",
      },
      {
        heading: "3. Delivery Charges",
        content:
          "BuildCity provides free delivery within its applicable district / serviceable area for eligible orders. Customers are not charged any separate delivery or shipping fee for eligible orders. Delivery availability may depend on the serviceable location and operational conditions.",
      },
      {
        heading: "4. Live Order Tracking",
        content:
          "BuildCity provides live order tracking, allowing customers to track the status, stages, and movement of their order through the available tracking facility on the platform.",
      },
      {
        heading: "5. Order Cancellation & Re-order",
        content:
          "An order may be cancelled when delivery cannot be completed due to the customer's unavailability or other applicable site delivery circumstances. If the customer places the order again, the applicable amount / eligible delivery adjustment from the cancelled order may be adjusted against the new order, subject to BuildCity's applicable process and verification.",
      },
      {
        heading: "6. Delivery Attempts",
        content:
          "BuildCity will make one delivery attempt for an order. If the customer is unavailable or the delivery cannot be completed during the first attempt, no second delivery attempt will be made. The order may be cancelled in such circumstances.",
      },
      {
        heading: "7. Customer Responsibility",
        content:
          "Customers are responsible for providing a correct and complete delivery address, landmark, and active contact phone number, and for being available to receive the building material order during the scheduled delivery window.",
      },
      {
        heading: "8. Returns & Refunds",
        content:
          "For information regarding returns and refunds, please refer to the BuildCity Return & Refund Policy. Eligible return/refund requests are subject to the applicable policy and product conditions.",
      },
      {
        heading: "9. Contact Us & Policy Updates",
        content:
          "For any questions or concerns regarding delivery or this Shipping Policy, please contact:\nBuildCity Support\nWebsite: www.buildcity.in\nAddress: Ganeshpuri Colony, Suswahi, Chitaipur.\nEmail: sonevalleyinfra@gmail.com\nGrievance Officer: Aishwarya\nContact: 6291782061.\n\nPolicy Updates: BuildCity may update or modify this Shipping Policy from time to time. Any updated version will be made available through the BuildCity website or application.",
      },
    ],
  },
};
