<!-- page-scores run: doc=settings/wp-admin/access-enforced-or-hidden climb=settings__wp-admin__access-enforced-or-hidden round=9 judge=opus-b -->
| Category | Enforced by Your Store, or Only Hidden at the Till (page) | Baseline | Open the Register (approved) | Checkout (approved) | Product Panel (approved) | Square: Build your customer's cart | Shopify: Quick reference, processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 4.5 | 6.5 | 9 | 9 | 8.5 | 6.5 | 7 |
| Language | 5.5 | 6 | 8.5 | 8.5 | 8.5 | 6 | 7 |
| Visuals | 3 | 3 | 9 | 9 | 8.5 | 5 | 4 |
| Structure | 5.5 | 6.5 | 8.5 | 9 | 8.5 | 7 | 7.5 |
| Layering | 6 | 6.5 | 9 | 8.5 | 9 | 7 | 5 |
| Consistency with approved pages | 5 | 5.5 | 9 | 9 | 8.5 | 4 | 4 |
| Accuracy signals | 4.5 | 6 | 8.5 | 9 | 8.5 | 7 | 7.5 |
| **Average** | **4.9** | **5.7** | **8.8** | **8.9** | **8.6** | **6.1** | **6.0** |

### Three highest-leverage findings

**1. "Three kinds of row" (accuracy signals): the page contradicts itself about which rows are "Only hidden at the till".**
The opening says three rows carry that line: **POS settings**, **Orders** and **Customers**. It also says they do nothing in 2.1.0. Then "Three kinds of row" says the "Only hidden at the till" rows are **Change a line's price**, **Add a custom item, fee or shipping** and **Change tax or mark a sale tax exempt**. The original three are filed under "No effect yet" instead. A reader who arrived from **Learn more** on one of those rows now has two different answers.

*Smallest fix:* rename the second kind to something like "Hidden at the till, not checked by your store". Then add one sentence saying whether those three rows show the "Only hidden at the till" line on screen. Also cut "as above" from the "No effect yet" paragraph and name those three rows as the ones that carry the line.

**2. Opening paragraphs (task clarity / layering): the reader no longer has a next step, and the path to the Access screen was deleted.**
The baseline gave the route **WP Admin > POS > Settings > Access > choose the role** and said which row to switch off instead. The new version says no row works yet and stops there. It doesn't say what to do in the meantime, and the menu path is gone from the page, so it's now harder to find.

*Smallest fix:* put the path back as one line. Then add one sentence on what a store can do in 2.1.0, or say plainly that nothing can, for example: "Until then, a role you don't trust with orders or customers shouldn't have **Use the POS**." Mark the hedged lines ("yet", "meant to", "usually … though a store error can show it too") with the version where the behaviour changes, so they read as facts rather than guesses.

**3. Whole page, mainly "Rows that say 'Only hidden at the till.'" and "How fast a change reaches a till" (visuals / consistency): there are no screenshots, though the text depends on things on screen.**
The page asks the reader to recognise a row's grey line, the **Pages** group, **Learn more**, and the **Refresh permissions** button with five status lines. All three approved pages use numbered, labelled shots for exactly this kind of thing. The page also links "Close the Register", but the approved page is titled **Open the Register**, and counting and closing is a section inside it.

*Smallest fix:* add one labelled shot of the Access table, with numbers on the group heading, the row name, the "Only hidden at the till" line, **Learn more** and the switch. Add a second of **Store health > Database > Permissions**, with numbers on the button and the status line. Point the link at **Open the Register → Count and close**.
