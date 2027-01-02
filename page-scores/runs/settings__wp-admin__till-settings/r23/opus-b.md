<!-- page-scores run: doc=settings/wp-admin/till-settings climb=settings__wp-admin__till-settings round=23 judge=opus-b -->
| Category | Till Settings | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7 | 6.5 | 8.5 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 5.5 | 5.5 | 7.5 | 8 | 8 | 5.5 | 7 |
| Visuals | 6 | 6 | 9 | 9 | 9 | 3 | 3.5 |
| Structure | 7 | 6.5 | 8.5 | 9 | 8.5 | 7 | 7 |
| Layering | 8 | 7.5 | 9 | 9 | 9 | 8 | 6 |
| Consistency with approved pages | 7 | 7 | 9 | 9 | 8.5 | 4 | 4 |
| Accuracy signals | 7 | 6.5 | 8.5 | 8.5 | 8.5 | 7.5 | 8 |
| **Average** | **6.8** | **6.5** | **8.6** | **8.8** | **8.6** | **5.9** | **6.1** |

**1. "The Till settings table": the WITH WCPOS PRO call-out (structure, consistency, accuracy signals)**
- **What's wrong:** This round added the Pro call-out between the screenshot key and the "Lock a setting" steps. It breaks the path from "here is the table" to "here is how to lock a row". The approved pages put this call-out at the end, just before Related Documentation. It also says Lock the till "can also be set on a store's own page", while the "Lock the till" section says tills don't act on that setting yet. Read together, those two lines look like a contradiction.
- **Smallest fix:** Move the call-out to just after "Not in this release". In its last sentence, add "(tills don't act on it yet)" after **Lock the till**.

**2. "The Till settings table": the WP Admin screenshot (visuals)**
- **What's wrong:** At phone width the whole table shrinks to about 380 px. The row names, the "Set in … settings" text and the small "Set by your store on every till" line can't be read, and markers 1, 2, 4 and 5 sit on text nobody can see. The key under the shot then describes things the reader can't find in it. The approved pages' shots stay readable on a phone.
- **Smallest fix:** On phone width, use a tighter crop of the same shot: the column headings, the Quick discount keys row and one unlocked row, with markers 1–4 kept. Put the "Set in … settings" rows (marker 5) and the Lock the till dropdown (marker 6) in a second small crop, or let the reader tap to zoom.

**3. "The six settings" (Default customer entry and the paragraph after the list): setting names (consistency, accuracy signals)**
- **What's wrong:** This page writes "Default POS customer" and "Use cashier account". The approved Checkout page writes **Default POS Customer** and **Use Cashier Account**. A reader moving between the two pages can't tell which matches the screen, and one of the two pages looks like a guess.
- **Smallest fix:** Use exactly what the WP Admin screen shows, with the same capital letters, in both places on this page. If the screen uses lower case, flag the Checkout page instead.
