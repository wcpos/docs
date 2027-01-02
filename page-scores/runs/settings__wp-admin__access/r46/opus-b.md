<!-- page-scores run: doc=settings/wp-admin/access climb=settings__wp-admin__access round=46 judge=opus-b -->
| Category | Staff Permissions (page) | Baseline | Open the Register | Checkout | Product Panel | Square: Build your customer's cart | Shopify: Processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 7 | 8.5 | 9 | 8.5 | 6 | 7.5 |
| Language | 6.5 | 6.5 | 8 | 8.5 | 8 | 6 | 7 |
| Visuals | 8 | 7 | 8.5 | 8.5 | 9 | 4 | 4.5 |
| Structure | 7 | 6.5 | 8.5 | 8.5 | 8.5 | 7 | 7 |
| Layering | 8.5 | 8.5 | 8.5 | 8.5 | 8.5 | 7.5 | 5.5 |
| Consistency with approved pages | 8 | 7.5 | 9 | 9 | 9 | 5 | 5 |
| Accuracy signals | 6.5 | 6.5 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| **Average** | **7.43** | **7.07** | **8.50** | **8.64** | **8.57** | **6.07** | **6.29** |

**1. Partly granted rows and restoring the defaults: accuracy signals.** The warning and the screenshot contradict each other. The warning says "Restoring defaults can undo another plugin's change". The dialog in the screenshot says "Permissions added by other plugins are left alone." A reader can't tell which one to believe right before a step that's hard to undo. **Smallest fix:** check which behaviour is true. Then reshoot the dialog, or change the warning so both say the same thing. For example, say that only permissions WCPOS also sets go back, and that anything else another plugin added is left alone.

**2. Every permission, in plain words (intro), and What each default role can do, at a glance: accuracy signals.** The intro says "Administrator and Shop Manager start with every row on." The next sentence makes an exception: Shop Manager's **Edit a customer** shows unticked. Then the at-a-glance list says "Shop Manager: every row" again. Saying "every row" twice and then contradicting it reads like a guess. **Smallest fix:** change the first sentence to "Administrator starts with every row on; Shop Manager with every row but one (see below)". In the at-a-glance list, change "every row" to "every row except the ticked-off Edit a customer (they can still edit customers)".

**3. Change what a role can do, the paragraph after step 4: task clarity and layering.** The paragraph says an online till picks up a change "at its next sync". It doesn't say how to apply the change straight away. That's **Refresh permissions** in **Store health** at the till, which the page only mentions far below, under "A user with more than one role" and "If something goes wrong". The person making the change can't see that option at the point where they need it. **Smallest fix:** add one sentence to the end of that paragraph: "To apply it now, press **Refresh permissions** in **Store health** at the till."
