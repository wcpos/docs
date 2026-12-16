<!-- page-scores run: doc=reference/stored-value-adapters climb=reference__stored-value-adapters round=10 judge=opus-b -->
| Category | Gift Card and Store Credit Adapters | Baseline | Open the Register | Checkout | Product Panel | Square: Build your customer's cart | Shopify: Quick reference – processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 2 | 2 | 8.5 | 8.5 | 8 | 6 | 7.5 |
| Language | 1.5 | 1.5 | 8 | 8.5 | 8 | 6 | 6.5 |
| Visuals | 2 | 2 | 8.5 | 8.5 | 8 | 5 | 4 |
| Structure | 6 | 6 | 8.5 | 8.5 | 8 | 6.5 | 7 |
| Layering | 6 | 6.5 | 8.5 | 9 | 8.5 | 6.5 | 5.5 |
| Consistency with approved pages | 4 | 4 | 9 | 9 | 8.5 | 5 | 5 |
| Accuracy signals | 5 | 6.5 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| **Average** | **3.8** | **4.1** | **8.5** | **8.6** | **8.2** | **6.0** | **6.1** |

1. **A coupon type the store works out** (layering and accuracy). This new section tells the reader they "may not need an adapter", but it sits at the very bottom, below Registration errors. A reader follows "What you do, in order" and builds a whole adapter before finding out they could have skipped it. The section also says this route works "since the free WCPOS plugin 2.0.7", while **What you need** still says WCPOS Pro 2.1.0 is required. The two statements contradict each other. **Smallest fix:** add one line above "What you do, in order": "If WooCommerce totals your coupon itself, you may not need an adapter: see *A coupon type the store works out*." Then add a row to What you need: "Coupon type only: free WCPOS 2.0.7 or later".

2. **Order shape → `coupon_line`** (accuracy). Two problems, both new in this round:
   - The page tells you to declare `tax` from the plugin's own setting. In the same paragraph it says the Smart Coupons adapter refuses every card with `apply_before_tax` when credit comes off before tax. So `tax: before` is accepted at registration but can't actually be redeemed, and the page doesn't say whether the host supports it.
   - When the setting is read has changed, without explanation. The baseline said "when the till asks for a quote"; the page now says "each time WCPOS Pro loads your manifest".

   **Smallest fix:** add one sentence that settles both points, for example: "With `tax: before` the host registers the adapter but can't redeem; return `Unusable` with reason `apply_before_tax`, as the Smart Coupons adapter does." Also either keep the baseline's timing or explain why it changed.

3. **Skeleton for a new plugin → the provider** (consistency and accuracy). The prose in Order shape and The value objects now masks codes as `Gift card ••••1234` and adds "Mask a secret code". The skeleton still builds `'Gift card …1234'` in both the `lookup()` comment and the `Instrument` call. The code block is what developers copy, so the old format will spread. **Smallest fix:** change both `…1234` strings in the skeleton to `••••1234`.
