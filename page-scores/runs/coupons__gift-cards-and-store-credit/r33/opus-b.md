<!-- page-scores run: doc=coupons/gift-cards-and-store-credit climb=coupons__gift-cards-and-store-credit round=33 judge=opus-b -->
| Category | Gift Cards and Store Credit (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 7 | 8.5 | 9 | 8 | 6 | 7.5 |
| Language | 6.5 | 6.5 | 8 | 8.5 | 8 | 6 | 7 |
| Visuals | 6.5 | 6 | 9 | 9 | 8.5 | 2 | 2 |
| Structure | 7 | 7 | 8.5 | 9 | 8 | 7 | 7.5 |
| Layering | 8 | 8 | 8.5 | 8.5 | 9 | 7.5 | 5 |
| Consistency with approved pages | 7 | 7 | 9.5 | 9.5 | 9.5 | 4 | 4 |
| Accuracy signals | 7.5 | 6.5 | 8.5 | 9 | 8.5 | 7.5 | 7.5 |
| **Average** | **7.14** | **6.86** | **8.64** | **8.93** | **8.50** | **5.71** | **5.79** |

**1. At the till: visuals and consistency.** The approved pages show the whole screen with one shot per step, labelled 6 to 9 times (Checkout's "Take the payment" has 8 labels). This page uses three small crops instead: tiles plus code field, then one Take button with a single label, then the To pay header. The cashier never sees where the gift card tile, the Check result and the Take button sit on the same checkout screen. On a phone the crops shrink until their text can't be read (`page/page-phone-02.png`).
**Smallest fix:** swap the first two crops for one full checkout shot, taken after Check. Label it 1 to 6, one label per step 2 to 6: Gift card or store credit tile, Card or credit code, Check, the applied/left line, To pay / Part payment, and Take ….

**2. At the till, steps 4–5: language.** "left" means two opposite things two steps apart. In "$0.00 left" it's what stays on the card. In "· $5.75 left" it's what the customer still owes. The page has to correct itself three times (step 5, the Take label, "When the card doesn't cover the whole sale"). Step 4's example also tells the cashier to quote "$0.00 left" to the customer, which is a confusing example to choose.
**Smallest fix:** add one plain sentence before step 4: "The till says *left* twice: under **Check** it means what stays on the card; on the **Take** button it means what the customer still has to pay." Then drop the repeat in step 5, and use an example where some balance stays on the card (for example a $20.00 card: "$15.75 applied, $4.25 left").

**3. Removing the card or voiding the sale: structure and task clarity.** The section says "void the order" but never says how. The warning that actually changes what the cashier does ("Void only on the till that took the card. On any other till the card stays reduced") is plain body text. Meanwhile the callout carries "Don't refund part of the order", which is advice for after the sale is paid, in a section about the moment before any other payment is taken.
**Smallest fix:**
- Add the void steps the Checkout page already uses: "To void: press ⋮ beside **Checkout**, then **Void**."
- Put "Void only on the till that took the card" in the warning callout.
- Move the partial-refund warning to "Cancels and refunds", which already has the same callout.
