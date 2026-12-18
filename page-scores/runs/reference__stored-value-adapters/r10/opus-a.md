<!-- page-scores run: doc=reference/stored-value-adapters climb=reference__stored-value-adapters round=10 judge=opus-a -->
The page is a plugin-developer reference with no cashier task in it, so it scores low on every cashier category. Its first call-out already sends cashiers to Gift Cards and Store Credit, and that's the right fix for the audience problem. The scores below hold it to the cashier standard the brief sets.

| Category | Gift Card and Store Credit Adapters | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 2 | 2 | 9 | 9 | 8 | 6.5 | 7.5 |
| Language | 1.5 | 1.5 | 8 | 8 | 7.5 | 6.5 | 7.5 |
| Visuals | 2 | 2 | 9 | 9 | 8.5 | 4 | 4 |
| Structure | 5 | 5.5 | 8.5 | 9 | 8 | 6.5 | 7.5 |
| Layering | 5 | 4.5 | 8.5 | 8.5 | 9 | 7.5 | 6 |
| Consistency with approved pages | 4 | 4 | 9.5 | 9.5 | 9 | 5 | 5 |
| Accuracy signals | 6.5 | 7 | 8.5 | 9 | 8.5 | 7.5 | 8 |
| **Average** | **3.7** | **3.8** | **8.7** | **8.9** | **8.4** | **6.2** | **6.5** |

### Three highest-leverage findings

**1. "A coupon type the store works out" · Structure**
- **What's wrong:** This new section says "you may not need an adapter" at all. But it sits at the very bottom, after Registration errors. A developer following "What you do, in order" will write a whole adapter before finding out they could have used one filter instead. Compared with the Baseline, the page has made the most important decision harder to find.
- **Smallest fix:** Add one line above the "What you do, in order" list: *"If your value is a WooCommerce coupon that WooCommerce totals itself, you may only need a filter: see A coupon type the store works out."*
- **Same fix, also needed:** "What you need" should list "free WCPOS plugin 2.0.7 or later" for that route.

**2. Order shape (`coupon_line`) and Worked declarations (Smart Coupons) · Accuracy signals**
- **What's wrong:** These two places don't agree on how tax works.
  - The page says to declare `tax` "from your plugin's own setting, read each time WCPOS Pro loads your manifest." The Baseline said the setting was read "when the till asks for a quote." Nothing on the page explains the change, so it reads as a guess.
  - The same bullet says the Smart Coupons adapter refuses every card with `apply_before_tax` while Smart Coupons applies credit before tax. That means a `tax: before` declaration can never take a payment. Yet the worked declaration says "tax from its own setting," as if both values work.
- **Smallest fix:**
  - Pick one timing (manifest load or quote) and state it once.
  - In the Smart Coupons declaration, add "(with `before`, every card returns Unusable `apply_before_tax`)" so the two passages agree.

**3. The hook bullets (`$takes_sales`) and The value objects (`display`) · Layering / Consistency**
- **What's wrong:**
  - The new third argument to `register()` appears only in a bullet of rules. The hook's code sample still calls `register()` with two arguments, so a developer who copies the code never sees it.
  - The value objects section now says to mask the display as `Gift card ••••1234`. The skeleton provider still uses `'Gift card …1234'` twice, so the example contradicts the rule written just above it.
- **Smallest fix:**
  - Add the argument to the sample as a comment: `/* , true // $takes_sales */`.
  - Change both `…1234` strings in the skeleton to `••••1234`.
