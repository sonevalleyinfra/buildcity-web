# BuildCity — Design System & UI/UX Guidelines

**Design philosophy:** the landing page is a shop window: offers, categories, brands and products in white cards. Behind it, every page shows the day's price first, big enough to read in the sun, and keeps everything around it quiet.
Built for home owners, masons and contractors on low-cost phones, half of them reading Hindi.

---

## 1. Colour (`src/index.css`)

| Token | Hex | For |
| :--- | :--- | :--- |
| `navy-950` | `#0F172A` | Text, the rate board, a chosen chip or tab, the 2 px rule above a list |
| `brand-600` | `#C2410C` | The one main action of a screen, totals, Hindi names, links (`brand-700`) |
| `cement-50 / 100 / 200` | `#F5F6F8` `#EDEFF2` `#DDE1E7` | Tiles behind pictures, quiet buttons, hairlines |
| white | `#FFFFFF` | Every page but the landing page |
| `surface` | `#F8FAFC` | The ground of the landing page, under its white cards |
| emerald, amber, rose | Tailwind 600–700 | Only a state: delivered or saved, waiting, failed or cancelled |

No gradients, no coloured shadows, no second accent. Text on white is at least `slate-600`.

## 2. Type

- **Anek Latin** for headings (`display`) and prices (`rate`), **Inter** for everything else, **Anek Devanagari** for the Hindi names (`hindi`). The landing page uses Inter, except for the names on its category tiles.
- The Hindi font file holds only the words in `src/data/hindiWords.js`. After adding one, build the fonts again (`src/assets/fonts/README.md`). Any other Hindi text uses the phone's own font.
- Prices and quantities use `rate`, which has figures of equal width; other numbers get `tabular-nums`.
- Sentence case. No capitals for labels, no small line above a heading, no single coloured word in a heading.

## 3. Pages

**The landing page** (`src/pages/public/Home.jsx`, parts in `src/components/home/`) has a look of its own, which the owner chose on 29 December 2026. Keep it, and don't bring it to other pages:

- The admin's banners on top, then the buttons "Aaj ka rate" and "Home price calculator", then categories, brands, services and the best offers.
- White cards (`rounded-2xl bg-white ring-1 ring-slate-200/80`) that lift a little under the mouse, round brand logos, outlined buttons (`OfferCard.jsx`).
- The categories are large grey tiles, the name on the left and the picture in the corner: the same part as on Search (`src/components/ShopByCategory.jsx`). The owner asked for them here on 29 December 2026. Only what is on sale has a tile; the rest is named in one line below.
- A brand that isn't on sale here yet is shown pale and marked "Soon".
- Rates and the calculator stay on their own pages. The buttons to them are on the first screen of a phone.

**Every other page:**

- The price comes first on a card, then the pack, then the name.
- A list starts with a 2 px navy rule and has hairlines between its rows. No boxes in boxes.
- One loud thing on a page: the rate board on "Aaj ka rate" (`/rates`), the price panel on "Home price calculator" (`/calculator`), and on "Ask BuildCity" the slip (`src/components/ask/ListSlip.jsx`), a list written by hand with today's prices typed next to it.
- Phones: one main button at the bottom of the screen where a decision is due (product, cart, checkout, assistant), and the bottom bar gives way to it.

## 4. Touch and movement

Every interactive button, pill, and card must obey tactile mobile standards:
- **Active Scale Feedback:** `active:scale-[0.98] transition-all duration-150` on all primary and secondary buttons.
- **Minimum Touch Target:** Buttons and counter controls must never be smaller than $36\text{px} \times 36\text{px}$ (preferably $44\text{px}$ on mobile).
- **Disabled State:** `disabled:opacity-45 disabled:pointer-events-none cursor-not-allowed`.
- **Loading Spinners:** Every async action button (`Place Order`, `Confirm Return`, `Save Product`) must render an inline `<Spinner className="h-4 w-4" />` with disabled state to prevent duplicate submissions.

---

## 5. Shared parts: use these before drawing something new

| For | Part |
| :--- | :--- |
| Partner and admin buttons, fields, switches, chips, status badges, empty states | `src/pages/vendor/ui/primitives.jsx` |
| A form in a sheet, with its save button, error and "leave without saving?" | `src/components/ui/FormSheet.jsx` |
| One choice of a few, or several | `src/components/ui/Choices.jsx` |
| A sheet or dialog on the storefront | `src/components/ui/SlideSheet.jsx` |
| A question or a message that has to be answered | `useAlert()` (`showAlert`, `showConfirm`), never `window.alert` |
| A short "saved" message | `src/components/ui/useNotice.jsx` |
| Products | `ProductCard.jsx`, `ProductGrid.jsx`; on the landing page `home/OfferCard.jsx`. Both get what they say and do from `useProductCard.js` |
| A product's photo | `src/components/ui/ProductPhoto.jsx`, which shows the material when the photo is gone |
| The top bar on phones | `src/components/ui/MobileHeader.jsx` |
| Icons | `src/components/ui/Icons.jsx`, no emoji |

A field has its label above it, and an error stands under the field it is about. Status words and colours come from `StatusBadge`
and `utils/orderProgress.js`, so an order is called the same everywhere.

---

## 6. Never

1. Neon, glows, gradients as decoration, floating 3D pictures, sparkles for AI.
2. `window.alert()` or `window.confirm()`.
3. A page that scrolls sideways on a phone, from 320 px.
4. A price, stock or delivery time that isn't in the data.
