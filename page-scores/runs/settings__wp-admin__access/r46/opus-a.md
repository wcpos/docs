<!-- page-scores run: doc=settings/wp-admin/access climb=settings__wp-admin__access round=46 judge=opus-a -->
| Category | Staff Permissions (page) | Baseline | Open the Register | Checkout | Product Panel | Square: Build your customer's cart | Shopify: Quick reference – processing a sale |
|---|---|---|---|---|---|---|---|
| Task clarity | 7.5 | 7 | 9 | 9 | 8.5 | 6.5 | 8 |
| Language | 6.5 | 6.5 | 8.5 | 9 | 8.5 | 7 | 7.5 |
| Visuals | 8 | 7.5 | 9 | 9 | 9 | 3 | 4 |
| Structure | 7 | 6.5 | 9 | 9 | 8.5 | 7 | 8 |
| Layering | 8.5 | 8 | 9 | 9 | 9 | 7.5 | 6 |
| Consistency with approved pages | 8 | 8 | 9.5 | 9.5 | 9 | 5 | 5.5 |
| Accuracy signals | 7 | 7 | 9 | 9 | 8.5 | 8 | 8 |
| **Average** | **7.5** | **7.2** | **9.0** | **9.1** | **8.7** | **6.3** | **6.7** |

### Top three findings for the page

1. **Partly granted rows and restoring the defaults: accuracy signals.** The page contradicts itself. The dialog screenshot says "Permissions added by other plugins are left alone." The warning right under it now says "RESTORING DEFAULTS CAN UNDO ANOTHER PLUGIN'S CHANGE", which is a sharper clash than the baseline's title. A reader can't tell which to believe before pressing the button. **Smallest fix:** say which case each one covers. Retitle the warning "Restoring defaults resets anything WCPOS also sets" and add one sentence: "Permissions only another plugin uses are left alone, as the dialog says; a permission WCPOS also sets goes back to the WCPOS default."

2. **When a cashier sees "You don't have permission": task clarity and structure.** The cashier call-out at the top sends people to this section. But they only learn that these hints come with WCPOS Pro after the whole list of hints, and without Pro the same controls say **Upgrade to Pro**. A store without Pro reads the full list matching hint text to rows before finding out their till never shows it. **Smallest fix:** move the sentence "These hints come with WCPOS Pro. Without Pro, the same controls say Upgrade to Pro instead, whatever the role allows." up to be the first line of the section, before the example hint.

3. **Every permission, in plain words → Pages, "Store health and logs": accuracy signals.** This round changed the row's "when off" text to "Store health still opens, but your store doesn't send it the registers' health." The row is named "…and logs", but the new text no longer says what happens to the logs. The baseline said the store refuses both. It now reads as a hedge, and an admin can't tell whether switching it off hides the logs. **Smallest fix:** add one clause saying what happens to the logs, for example "…doesn't send it the registers' health or the logs." Or, if logs still show, say "The logs still show."
