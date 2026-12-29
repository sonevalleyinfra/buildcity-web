# BuildCity — Business Rules & Calculation Specifications

> **Notice to Developers & AI Agents:** The rules defined in this document are **hard-locked business logic**. Do NOT modify or invert the formulas without explicit written confirmation from the product owner.

---

## 1. DR Return & Refund Desk Mathematical Formulation

When a delivered order undergoes a full or partial return at the DR Return Desk (`src/pages/dr/returns/` / `POST /api/v1/returns`), the calculations follow a strict 3-step formula.

### Rule 1.1: Non-Refundable Delivery Charge
- **Delivery Charge (`order.deliveryFee`) is strictly NON-REFUNDABLE.**
- Reason: Transport and vehicle costs are incurred at site delivery and cannot be recovered from the logistics partner or driver.

### Rule 1.2: Whole Rupee (Bina Paisa) Rounding Standard
- All amounts on site and in returns must use **whole rupees (`Math.round`)**.
- No decimal paise (`.4`, `.18`, `.22`, `.6`) are ever presented to customers or logged in settlement records.

### Rule 1.3: Complete Return Math Breakdown (3-Box System)

Given:
- **$M$**: Returned Material Value (e.g., ₹488)
- **$D$**: Delivery Charge (e.g., ₹56)
- **$W_{used}$**: Wallet Balance Used by Customer at Checkout (e.g., ₹24)
- **$C_{earned}$**: Cashback Earned on Order sitting in Customer's Wallet (e.g., ₹23)
- **$T_{bill}$**: Total Bill ($M + D = ₹544$)
- **$P_{cash}$**: Total Cash Paid by Customer on Delivery ($T_{bill} - W_{used} = ₹520$)

#### 3-Box Return Settlement Flow

```
Total Order Bill (₹544) ──▶ [- ₹56 Delivery Fee (Non-Refundable)] ──▶ Returned Material Value (₹488)
                                                                                  │
                ┌─────────────────────────────────────────────────────────────────┴──────────────────────────────┐
                ▼                                                                                                ▼
      [ Cash Refund Calculation ]                                                                   [ Wallet Settlement ]
  Returned Materials:           ₹488                                                       Cashback Already in Wallet:    ₹23
  (-) Wallet Used at Checkout: -₹24 ──(Added back to Wallet)─────────────────────────────▶ (+) Wallet Used Added Back:   +₹24
  (-) Cashback in Wallet:      -₹23                                                        ──────────────────────────────────
  ──────────────────────────────────                                                       (=) Total in Customer Wallet:  ₹47
  (=) Net Cash to Give Customer:₹441
                │                                                                                                │
                └─────────────────────────────────────┬──────────────────────────────────────────────────────────┘
                                                      ▼
                               [ Total Order Product Value Settled ]
                                 ₹441 Cash + ₹47 Wallet = ₹488 (100% Settled!)
```

#### Box 1: Cash Refund Calculation
$$\text{Net Cash to Give Customer} = M - W_{used} - C_{earned}$$
$$\text{Example: } ₹488 - ₹24 - ₹23 = \mathbf{₹441\text{ Cash}}$$

*Detailed Line-by-Line Breakdown on Screen:*
1. Total Order Value (with Delivery): $M + D$ ($₹544$)
2. (-) Delivery Charge Deducted: $- D$ ($- ₹56$)
3. Returned Product Value (Materials): $M$ ($₹488$)
4. (-) Wallet Used (Added Back to Wallet): $- W_{used}$ ($- ₹24$)
5. (-) Cashback (Already in Customer Wallet): $- C_{earned}$ ($- ₹23$)
6. **(=) Net Cash to Give Customer:** **₹441**

#### Box 2: Wallet Settlement Calculation
1. Cashback Already in Customer Wallet: $C_{earned}$ ($₹23$)
2. (+) Wallet Used at Order (We Add Now): $+ W_{used}$ ($+ ₹24$)
3. **(=) Total Amount in Customer Wallet:** **$C_{earned} + W_{used} = \mathbf{₹47}$**

#### Box 3: Total Value Settled Proof
$$\text{Net Cash Refund } (₹441) + \text{Total Wallet } (₹47) = \mathbf{₹488\text{ (Exact Material Value)}}$$

---

### Order Lifecycle Status State Machine

| Status | Trigger Event | Stock Action | Can Status Change? |
| :--- | :--- | :--- | :--- |
| **`PENDING`** | Customer places COD order | Stock decremented from vendor | Yes (Vendor accepts or cancels) |
| **`CONFIRMED`** | Vendor confirms acceptance | Reserved | Yes (Moves to processing) |
| **`PROCESSING`** | Vendor packages material | In packing | Yes (Moves to shipped) |
| **`SHIPPED`** | Driver dispatched to site | In transit | Yes (Moves to out for delivery) |
| **`OUT_FOR_DELIVERY`**| Driver reaches site | Arriving | Yes (Unloading) |
| **`DELIVERED`** | Customer inspects & pays | Finalized (Cashback credited) | Yes (DR can complete or file return)|
| **`COMPLETED`** | DR / Admin locks delivery | Completed | **LOCKED (Permanent - Cannot Revert)**|
| **`CANCELLED`** | Vendor / DR cancels order | **Stock restored to vendor** | Terminated |
| **`RETURNED`** | DR files return at desk | **Stock restored to vendor** | Closed (Wallet & Cash settled) |

---

## 2. Wallet & Cashback Policy Rules

### Rule 2.1: Order Delivery Cashback Trigger
- Cashback is granted **only** when an order transitions to `DELIVERED` or `COMPLETED`.
- Cashback is calculated **strictly on net materials value** ($M = \text{Total Amount} - \text{Delivery Fee}$). Delivery charge never earns cashback.
- Minimum qualifying threshold (`minOrderForCashback`) is checked against material subtotal.

### Rule 2.2: Wallet Redemption at Checkout
- Customers may redeem wallet balance up to:
  $$\min\left(\text{walletBalance}, \left\lfloor\frac{\text{CartSubtotal} \times \text{MaxWalletPercent}}{100}\right\rfloor, \text{MaxWalletFlat}\right)$$
- Example: On ₹488 cart with 5% limit: $\lfloor 488 \times 0.05 \rfloor = \lfloor 24.4 \rfloor = \mathbf{₹24}$.

### Rule 2.3: Anti-Double-Dipping on Returns
- Since cashback is already credited upon delivery, a return must **not** allow the customer to keep the cashback as free cash. It is deducted from the physical cash refund so that:
  $$\text{Cash Received} + \text{Wallet Balance Retained} = \text{Original Value}$$

---

## 3. Inventory & Stock Restoration Rules

### Rule 3.1: Checkout Stock Decrement
- Stock is decremented on the concrete `vendorProduct.stockQty` at order checkout.
- If `stockQty < requestedQty`, order placement is rejected atomically.

### Rule 3.2: Order Cancellation Stock Restoration
- If an order is marked `CANCELLED` by Vendor, DR, or Admin, all items in `order.items` have their quantities incremented back to their respective `vendorProduct.stockQty` atomically.

### Rule 3.3: Return Stock Restoration
- When a DR processes a return, the accepted items and quantities are incremented back into the vendor's stock via Prisma transaction ops.

---

## 4. Role & Access Control Matrix

| Feature / Action | Customer | Vendor | District Rep (DR) | Super Admin |
| :--- | :---: | :---: | :---: | :---: |
| **Login Method** | Mobile OTP | Password | Password | Password |
| **Browse Products & Cart** | Yes | Yes (Preview) | Yes | Yes |
| **Place Orders** | Yes | No | No | No |
| **Accept & Dispatch Orders** | No | Own Shop Only | District Scope | All Districts |
| **Mark Order COMPLETED** | No | **Blocked** | District Scope | All Districts |
| **Add / Edit Master Products** | No | No | District Scope | Global |
| **Add / Edit Vendor Profile** | No | Self Profile | District Scope | Global |
| **File Returns & Refund Cash**| No | No | District Scope | Global |
| **Adjust Wallet Settings** | No | No | No | Global |

---

## 5. Regional Isolation Safeguards

1. **Strict District Scoping:** A customer viewing `Mirzapur` can only order products from vendors registered in `Mirzapur`.
2. **Region Switching Event:** If a customer switches districts while holding items in their cart:
   - Items unavailable in the new district are automatically purged from the cart with a notification.
   - Items available from new district suppliers have their prices recalculated to match the new district rates.
3. **Delivery Charges:** Delivery fees are dynamically pulled from the active district's `baseDeliveryCharge` setting.

---

## 6. TMT Bars: Rates, Bulk Discount & Delivery

These rules apply to products that the admin has set up with thicknesses. The server calculates every amount (`server/src/steelPricing.js`); the web app shows the same numbers from an identical copy (`src/utils/steelPricing.js`).

### Rule 6.1: Who Sets What
- **Admin:** one product per brand, **Sold by** (per kg or per bar), the thicknesses the brand makes, the weight of one bar (IS 1786 standard for a 12 m bar to start with), and a suggested rate per thickness.
- **Vendor (or the DR on their behalf):** own rate and MRP per thickness, which thicknesses are on sale, total stock, bulk discount steps and delivery charges. An admin edit never overwrites vendor rates.
- A listing without vendor rates can't be ordered.
- **Sold by** is locked once any vendor lists the product, so a ₹64/kg rate can never start reading as ₹64 a bar.

### Rule 6.2: Bulk Discount
- Discount weight = all thicknesses of the same listing in the order, added together. Bars are converted to kg with the bar weight.
- The highest step reached applies to all of those thicknesses:
  $$\text{Rate Charged} = \text{round}_2\left(\text{Vendor Rate} \times \left(1 - \frac{\text{Step \%}}{100}\right)\right)$$
- Rates may have paise. The order total is rounded to whole rupees.

### Rule 6.3: Delivery Charge
- Delivery weight = all the TMT in that vendor's order.
- At or above the vendor's limit the "above" charge applies, otherwise the "below" charge. 0 means free.
- If two TMT listings from one vendor have different rules, the higher resulting charge applies.
- TMT is outside the free-delivery offer (`freeDeliveryMinAmount`): the offer doesn't make TMT free, and TMT value doesn't count towards the offer for other goods.
- If one vendor's order has TMT and other goods, the TMT charge replaces the normal delivery fee for that order.
- Example: limit 1,000 kg, ₹600 below, ₹0 above. 700 kg pays ₹600; 1,000 kg is free.

### Rule 6.4: Stock
- One total per listing, in kg or bars, with an on/off switch per thickness. Rules 3.1 to 3.3 apply to that total.

### Rule 6.5: Returns
- A return refunds the discounted rate the customer paid. The bulk discount is not recalculated after a partial return. Section 1 applies unchanged.

### Rule 6.6: Rate Changes
- If a rate, discount or delivery charge has changed since the customer saw it, the order is refused and the customer is asked to review the new total.

### Rule 6.7: Minimum Order
- The admin sets a minimum TMT order in kg (500 kg to start with) and can switch it off. While it is off there is no minimum.
- All brands and thicknesses in one shop's order count together. Bars are converted to kg with the bar weight. Other goods don't count.
- Each shop's part of a mixed cart must reach the minimum by itself, because each shop sends its own vehicle.
- It applies to every TMT order, from the cart or with Buy Now. The server refuses an order below it.
- Example: minimum 500 kg. 200 kg of one brand and 300 kg of another from the same shop is accepted; 499 kg is refused.

---

## 7. Sand & Gitti (Loose Materials): Rates, Minimum Order & Delivery

These rules apply to products that the admin has set up as sold by the CFT (cubic foot). The same module as TMT calculates every amount (`server/src/steelPricing.js`, shown by `src/utils/steelPricing.js`). Section 6 does not apply to them, and they never count as TMT.

### Rule 7.1: Who Sets What
- **Admin:** one product per material (for example Sone river sand, Dala gitti), the sizes where the material has them (gitti: 6, 10, 20, 40 mm) or a single rate where it does not (sand, stone dust), a suggested rate, and the lowest minimum order a vendor may set.
- **Vendor (or the DR on their behalf):** own rate per size, which sizes are on sale, the minimum order, bulk discount steps and delivery charges. An admin edit never overwrites vendor rates.
- There is no MRP. The rate is the price, and no "% off" is shown.
- The selling unit is locked once any vendor lists the product (same as Rule 6.1).

### Rule 7.2: Quantity
- Whole CFT, at most 10,000 CFT per line.
- "Trolley" (100 CFT) and "Dumper" (400 CFT) are shortcuts for entering a quantity. The price is always quantity × rate.

### Rule 7.3: Minimum Order
- The vendor sets a minimum per product, never below the admin's lowest minimum.
- All sizes of the same product in the order count together.
- It applies to every order, from the cart or with Buy Now. The server refuses an order below it.
- Example: minimum 100 CFT. 60 CFT of 10 mm and 40 CFT of 20 mm of the same gitti is accepted; 99 CFT is refused.

### Rule 7.4: Bulk Discount
- Rule 6.2 applies with CFT in place of kg: the discount quantity is all sizes of the same product in the order.

### Rule 7.5: Delivery Charge
- Delivery quantity = all the sand and gitti in that vendor's order.
- At or above the vendor's limit the "above" charge applies, otherwise the "below" charge. 0 means free.
- If two loose products from one vendor have different rules, the higher resulting charge applies.
- Loose material is outside the free-delivery offer in both directions, like TMT (Rule 6.3).
- If one vendor's order has loose material and other goods, the loose charge replaces the normal delivery fee for that order.
- If one vendor's order has both loose material and TMT, both charges apply, because they travel on separate vehicles.
- Example: limit 100 CFT, ₹500 below, ₹0 above. 60 CFT pays ₹500; 100 CFT is free.

### Rule 7.6: Stock
- Stock is not counted. A size is on sale while the listing is active and the vendor has it switched on. Rules 3.1 to 3.3 do not apply.

### Rule 7.7: Returns
- Loose material cannot be returned once it is unloaded at site. The return desk refuses it.
- An order can still be cancelled before delivery in the normal way.

### Rule 7.8: Rate Changes
- Rule 6.6 applies unchanged.

---

## 8. Paints: A Price for Each Tin Size

A paint listing has a price for each tin once its shop saves them. Until then it keeps its single price and the rules of ordinary products.

### Rule 8.1: Who Sets What
- Admin: the tin sizes a paint comes in ("Pack sizes" on the master product, plus the size in its unit).
- Vendor, or the DR when adding a listing: which of those tins they sell, and the MRP and price of each. A price can't be above its MRP.

### Rule 8.2: Price Shown
- Cards and lists show the lowest price among the tins on sale, with "From". The listing's own price and MRP follow that tin.

### Rule 8.3: Ordering
- The customer chooses a tin size, then the number of tins. The charge is tins × the price of that tin.
- An order without a tin size, for a tin the shop has stopped selling, or at a price other than the shop's price today is refused.

### Rule 8.4: Stock
- Stock is one total in litres for all tin sizes. An order takes tin size × number of tins; three 4 litre tins take 12 litres.
- Tins under 1 litre are rounded up to a whole litre per order line.
- Cancelling an order or returning tins puts the same litres back.

### Rule 8.5: What a Shop Asks for a Colour
- A shop that mixes colours saves three rates, the same for all its paints: what a litre costs more in a light, in a medium and in a dark colour (₹0 to ₹1,000).
- A shop without these rates sells its paints as they come. Customers can't choose a colour there.
- Never mixed: primer, putty, waterproofing, textures, designer finishes, spray cans, cement paint, thinner, varnish and polish.

### Rule 8.6: Price of a Tin in a Colour
- Price of the tin + litres in the tin × the shop's rate for that colour, rounded to whole rupees. A paint with one price counts as the tin in its unit.
- The price can be above the MRP of the tin, because the mixing is not part of it. Then no discount is shown.
- Every colour of our list is fixed as light, medium or dark. For any other colour the customer gives its code or name and says how dark it is; the order shows both.
- The server decides the group and the price itself. An order at another price is refused.

### Rule 8.7: Colours on an Order
- Each colour is a line of its own and names the colour for the shop: "Style Emulsion (20L), colour YR 2052 Deep Mustard".
- Stock, cancelling and returning work as in rule 8.4. A returned tin is refunded at its price with the colour.

Rules 8.5 to 8.7 are from 29 December 2026 (issue #241) and wait for the owner's confirmation.
