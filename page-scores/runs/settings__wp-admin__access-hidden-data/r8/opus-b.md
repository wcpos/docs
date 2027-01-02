<!-- page-scores run: doc=settings/wp-admin/access-hidden-data climb=settings__wp-admin__access-hidden-data round=8 judge=opus-b -->
| Category | Data a Role Can't See (page) | Baseline | Open the Register (j1) | Checkout (j2) | Product Panel (j12) | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 5.5 | 6 | 9 | 9 | 8.5 | 7 | 8 |
| Language | 5 | 5 | 8 | 8.5 | 8 | 6.5 | 7.5 |
| Visuals | 2 | 2 | 9.5 | 9 | 8.5 | 3 | 3 |
| Structure | 6 | 6.5 | 9 | 9 | 8.5 | 7 | 8 |
| Layering | 7 | 7 | 9 | 9 | 9 | 8 | 6 |
| Consistency with approved pages | 5 | 5.5 | 9.5 | 9.5 | 9 | 5 | 5 |
| Accuracy signals | 6 | 6 | 9 | 9 | 8.5 | 8 | 8 |
| **Average** | **5.2** | **5.4** | **9.0** | **9.0** | **8.6** | **6.4** | **6.5** |

**1. If something goes wrong: task clarity / layering.** The table at the top lists two permissions, but this section only covers one of them. A cashier whose expected cash has disappeared from the drawer screen has no entry to find. This round also took out the baseline's entries for "can't find a sale to refund" and "customer's email isn't on the till" without replacing them. Those entries now need to say the opposite: switching these permissions off changes nothing, so the cause is something else. **Smallest fix:** add one entry, *"The drawer doesn't show what it should hold, and the count shows no difference."* Explain that the role doesn't have See expected cash, so the cashier counts blind, and they should ask a manager to switch it on. Link it to Close the Register.

**2. Intro, the green "Your store enforces cost and expected cash" call-out, plus the reactivation paragraph: structure / accuracy signals.**
- The call-out is styled as a tip but holds core explanation.
- Its title says expected cash is enforced, yet nothing on the page backs that up. "What your store does" covers cost only, and the text inside the call-out also talks only about cost.
- The paragraph above it is a real warning: deactivating and reactivating WCPOS silently switches See cost, profit and margin back on for every role. It sits in plain body text, and it doesn't say what happens to See expected cash.

**Smallest fix:**
- Turn the reactivation paragraph into a warning call-out and add one clause about See expected cash.
- Either rename the green call-out to "Your store enforces cost" or add a sentence saying how expected cash is kept off the till.
- Make it a plain paragraph instead of a tip.

**3. Whole page, no screenshots: visuals / consistency.** All three approved pages build each section around an annotated shot with numbered labels. This page has none. Its own text describes exactly what a picture would show: the Access screen with the Products and Cash groups, the Reports panels losing their Cost, Profit and Margin % columns, and the blind count screen. On a phone, the only visual is a three-column table squeezed into narrow columns. **Smallest fix:** add one annotated shot of the Access screen under the intro table. Label each permission, its group, and the "When off" line. Then add one before/after pair of a Reports panel under "What the cashier no longer sees", labelling the columns that disappear.
