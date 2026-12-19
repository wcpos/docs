<!-- page-scores run: doc=coupons/applying-coupons climb=coupons__applying-coupons round=18 judge=opus-a -->
I've finished comparing all eight sets, anchors first and then the page; the scores and findings follow.

| Category | Apply a Coupon (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 8.5 | 8.5 | 8.5 | 9 | 8.5 | 6 | 7.5 |
| Language | 7.5 | 7.5 | 7.5 | 8 | 7.5 | 5.5 | 6.5 |
| Visuals | 8.5 | 8 | 9 | 9 | 8.5 | 3 | 3 |
| Structure | 8 | 7.5 | 8.5 | 9 | 8 | 6.5 | 7 |
| Layering | 9 | 9 | 9 | 9 | 9 | 7 | 5 |
| Consistency with approved pages | 8.5 | 8.5 | 9.5 | 9.5 | 9 | 4 | 4.5 |
| Accuracy signals | 8 | 7.5 | 8.5 | 8.5 | 8.5 | 7 | 7 |
| **Average** | **8.3** | **8.1** | **8.6** | **8.9** | **8.4** | **5.6** | **5.8** |

**1. "When the till refuses a coupon": Structure**
The section is now 14 collapsed rows of the till's exact messages, in no grouping and no order of how often they happen. Each row matches the screen word for word, which is better than the baseline's own labels. But a cashier with a customer waiting has to read up to 14 long sentences to find theirs, and the most common ones (expired, used up, minimum spend) look the same as rare ones like "comes from another plugin" or "Cart changed during coupon application". One message, "Coupon not found", also has no full stop, unlike the others. The label for marker 1 and the paragraph below both say "find the same words below".
**Smallest edit:** Split the list under three or four short subheads, for example *The coupon's own limits* / *The order or the customer doesn't qualify* / *Another coupon is in the way* / *Rare*. Keep each row exactly as it is, and delete the paragraph's repeat of the instruction.

**2. Top call-out "The coupon comes from your store": Structure / Language**
The first thing the cashier reads is a manager instruction, the menu path WP Admin → Marketing → Coupons. That path is already in "For managers: setting up coupons". The approved pages use their top call-out for one thing the cashier must know first, such as "Open the register first". Here the one useful line for the cashier ("for an amount off that isn't a coupon, use Add Discount") is buried at the end of the call-out.
**Smallest edit:** Change the call-out to: "The till only offers coupons your store has already made. For an amount off without a coupon, use Add Discount. Managers: see For managers: setting up coupons." Remove the menu path from the call-out.

**3. "If something goes wrong", "The coupon isn't in the list": Accuracy signals / Consistency**
The fix sends the cashier through Store health → Database → More actions → Check for changes now, then Clear & re-download…. The approved Product Panel page gives the cashier a different route for the same problem: "press and hold the sync button and choose Clear and Refresh". Two different names and two different routes for refreshing what the device holds reads as a contradiction. The Store health path is also a run of internal screen names that a cashier wouldn't say out loud.
**Smallest edit:** Put the approved route first ("press and hold the sync button and choose Clear and Refresh"). Then add one line for a quicker check that only fetches coupons: "To check only coupons, open Store health → Database…", and keep the existing steps under it. Or, if one of the two routes is out of date, make both pages use the same one.
