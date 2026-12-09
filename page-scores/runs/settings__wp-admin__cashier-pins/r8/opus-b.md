<!-- page-scores run: doc=settings/wp-admin/cashier-pins climb=settings__wp-admin__cashier-pins round=8 judge=opus-b -->
| Category | Cashier PINs (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 6.5 | 7.5 | 9 | 9 | 8.5 | 6 | 7 |
| Language | 6.5 | 7 | 8 | 8.5 | 8.5 | 6.5 | 7 |
| Visuals | 3 | 3 | 9.5 | 9 | 9 | 5 | 4 |
| Structure | 6.5 | 8 | 9 | 9 | 8.5 | 7 | 7 |
| Layering | 6 | 8.5 | 9.5 | 9 | 9.5 | 7 | 5.5 |
| Consistency with approved pages | 5 | 6 | 9.5 | 9.5 | 9.5 | 4 | 4 |
| Accuracy signals | 5.5 | 6 | 9 | 9 | 9 | 8 | 8 |
| **Average** | **5.6** | **6.6** | **9.1** | **9.0** | **8.9** | **6.2** | **6.1** |

1. **Intro and "Turn on Cashier PINs" step 3. Category: accuracy signals.** The page contradicts itself:
   - The first line says a PIN "is meant to let" each person take over the till. That reads as a guess.
   - Step 3 then says "Choose when the till locks itself."
   - But the warning box and "Not in this release" both say the till never locks itself and never asks for a PIN.

   A reader who follows the steps will expect the till to lock, and it won't. There's also a broken bold mark in "A PIN is set (since the date it was set\*\*)\*\*", which looks unfinished.

   **Smallest fix:**
   - Change "is meant to let" to "will let, in a later release,".
   - Add to the end of step 3: "Tills ignore this setting in 2.1.0."
   - Fix the bold so it reads **A PIN is set (since** *date***)**.

2. **"Turn on Cashier PINs" and "Set a person's PIN". Category: visuals.** The page has no screenshots at all. Every approved page leads each task with a screenshot and numbered labels for each control. Here, the reader has to find "below the Till settings table" and "WCPOS cashier PIN … PIN … Remove PIN" from text alone.

   **Smallest fix:** add two labelled screenshots in the approved style, with the same numbered-key list underneath:
   - POS > Settings > Checkout, with labels on Cashier PINs and Lock the till.
   - The user profile's WCPOS cashier PIN section, with labels on PIN, the "A PIN is set" status line and Remove PIN.

3. **End of "Set a person's PIN". Category: structure and layering.** The problem cases are loose paragraphs at the end of the steps section:
   - **Forgot it:** a person has forgotten their PIN.
   - **Left:** a person has left.
   - Two people have the same PIN.
   - The "The PIN must be 4 to 6 digits" error.

   Every approved page collects these under **If something goes wrong**. Since the baseline, that heading and the "A cashier has left, or forgot their PIN" fold-out have both gone, so these cases are now harder to find. Two links also disagree for one case: "Sign a device out" in the text, "Sessions" in the related links.

   **Smallest fix:**
   - Move these four items under a new **If something goes wrong** heading, written in the anchors' "**Problem.** Fix." form.
   - Point the "Left" item at Sessions, the same link the related links use.
