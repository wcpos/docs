<!-- page-scores run: doc=settings/wp-admin/access-refused climb=settings__wp-admin__access-refused round=8 judge=opus-a -->
| Category | When a Cashier Is Refused | Baseline | Open the Register (j1) | Checkout (j2) | Product Panel (j12) | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 7 | 6.5 | 8.5 | 8.5 | 8 | 6.5 | 7.5 |
| Language | 5.5 | 6.5 | 7.5 | 8 | 8 | 6 | 7 |
| Visuals | 3 | 3 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 6.5 | 6.5 | 8.5 | 8.5 | 8 | 7 | 7.5 |
| Layering | 6.5 | 6.5 | 8.5 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 5.5 | 5.5 | 9.5 | 9.5 | 9 | 4 | 4.5 |
| Accuracy signals | 6 | 6 | 8.5 | 8.5 | 8.5 | 7.5 | 7 |
| **Average** | **5.71** | **5.79** | **8.57** | **8.71** | **8.43** | **5.93** | **6.14** |

**1. Whole page, Visuals (also Consistency).** The page has no screenshot. All three approved pages teach with numbered shots. Two spots need one badly:
- **The cashier's side:** a cart showing the red "You are not allowed to give discounts. The price was put back." message, with no Add discount button and the line price read-only. Right now the cashier has to picture a screen they have never seen.
- **The owner's side:** the Access screen with Show only restrictions turned on.

Smallest fix: add two annotated shots in the approved style. Put one under "What a cashier sees", labelling (1) the red message, (2) where Add discount would be, (3) the read-only price and (4) the cashier field. Put the other in "For the owner", labelling the role picker, Show only restrictions and one row switch.

**2. "No access at all" and "For the owner" step 4, Accuracy signals (also Language).**
- **Contradiction:** A cashier who has lost access, or who lacks Store health and logs, is told to press Refresh permissions in Store health > Database. The page's own "Permissions that cover a whole page" table says the store refuses Store health for that role, so the step may be impossible for the very cashier it's written for.
- **A hedge:** "It usually means … though a store error can show the same line".
- **Product internals in the cashier's section:** "capabilities it's missing, by their WordPress names" and "Gated actions".

Smallest fix:
- Change step 4 to "a manager, or anyone whose role has Store health, presses Refresh permissions".
- Change the first No access bullet to: "If you see 'The store refused this cashier', ask a manager. They check Use the POS for your role."
- Move the capability-names sentence into the existing "An offline till and permission changes" expander, or into For the owner.

**3. "During a sale" (five subsections), Structure (also Layering and Consistency).**
- **The problem:** The cashier looks things up by the message on screen. Here they get prose about how the store works ("when the sale reaches it", "carries a payment"), and the exact messages are buried mid-sentence.
- **What changed from the baseline:** The baseline's link from Ask a manager step 2 to the list of messages is gone, so the cashier no longer gets pointed to them.
- **What the approved pages do:** They use an "If something goes wrong" shape: a bold symptom first, then what to do.

Smallest fix:
- Start each subsection with the message itself in bold, followed by one plain-language line on what happened and what to do. For example: **"You are not allowed to give discounts. The price was put back."** The discount came off; the rest of the sale is saved. Ask a manager.
- Put back the step 2 link ("If the till showed a message (see During a sale)").
