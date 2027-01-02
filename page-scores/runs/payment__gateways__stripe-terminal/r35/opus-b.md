<!-- page-scores run: doc=payment/gateways/stripe-terminal climb=payment__gateways__stripe-terminal round=35 judge=opus-b -->
I've read all the anchors, the page and the baseline. Here are the scores and findings.

| Category | Stripe Terminal (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 7 | 9 | 9 | 8.5 | 6 | 7.5 |
| Language | 7 | 7 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| Visuals | 8.5 | 8.5 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 7.5 | 7 | 9 | 9 | 8.5 | 6.5 | 7.5 |
| Layering | 8.5 | 8.5 | 9 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 8 | 8 | 9.5 | 9.5 | 9.5 | 4 | 4.5 |
| Accuracy signals | 7.5 | 7 | 9 | 9 | 9 | 8 | 8 |
| Admin setup | 9 | 8.5 | 8 | 7.5 | 7 | 6.5 | 5 |
| **Average** | **7.9** | **7.7** | **8.9** | **8.8** | **8.6** | **6.1** | **6.2** |

**1. Smart readers, Bluetooth or both (and Set up in WP Admin, step 5): Accuracy signals**
- **What's wrong:** The page says that when both boxes are ticked, every till uses smart readers. The page's own POS connections screenshot shows a different helper text: "Tick every kind of reader this store allows. Each till pays with the reader it picks in the app." An admin who reads both can't tell which one is true. A cashier on an iPad with a Bluetooth reader may also find that reader unused without knowing why.
- **Smallest fix:** Add one line to callout 1 under the screenshot: "The helper text under the boxes is older wording: with both ticked, every till uses smart readers." If the helper text is the correct one, rewrite the "Both" bullet and the line under step 5 to match it instead.

**2. Take a payment: Task clarity**
- **What's wrong:** The screenshot comes before step 1. It shows a reader already being chosen and the Send button, which is the screen after steps 1–3. A cashier looking for "what do I press first" sees the end state before the steps that lead to it. The approved Checkout page puts the action sentence first, then the shot, then the callouts.
- **Smallest fix:** Move steps 1–2 ("Build the cart and press Checkout", "Tap the Stripe Terminal tile") above the screenshot. Leave steps 3–5 below it.

**3. Phone orders (MOTO) → Set up phone orders: Structure and layering**
- **What's wrong:** The manager-only setup list (ask Stripe support, tick the WP Admin box, version numbers) sits between the cashier's one-line pointer and the cashier's steps under "Phone orders on the Stripe Terminal tile". A cashier with a customer on the phone has to read past four admin steps to reach "Tick Phone order". Elsewhere the page keeps admin detail in collapsible sections or in "Set up in WP Admin".
- **Smallest fix:** Move "Set up phone orders" below "Phone orders on the Legacy tab", or fold it into a collapsible section with the same title. The links from the intro line and from the troubleshooting entry ("…step 4") will still work.
