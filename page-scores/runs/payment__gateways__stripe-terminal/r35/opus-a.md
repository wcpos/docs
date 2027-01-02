<!-- page-scores run: doc=payment/gateways/stripe-terminal climb=payment__gateways__stripe-terminal round=35 judge=opus-a -->
| Category | Stripe Terminal (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 8 | 8 | 9 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 8 | 8 | 8.5 | 8.5 | 8 | 7 | 7.5 |
| Visuals | 8 | 8 | 9 | 9 | 8.5 | 4 | 4 |
| Structure | 8.5 | 7.5 | 9 | 9 | 8.5 | 7 | 7.5 |
| Layering | 9 | 9 | 8.5 | 9 | 9 | 7.5 | 6 |
| Consistency with the approved pages | 8.5 | 8.5 | 9.5 | 9.5 | 9 | 5 | 5 |
| Accuracy signals | 8.5 | 8 | 8.5 | 8.5 | 8.5 | 7.5 | 7.5 |
| Admin setup | 9 | 8 | 7 | 6.5 | 6 | 6.5 | 5 |
| **Average** | **8.44** | **8.13** | **8.63** | **8.63** | **8.25** | **6.38** | **6.25** |

1. **Phone orders on the Stripe Terminal tile (Visuals).** This is now the main way to take a phone order, and it has no screenshot. The Legacy tab fallback underneath it does have a labelled shot. So the cashier sees a picture of the rare route and none of the usual one. The checkbox only shows for some readers, which makes it the thing they most need to see. **Fix:** add one cropped shot of the tender pane with an S700 chosen. Label three things: the reader button, the **Phone order: key the card in on the reader** checkbox (ticked), and **Send … to Stripe Terminal**.

2. **Set up in WP Admin, step 3 (Admin setup / Structure).** The first **Save changes** is at the end of a dense paragraph. That paragraph also covers the Publishable-key warning, restricted keys, the "shown only once" note and how a saved key displays. Step 4 depends on that save, because the location lists stay empty until a key is saved. An admin who skims will miss it and get stuck at step 4. **Fix:** move "Then click **Save changes**: the location lists in step 4 fill only once a key is saved" out of the paragraph into its own sentence. Put it straight after the two key bullets, before the Publishable-key warning.

3. **Phone orders (MOTO), intro paragraph (Task clarity).** "If you see a Phone order checkbox, take it on the tile. If you don't, use the Legacy tab" gives the cashier a choice before they've read either method. Then step 4 of Set up phone orders adds plugin version numbers the cashier can't check. **Fix:** change the intro to one rule they can see for themselves: "Tap the **Stripe Terminal** tile and choose an S700, S710 or WisePOS E. No **Phone order** checkbox? Use the Legacy tab." Leave the version line only in the manager's setup list.
