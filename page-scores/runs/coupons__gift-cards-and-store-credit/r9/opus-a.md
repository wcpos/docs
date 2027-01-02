<!-- page-scores run: doc=coupons/gift-cards-and-store-credit climb=coupons__gift-cards-and-store-credit round=9 judge=opus-a -->
## Score table

| Category | Gift Cards and Store Credit (page) | Baseline | Open the Register (approved) | Checkout (approved) | Product Panel (approved) | Square: Build your customer's cart | Shopify: Quick reference, processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 7 | 6 | 8.5 | 9 | 8.5 | 5.5 | 7.5 |
| Language | 6 | 6.5 | 8 | 8.5 | 8 | 6 | 7 |
| Visuals | 2 | 2 | 9 | 9 | 8.5 | 3 | 3 |
| Structure | 6.5 | 6.5 | 8.5 | 9 | 8.5 | 7 | 7 |
| Layering | 7 | 7 | 9 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 5.5 | 5.5 | 9 | 9 | 9 | 3 | 3.5 |
| Accuracy signals | 6 | 5.5 | 8.5 | 9 | 8.5 | 8 | 8 |
| **Average** | **5.7** | **5.6** | **8.6** | **8.9** | **8.6** | **5.7** | **6.0** |

## Three highest-leverage findings

**1. At the till — Visuals (and Task clarity)**
- **What's wrong:** The page has no screenshot anywhere. Every approved page opens its main task with a numbered, labelled screen and a legend underneath. Here the cashier has to find, from text alone, the **Gift card or store credit** tile, the **Card or credit code** field, **Check**, the "7.00 applied, 3.00 left" line, the pay button and **Remove**. Step 5 also says only "Press the pay button". The Checkout page calls this button **Take**.
- **Smallest fix:**
  - Add one tender-pane shot in the Checkout page's style, with about six numbered labels: the tile, the code field, Check, the applied/left line, Take, and Remove on the card's line. Put a two-column legend under it.
  - Change step 5 to "Press **Take**."

**2. When the cart changes / Removing the card or voiding the sale — Accuracy signals**
- **What's wrong:** The page quotes the till telling the cashier to "Refund the order instead." The next section says to "Cancel the order in WP Admin instead." The refunds section says a partial refund puts nothing back on the card. A cashier who follows the on-screen message with a partial refund loses the customer's card value, and the page doesn't stop them.
- **Smallest fix:** Add one sentence straight after the quoted message: "A partial refund won't put the card back. Ask a manager to cancel the order in WP Admin, or refund it in full." Link it to *Removing the card or voiding the sale*.

**3. Cancels and refunds, and At the till step 3 — Layering**
- **What's wrong:** Two things the baseline had are gone, with nothing pointing to them:
  - The baseline's collapsible **"The till's refund screen"** was deleted. Now nothing on the page says what the till's own refund screen does with a card line.
  - The baseline's "type it or scan it" became "Type…". If scanning still works, that option has been removed from the page.
- **Smallest fix:**
  - Put the "The till's refund screen" collapsible back under the other two in Cancels and refunds.
  - In step 3, write "Type or scan the gift card number…". If scanning no longer works, say so in *Not in 2.1.0* instead.
