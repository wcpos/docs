<!-- page-scores run: doc=settings/wp-admin/access-refused climb=settings__wp-admin__access-refused round=29 judge=opus-b -->
| Category | When a Cashier Is Refused | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 7 | 8.5 | 8.5 | 8 | 6 | 7.5 |
| Language | 7 | 7 | 8 | 7.5 | 7.5 | 6 | 7 |
| Visuals | 7.5 | 7 | 9 | 9 | 8.5 | 3 | 3 |
| Structure | 7.5 | 7 | 8.5 | 8.5 | 8 | 7 | 7 |
| Layering | 8 | 8 | 8.5 | 8.5 | 9 | 7.5 | 5.5 |
| Consistency with approved pages | 8 | 7.5 | 9 | 9 | 9 | 5 | 5 |
| Accuracy signals | 8 | 7.5 | 8.5 | 8.5 | 8.5 | 7.5 | 7.5 |
| **Average** | **7.64** | **7.29** | **8.57** | **8.50** | **8.36** | **6.00** | **6.07** |

1. **The messages, one by one (task clarity).** This table is where the cashier finds out what to do next. But half its rows just say "Get a manager", and the page has already said "A manager can't override a permission on your till". The cashier is left unsure what the manager will actually do, and the steps for it are in a section the table never links to. **Smallest fix:** make every "Get a manager" cell a link to Ask a manager, so it reads "Get a manager: see Ask a manager". The steps for that path are then one tap away, the same way the last two rows already link to No access at all.

2. **What a cashier sees, second screenshot, the one for a role that has both (visuals / accuracy signals).** Marker 2 sits on the Soy Candle row, but the discount keys open from the Ceramic Mug's $40.00 price. The caption also says "opens a keypad", yet the shot shows only the eight discount keys and no number keys. A cashier who matches the picture to their own till will look in the wrong place. **Smallest fix:** move marker 2 onto the mug's price or the block of discount keys, and change the caption to: "Tapping the price opens the discount keys. This store has eight, −5% to −50%."

3. **Permissions that cover a whole page (layering / structure).** The paragraph about the Access screen ("POS settings, Orders and Customers rows are marked Not enforced yet… Switching them off changes nothing at the till") is for the owner. It sits in the cashier's half of the page, between the table of whole-page permissions and No access at all. A cashier scrolling for help with signing in has to read through WP Admin internals that they can't act on. **Smallest fix:** move that paragraph, unchanged, to just below the steps in For the owner. In its place, leave one line: "Owner? Some rows on the Access screen don't change the till yet: see For the owner."
