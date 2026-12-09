<!-- page-scores run: doc=settings/wp-admin/cashier-pins climb=settings__wp-admin__cashier-pins round=8 judge=opus-a -->
| Category | Cashier PINs (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 6.5 | 8 | 9 | 9 | 8.5 | 7 | 7.5 |
| Language | 6 | 6.5 | 8 | 8.5 | 8 | 6 | 7 |
| Visuals | 2 | 2.5 | 9 | 9 | 8.5 | 4 | 4 |
| Structure | 7 | 8 | 9 | 9 | 8.5 | 7 | 7.5 |
| Layering | 5 | 8 | 9 | 9 | 9 | 8 | 6 |
| Consistency with approved pages | 5 | 7 | 9.5 | 9.5 | 9 | 4 | 4.5 |
| Accuracy signals | 4.5 | 7 | 8.5 | 9 | 8.5 | 8 | 8 |
| **Average** | **5.1** | **6.7** | **8.9** | **9.0** | **8.6** | **6.3** | **6.4** |

1. **Intro, the "Tills don't ask for a PIN yet" call-out, and "Turn on Cashier PINs" step 3 (accuracy signals).** The page contradicts itself. Step 3 says to "Choose when the till locks itself" and lists the timings. The call-out says "a till never locks itself or asks for a PIN." The intro hedges with "is meant to let." The paragraph "A PIN is a till lock, not a login" then makes a firm claim about something that doesn't work yet. A reader can't tell what is true today. **Smallest edit:** change "is meant to let" to "will let". Rewrite step 3 as "Choose a **Lock the till** setting. Your store saves it for when tills support PINs; today no till locks itself." Cut the "not a login" paragraph down to the one sentence about signing out of WordPress on a browser till, and move that sentence into "What a PIN protects."

2. **"Turn on Cashier PINs" and "Set a person's PIN" (visuals).** The page has no screenshots, yet both tasks happen on WP Admin screens the reader has to find. All three approved pages put a numbered, labelled shot on each task screen. **Smallest edit:** add two numbered shots in the approved style:
   - **Checkout settings:** the Till settings table as a landmark, the Cashier PINs switch, and the Lock the till menu.
   - **WCPOS cashier PIN section of the user profile:** the PIN field, the "A PIN is set / No PIN set" status line, the Remove PIN tick box, and Update User.

   Each label gets a one-line key underneath, as on Open the Register.

3. **End of "Set a person's PIN" (layering, structure and consistency).** Several problems sit loose in the body text after the steps: "Forgot it", "Left", the shared-PIN warning and the "The PIN must be 4 to 6 digits" error. The "If something goes wrong" section that all three approved pages have, and the baseline had, is gone. The meaning of each Lock the till option has also been dropped. A stray-asterisk formatting error shows on screen as "(since the date it was set**)**". **Smallest edit:**
   - Move those four items into an "If something goes wrong" section placed before "Related Documentation", in the approved bold-lead-in style.
   - Put back one line per Lock the till option ("After each sale: the next person unlocks it with their PIN").
   - Fix the stray `**` so the text reads "A PIN is set (since *date*)".
