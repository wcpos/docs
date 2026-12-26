<!-- page-scores run: doc=settings/wp-admin/access climb=settings__wp-admin__access round=49 judge=opus-b -->
| Category | Staff Permissions (page) | Baseline | j1 Open the Register | j2 Checkout | j12 Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 6 | 6 | 8.5 | 9 | 8.5 | 6.5 | 7.5 |
| Language | 5.5 | 5.5 | 7.5 | 8 | 8 | 6.5 | 7.5 |
| Visuals | 7 | 7 | 9 | 9 | 8.5 | 3 | 3.5 |
| Structure | 6.5 | 6.5 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| Layering | 8.5 | 8.5 | 8 | 8.5 | 8.5 | 7.5 | 5.5 |
| Consistency with approved pages | 7.5 | 7.5 | 9.5 | 9.5 | 9.5 | 5 | 5 |
| Accuracy signals | 6.5 | 6 | 8.5 | 8.5 | 8.5 | 7.5 | 7.5 |
| **Average** | **6.8** | **6.7** | **8.5** | **8.7** | **8.6** | **6.1** | **6.3** |

1. **When a cashier sees "You don't have permission" (task clarity).** This is the section the cashier is sent to from the top call-out. It lists the tooltip wording and the box to tick for each one. Only after that list does it say these hints only appear with WCPOS Pro, and that without Pro the same controls say **Upgrade to Pro** whatever the role allows. A cashier or manager without Pro will work through the list and tick boxes that can't fix the problem. **Smallest fix:** move the sentence "These hints come with WCPOS Pro. Without Pro, the same controls say Upgrade to Pro instead, whatever the role allows." up so it sits right before the quoted tooltip.

2. **Intro, and "What each default role can do, at a glance" (accuracy signals).** The intro says "Updating to 2.1.0 changes nothing for your cashiers." The page itself contradicts this in two places:
   - **Cash:** the expected-cash setting used to be decided by Reports, and updating copies that tick onto a new row.
   - **Selling and After the sale:** these are newer rows that the store now enforces, for example by removing a discount from an open sale.

   The at-a-glance section also says "Shop Manager: every row", but the permissions section says Shop Manager's **Edit a customer** row shows unticked. **Smallest fix:** change the intro to "Updating to 2.1.0 keeps what each role could already do: see What updating to 2.1.0 changes for your roles." Then add "(Edit a customer shows unticked: see Every permission, in plain words)" after "every row" in the Shop Manager entry.

3. **How to read the table, and If something goes wrong (language).** The page often uses internal words: "a row your store enforces / doesn't enforce", "capabilities", "sync", "AUTH201", "Role Endpoint Access". The approved pages describe what the reader sees instead. **Smallest fix:** in the two "How to read the table" bullets, change "Off, on a row your store enforces" to "Off, and your store blocks it". Change "Off, on a row your store doesn't enforce" to "Off, but only hidden at the till". Then use "blocks" and "only hidden" everywhere the page now says "enforces". Leave "capability" only inside the Advanced and For developers boxes.
