<!-- page-scores run: doc=payment/gateways/index climb=payment__gateways__index round=9 judge=opus-b -->
| Category | Payment Gateways | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7 | 7 | 9 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 6.5 | 7 | 8.5 | 8.5 | 8.5 | 6 | 7 |
| Visuals | 6 | 5.5 | 9 | 8.5 | 9 | 4 | 4 |
| Structure | 7 | 7.5 | 9 | 9 | 8.5 | 7 | 7.5 |
| Layering | 8 | 7.5 | 9 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 7.5 | 6.5 | 9.5 | 9 | 9 | 5 | 5 |
| Accuracy signals | 6.5 | 6 | 9 | 8 | 9 | 7.5 | 7.5 |
| **Average** | **6.9** | **6.7** | **9.0** | **8.7** | **8.8** | **6.2** | **6.4** |

**1. Where a gateway shows at checkout: Visuals**
The screenshot has only four labels, and none of them points at a gateway. The Stripe Terminal tile is in the shot but has no number, so the thing the page is about goes unlabelled. The "not available right now" line under the tiles is described in the text but isn't in the shot. The approved pages label everything the text names (6 to 9 labels per shot).
*Smallest fix:* add label 5 on the Stripe Terminal tile ("A gateway tile: press it to take the payment on that gateway. See the gateway's own page."). Then retake the shot with one gateway unavailable and add label 6 on the folded line ("Not available right now: tap to see why").

**2. Opening line ("WP admin: …"): Language / Structure**
The first thing a cashier reads is a store-owner instruction with a code-formatted path (`WP Admin → POS → Settings → Checkout`). On a phone the path wraps over two lines. It comes before the line that says what a gateway is, and it repeats "Add a gateway to your store" further down. None of the approved pages opens with an admin note.
*Smallest fix:* delete the line. If the path must stay, move it into the collapsed "Store owner: install, enable or fix a greyed-out gateway" section.

**3. Intro and the Store checkout description: Accuracy signals**
The page gives three different accounts of the same things:
- The intro sends "a customer who wants to pay with a method your online store offers" to **Web Checkout**.
- Under Pay later, Web Checkout is described as something the customer uses afterwards, "on your web store's checkout".
- The body says the **Store checkout** tab "opens your store's own pay page for the order", but label 4 says Store checkout gateways "run on their own payment page".

A cashier can't tell whether Web Checkout and the Store checkout tab are the same thing.
*Smallest fix:* change the intro sentence to "…your online store offers, use the **Store checkout** tab (see Store checkout)". Reword label 4 to match the body: "Store checkout: opens your store's own pay page for the order."
