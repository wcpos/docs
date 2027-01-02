<!-- page-scores run: doc=coupons/applying-coupons climb=coupons__applying-coupons round=18 judge=opus-b -->
| Category | Apply a Coupon (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 8.5 | 8 | 8.5 | 9 | 8.5 | 6 | 7 |
| Language | 7.5 | 7.5 | 7.5 | 8 | 8 | 6.5 | 7.5 |
| Visuals | 8 | 8 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 8 | 8 | 8.5 | 9 | 8.5 | 6.5 | 7.5 |
| Layering | 9 | 9 | 8.5 | 9 | 9 | 7.5 | 5.5 |
| Consistency with approved pages | 8 | 8 | 9.5 | 9.5 | 9.5 | 4 | 4.5 |
| Accuracy signals | 8.5 | 8 | 8.5 | 9 | 8.5 | 7 | 7.5 |
| **Average** | **8.21** | **8.07** | **8.57** | **8.93** | **8.64** | **5.79** | **6.14** |

1. **"When the till refuses a coupon" (visuals).** The screenshot has only two labels: the red message and **Apply**. Label 2 tells the cashier to "pick another coupon in the field under the message", but that field (showing `expired10`) has no number. **Cancel**, which the paragraph above mentions, has no number either. The baseline labelled the field but not the message. This round swapped one gap for the other.
   **Smallest fix:** add two markers.
   - On the Coupon field: "**Coupon** — the one you tried. Tap it to pick another."
   - On **Cancel**: "**Cancel** — close without a coupon."
   - Then shorten the **Apply** label to "try the coupon you've now picked."

2. **"If something goes wrong → The coupon isn't in the list" (language and layering).** The fix sits in the main text and uses system words the cashier wouldn't say: **Store health**, **Database**, "the coupons row", **More actions**, **Check for changes now**. Next to it is a link called "Changes that never reached your server". The same problem also appears in the refusal list as **Coupon not found**, and that entry doesn't point to this fix.
   **Smallest fix:**
   - Keep the sentence "First search again… Still missing?" as it is.
   - Move the three numbered steps and the **Clear & re-download…** line into a collapsible block called "Fetch it from your store", the same way "How coupons reach the till" is already tucked away.
   - Rename the link to "Orders the store refused".
   - In the **Coupon not found** entry, add "See The coupon isn't in the list."

3. **"Apply it" (structure).** The heading names an action that the cashier already finished in step 4 of "Find the coupon" ("Press **Apply**"). A cashier looking for what to do next finds a section that only describes the result. The approved Checkout page names its result section by what you see ("See it paid").
   **Smallest fix:** rename the heading (and its entry in the page's table of contents) to "See it on the order".
