<!-- page-scores run: doc=extensions/storeapps-smart-coupons climb=extensions__storeapps-smart-coupons round=26 judge=opus-a -->
| Category | Smart Coupons (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7 | 6.5 | 9 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 6 | 5.5 | 8 | 8.5 | 8 | 6.5 | 7.5 |
| Visuals | 3 | 3 | 9 | 9 | 9 | 4 | 4 |
| Structure | 7.5 | 6 | 9 | 9 | 8.5 | 7 | 8 |
| Layering | 8 | 7.5 | 9 | 9.5 | 9.5 | 7.5 | 6 |
| Consistency with approved pages | 6.5 | 6 | 9.5 | 9.5 | 9.5 | 5 | 5 |
| Accuracy signals | 7 | 7 | 9 | 8 | 9 | 8 | 8 |
| **Average** | **6.4** | **5.9** | **8.9** | **8.9** | **8.9** | **6.4** | **6.6** |

1. **Take a gift card at the till: Visuals.** The page has no screenshots at all. The whole task happens on a screen the cashier rarely sees: the store's own payment page inside the **Store checkout** tab. Steps 1–3 send them to **Store checkout**, **Coupon code**, **Apply coupon** and **Charge** with nothing to look at. Every approved page puts a numbered, labelled screenshot under each task section, with a key below it. **Smallest fix:** add one screenshot of the Store checkout tab with a gift card applied. Label it 1 Store checkout tab, 2 Coupon code, 3 Apply coupon, 4 the lower total, 5 payment method, 6 Charge, with a key in the same style as Checkout's "Take the payment". Replace the quoted text line under "What the receipt shows" with a cropped receipt shot that has the balance row labelled.

2. **Take a gift card at the till, step 4, and the intro: Language.** The steps a cashier reads still use the plugin's own terms: "store-credit coupon", "the coupon's discount row", "a store-credit coupon whose description is Gift card", "Standard Receipt", "receipt template", "the extension", "Smart Coupons by StoreApps". A cashier would say "gift card" and "the balance left on it". **Smallest fix:** change step 4 to "Check the receipt shows what's left on the card, for example *Store credit balance: $61.50*. If it doesn't, see If something goes wrong." Cut the intro's second sentence down to "Gift cards and store credit from your online store can pay toward a sale at the till." Move the "description" and "template" sentences under For your store administrator.

3. **Take a gift card at the till, intro and prerequisites: Accuracy signals and task clarity.** The page never says plainly, up front, whether a cashier without WCPOS Pro can take a gift card at all. The intro says "With WCPOS Pro, you take the card…". Checkout's legend calls the **Store checkout** tab Pro-only. But the step list doesn't mention Pro, and the only clear statement is the WITH WCPOS PRO box at the very bottom. Step 3 also says "take the payment on that page, then press Charge", which leaves the order unclear. It doesn't say what to do when the card covers the whole total, so there is no "rest" to pay. **Smallest fix:** put one line in the opening warning: "Taking a gift card needs WCPOS Pro (the Store checkout tab)." Then split step 3 into "Choose how the customer pays the rest" and "Press Charge". Add one sentence for the case where the card covers the full amount, worded to match how the payment page actually behaves.
