<!-- page-scores run: doc=settings/wp-admin/customer-tax-ids climb=settings__wp-admin__customer-tax-ids round=21 judge=opus-b -->
| Category | Customer Tax IDs (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 8 | 6.5 | 8.5 | 9 | 8 | 6 | 7.5 |
| Language | 7 | 6 | 8 | 8.5 | 8 | 5.5 | 7 |
| Visuals | 8 | 7 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 7.5 | 6.5 | 8.5 | 9 | 8 | 6.5 | 7.5 |
| Layering | 8.5 | 8 | 9 | 9 | 9 | 7 | 5.5 |
| Consistency with approved pages | 8 | 7 | 9.5 | 9.5 | 9 | 3 | 3.5 |
| Accuracy signals | 8.5 | 6.5 | 9 | 9 | 8.5 | 7.5 | 7.5 |
| **Average** | **7.9** | **6.8** | **8.8** | **9.0** | **8.4** | **5.5** | **6.0** |

### Findings

1. **Add a tax ID to one sale: structure (and visuals)**
   - **What's wrong:** The Edit Customer Address screenshot and its six-item list sit between step 2 and step 3. On a phone, steps 3 and 4 end up a full screen below step 2, so the cashier has to scroll past the list to find the next step. Step 3 (Also save to customer) also repeats label 6 word for word. The labels also go to the wrong things. Name and Shipping Address (1 and 3) aren't part of this task. Close, which is the button in step 4, has no number.
   - **Smallest fix:** Move the screenshot and its list below step 4, with a lead-in like "Here a Tax ID row is open on a sale:". That matches the "Add a tax ID to a customer" section. Then move label 1 from Name onto the Close button.

2. **If something goes wrong (and the Also save to customer label): language and consistency**
   - **What's wrong:** "Your WordPress role can't edit customers" is internal product language. The approved pages say "permission" and link to Access, as in "Without the See expected cash permission… See Access". The page also spells the same colour two ways: "The gray example" in the customer form list and "It's grey" in the pin list.
   - **Smallest fix:** Change the wording to "you don't have permission to edit customers. See Access." in both places it appears. Change "gray" to "grey".

3. **If something goes wrong (format warning screenshot): visuals**
   - **What's wrong:** The new screenshot shows the right warning text, which fixes the baseline mismatch with "Format does not match the selected type". But it has no labels. The cashier has to work out which of the Type, Country and ID boxes the first bullet is about. That bullet tells them to check Type first, then the number, then Country, and none of those boxes is marked.
   - **Smallest fix:** Add three numbers: 1 on the warning line, 2 on Type, 3 on Country. In the first bullet, refer to them in that order, as in "check the Type (2)… check the Country (3)".
