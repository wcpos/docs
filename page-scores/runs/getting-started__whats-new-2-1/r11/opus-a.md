<!-- page-scores run: doc=getting-started/whats-new-2-1 climb=getting-started__whats-new-2-1 round=11 judge=opus-a -->
| Category | What's New in 2.1 (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 6.5 | 6 | 8.5 | 9 | 8.5 | 6 | 7.5 |
| Language | 5.5 | 5.5 | 7.5 | 8 | 7.5 | 5.5 | 7 |
| Visuals | 6.5 | 6.5 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 7 | 6.5 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| Layering | 7.5 | 7 | 9 | 9 | 9 | 8 | 6 |
| Consistency with approved pages | 6.5 | 6.5 | 9.5 | 9.5 | 9.5 | 4.5 | 4.5 |
| Accuracy signals | 7 | 6.5 | 8.5 | 9 | 8.5 | 7.5 | 7.5 |
| **Average** | **6.64** | **6.36** | **8.64** | **8.86** | **8.57** | **5.93** | **6.21** |

**1. Gift cards and store credit (WCPOS Pro): Accuracy signals / Visuals**
- **What's wrong:** The first screenshot says "$10.00 applied, $0.00 left". The Take button in the second says "$5.75 left". Both use the word "left" for different things: the first is what stays on the card, the second is what the customer still owes. Label 4 only says "what stays on it", so a cashier looking at both could think the card still has $5.75 on it. The Take screenshot also has only one label, so the two numbers are never connected.
- **Smallest fix:** Add one line to the Take label (label 1): "$5.75 left is what the customer still owes, not what's on the card. Take it on another tile (step 4)."

**2. Phone orders on the Stripe Terminal tile: Structure / Language**
- **What's wrong:** The new "BEFORE YOUR FIRST PHONE ORDER" box now sits ahead of the steps. It lists three setup items the cashier can't check or change: the Stripe account, the MOTO setting and the extension version. It also holds a troubleshooting line ("No Phone order tickbox…"). So the cashier has to read setup jargon before reaching step 1. The approved pages keep setup to a single linked sentence and put problems in "If something goes wrong" below the steps.
- **Smallest fix:**
  - Change the box to one sentence: "A manager sets phone orders up once (see Phone orders on the Stripe Terminal tile)."
  - Move the "No Phone order tickbox?…ask a manager" line to just after step 4, as a bold-symptom line in the approved pages' style.

**3. When your store refuses a change: Task clarity / Consistency**
- **What's wrong:** The cashier sees one of the till's messages ("The price was put back", "Kept: this sale already has a payment…", an amount showing as owing, "…Ask a manager.") and needs to find it here fast. But each bullet starts with how the store sorts the sale ("An open, unpaid sale", "A paid sale already at your store"). The message the cashier actually sees comes late in the sentence, and what to do comes last, or not at all for the refund/void case. The approved pages start each item with the symptom in bold and follow it with the action.
- **Smallest fix:** Keep the four bullets, but start each one with the till's message in bold and end it with the action. For example:
  - **"…The price was put back."** Carry on with the sale.
  - **"…Ask a manager."** Call a manager to do the refund or void.
