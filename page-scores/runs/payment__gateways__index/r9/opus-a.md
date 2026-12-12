<!-- page-scores run: doc=payment/gateways/index climb=payment__gateways__index round=9 judge=opus-a -->
| Category | Payment Gateways (page) | Baseline | j1 Open the Register | j2 Checkout | j12 Product Panel | Square: Build your customer's cart | Shopify: Processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 6.5 | 6 | 9 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 6 | 6 | 8 | 8.5 | 8 | 5.5 | 7 |
| Visuals | 5.5 | 4.5 | 9 | 8.5 | 9 | 3 | 4 |
| Structure | 7 | 7 | 9 | 9 | 8.5 | 7 | 7.5 |
| Layering | 7 | 7 | 9 | 8.5 | 9 | 7.5 | 6 |
| Consistency with approved pages | 7 | 6 | 9 | 8.5 | 9 | 4 | 4.5 |
| Accuracy signals | 6.5 | 6.5 | 9 | 7.5 | 8.5 | 7 | 7.5 |
| **Average** | **6.5** | **6.1** | **8.9** | **8.5** | **8.6** | **5.8** | **6.3** |

1. **Where a gateway shows at checkout · Visuals.** This is the only screenshot on the page. It has four labels (Payments, Cash, Card, Store checkout) but none on the one thing the page is about: the **Stripe Terminal** tile. The "not available right now" line is described in the next paragraph but isn't in the shot. The approved pages label every control the text names (j1 uses 6 and 9 labels, j12 uses 10). **Smallest fix:** add a fifth label on the Stripe Terminal tile, with a legend line like "A gateway tile: the gateway's name. The dot shows it's ready." If you can capture that state, add a sixth label on the "… not available right now" line, with "Tap it to see why."

2. **Page opening · Language and structure.** The first thing a cashier reads is "**WP admin:** … `WP Admin → POS → Settings → Checkout`" in code font. That's a store-owner setup path, it comes before the lede, and it repeats "Add a gateway to your store". None of the approved pages open this way: they start with a plain lede, then a call-out. **Smallest fix:** cut the line from the top and put it as the first sentence inside the collapsed "Store owner: install, enable or fix a greyed-out gateway" block. The path stays on the page, just tucked away.

3. **Options on a terminal tile (2.1.0) · Accuracy signals.** "From 2.1.0" doesn't say which version it means. Just above, the table's numbers are explicitly gateway plugin versions, so the cashier can't tell if this is the POS or the plugin. "The store refuses the payment if the reader can't honour a ticked box" is admin rule text sitting in body copy. **Smallest fix:** rename the heading to "Extra options on a terminal tile". Say which version it is, e.g. "From POS 2.1.0" or "From plugin 2.1.0", whichever is true. Move the refusal rule into a call-out: "If the reader can't do a ticked option, the payment is refused. Untick it and try again."
