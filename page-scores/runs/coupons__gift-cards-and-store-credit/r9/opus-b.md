<!-- page-scores run: doc=coupons/gift-cards-and-store-credit climb=coupons__gift-cards-and-store-credit round=9 judge=opus-b -->
| Category | Gift Cards and Store Credit (page) | Baseline | Open the Register | Checkout | Product Panel | Square: Build your customer's cart | Shopify: Quick reference – processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 6 | 8.5 | 9 | 8.5 | 6 | 8 |
| Language | 6 | 6.5 | 8 | 8.5 | 8.5 | 7 | 8 |
| Visuals | 2 | 2 | 9 | 9 | 9 | 3 | 4 |
| Structure | 6.5 | 6.5 | 8.5 | 9 | 8.5 | 7 | 7.5 |
| Layering | 7 | 7.5 | 9 | 9 | 9 | 8 | 5 |
| Consistency with approved pages | 6 | 6 | 9.5 | 9.5 | 9.5 | 5 | 5 |
| Accuracy signals | 7 | 6 | 9 | 9 | 8.5 | 8 | 8 |
| **Average** | **6.0** | **5.8** | **8.8** | **9.0** | **8.8** | **6.3** | **6.5** |

1. **At the till · Visuals / Consistency.** The page has no screenshots, and the baseline had none either. Every approved page puts a numbered, labelled shot on its main task, and Checkout already does this for the tender pane, which is the screen this task happens on. A cashier with a phone beside the till has to picture the **Gift card or store credit** tile, the **Card or credit code** field, **Check**, the "7.00 applied, 3.00 left" line and **Remove** from text alone. **Smallest fix:** add one shot of the tender pane with that tile chosen and a code checked, in the Checkout shot style, with about six numbered labels: the tile, the code field, Check, the applied/left line, the pay button and Remove. Put a matching legend under it.

2. **At the till, step 5 · Accuracy signals / Language.** "Press the pay button" doesn't name the button. Checkout calls it **Take** and says it shows the amount and the method, so this wording reads like a guess. Step 3 also dropped the baseline's "type it or scan it". Scanning is now neither described nor listed as unsupported. **Smallest fix:** change step 5 to "Press **Take**. It names the amount and the card." In step 3, either put back "or scan it" or add "Scanning isn't supported" to *Not in 2.1.0*, whichever is true.

3. **Cancels and refunds · Layering.** The baseline had an expander called "The till's refund screen". This version deleted it. Yet the till's own message ("…so the credit can't be removed here. Refund the order instead.") sends the cashier to refunds, and the page now only covers refunds done in WP Admin. A cashier who refunds at the till can no longer find out what that does to the card. That matters most here, because a partial refund puts nothing back on it. **Smallest fix:** restore "The till's refund screen" as an expander under "An unpaid till order cancelled in WP Admin". Also change "Refund the order instead" in *When the cart changes* to link straight to it, with "a full refund or a cancel puts the card back; a partial refund doesn't".
