<!-- page-scores run: doc=settings/wp-admin/access-hidden-data climb=settings__wp-admin__access-hidden-data round=8 judge=opus-a -->
| Category | Data a Role Can't See (page) | Baseline | Open the Register | Checkout | Product Panel | Square: Build your customer's cart | Shopify: Quick reference, processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 6 | 6.5 | 8.5 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 5.5 | 5.5 | 7.5 | 8 | 7.5 | 6 | 7 |
| Visuals | 3 | 3 | 9 | 9 | 8.5 | 3 | 3 |
| Structure | 6.5 | 6.5 | 8.5 | 8.5 | 8 | 7 | 7.5 |
| Layering | 6 | 7 | 9 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 6 | 6.5 | 9.5 | 9.5 | 9.5 | 4 | 4 |
| Accuracy signals | 5 | 6 | 8.5 | 8.5 | 8.5 | 8 | 8 |
| **Average** | **5.4** | **5.9** | **8.6** | **8.8** | **8.5** | **6.0** | **6.1** |

### Findings for the page under review

1. **Call-out "Your store enforces cost and expected cash" — Accuracy signals.** The call-out says the store leaves expected cash out of everything it sends to the till. Nothing in the page body backs that up. "See expected cash: the blind count" only describes what the cashier doesn't see on screen during the count, and the call-out's own first sentence talks only about cost. So it reads as a guess, and it disagrees with Open the Register. That page puts the blind count under Reports ("Without the view reports capability you count blind"). This page admits the disagreement in "Where another page says… it describes WCPOS before 2.1.0". **Smallest fix:** if it's true, add one sentence to "See expected cash: the blind count" saying the store doesn't send the expected figure to that role's tills. If it isn't, change the call-out title and text back to cost only.

2. **Intro, the "no effect" sentence, and "If something goes wrong" — Layering.** This round removed **See other stores' sales (WCPOS Pro)** completely. It isn't in the table, the "no effect" sentence or anywhere else. It also removed the two symptoms a cashier would actually notice: "can't find a sale to refund" and "customer's email isn't on the till". A manager who sees that switch on the Access screen now has nothing on this page to explain it, and a cashier has nothing to check against. **Smallest fix:** add *See other stores' sales* (WCPOS Pro) to the "…are on the Access screen too, but in 2.1.0 they have no effect" sentence. Then add one entry under "If something goes wrong": "A manager switched off contact details or other cashiers' sales, but the till still shows them. In 2.1.0 these switches don't do anything yet."

3. **"When you change a permission" — Structure / Accuracy signals.** The paragraph "In 2.1.0 the till doesn't throw away and download its data again…" sits below the "How the till notices" expander. It argues against a reset the page no longer describes, so it reads like an edit note left in the body. The cashier also has to scroll past the expander to find out what happens after they press **Refresh permissions**. **Smallest fix:** move that paragraph up, straight after the **Refresh permissions** sentence. Shorten it to: "The till then stops showing cost, and your store stops sending it." Separately, change "ask an administrator" in "If something goes wrong" back to "ask a manager" to match the approved pages.
