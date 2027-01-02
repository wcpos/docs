<!-- page-scores run: doc=pos/cart/index climb=pos__cart__index round=23 judge=opus-a -->
I've read all five anchors, the page and the baseline, and here are the scores and findings.

| Category | Cart (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 8 | 7.5 | 8.5 | 9 | 8.5 | 6 | 7.5 |
| Language | 7.5 | 7.5 | 7.5 | 8 | 7.5 | 5.5 | 6.5 |
| Visuals | 8 | 7.5 | 9 | 9 | 8.5 | 3 | 3 |
| Structure | 7.5 | 7.5 | 8.5 | 9 | 8.5 | 6.5 | 7 |
| Layering | 8.5 | 8.5 | 8.5 | 8.5 | 9 | 7 | 5 |
| Consistency with approved pages | 8.5 | 8.5 | 9 | 9 | 9 | 4 | 4.5 |
| Accuracy signals | 7.5 | 7.5 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| **Average** | **7.9** | **7.8** | **8.5** | **8.7** | **8.5** | **5.6** | **5.9** |

### Findings

**1. Tax exempt + If something goes wrong: accuracy signals**
- **What's wrong:** "The switch is greyed out: something about this order, or your role, stops you changing tax" is a guess, not an answer. The troubleshooting entry then says "For the other lines, see Tax exempt." That sends the cashier back to the section they just came from, where the reasons are hidden inside the "Why is Tax exempt greyed out?" drop-down. So the cashier goes round in a loop and never sees a cause in plain view.
- **Smallest fix:** Replace the bullet with the actual lines that can appear under the switch, one short clause each (for example, the role reason plus the order reasons that are now inside the drop-down). Then point the troubleshooting entry at that list, not at the section heading.

**2. Edit the order's address: structure / task clarity**
- **What's wrong:** "The pin is grey until the billing address has a street, city or postcode; tap it anyway" sits below the four steps. But the cashier needs it at step 1, when they're looking at a grey pin and wondering whether it works. In the baseline this was in step 1. Step 3 is also optional ("To change the customer's own profile too…"), but it's numbered like a required step, so it reads as one.
- **Smallest fix:** Move "(It's grey until the address has a street, city or postcode; tap it anyway.)" back into step 1, and start step 3 with "Optional:".

**3. Change quantity or remove an item: visuals**
- **What's wrong:** This is the task a cashier does most, and it's the only task section with no screenshot. The keypad with its **Done** tick and the line's **Remove** button are only described in text. On a phone, the nearest shot is callout 5 in "The cart at a glance", one screen up, and it doesn't show the keypad or **Remove**.
- **Smallest fix:** Add one shot of a line with the quantity keypad open, labelled at the number field and the **Done** tick, plus a second state or inset with the line total tapped, labelled at **Remove**. Use the same numbered-callout style as the other shots.
