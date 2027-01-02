<!-- page-scores run: doc=pos/index climb=pos__index round=12 judge=opus-b -->
| Category | Sell (page) | Baseline | Open the Register | Checkout | Product Panel | Square | Shopify |
|---|---|---|---|---|---|---|---|
| Task clarity | 6.5 | 6.5 | 8.5 | 8.5 | 8 | 6 | 7.5 |
| Language | 7 | 7 | 7.5 | 7.5 | 8 | 5.5 | 6.5 |
| Visuals | 7.5 | 7.5 | 8.5 | 9 | 8.5 | 3 | 3 |
| Structure | 8 | 8 | 8.5 | 8.5 | 8 | 7 | 7 |
| Layering | 8.5 | 8.5 | 9 | 9 | 9 | 8 | 5 |
| Consistency with approved pages | 7.5 | 7.5 | 9 | 9 | 8.5 | 4 | 4 |
| Accuracy signals | 8 | 8 | 8.5 | 8.5 | 8.5 | 7 | 7.5 |
| **Average** | **7.6** | **7.6** | **8.5** | **8.6** | **8.4** | **5.8** | **5.8** |

The page's text (`page.txt`) is word-for-word the same as the baseline's. I compared the desktop screenshots side by side at five scroll positions, plus the first phone screens, and found no difference, so the two columns get the same scores.

1. **Find your way around: visuals.** On a phone, the first screenshot shrinks the whole desktop till to about 330 px wide. You can't read its 10 numbered labels, and labels 2, 3 and 4 sit almost on top of each other in the bottom-left corner (`page-phone-01.png`). Label 6 (the divider) points at a handle that is close to invisible at any width. This is the main picture of the page, and it fails on the device the cashier is holding. **Smallest fix:** at phone width, replace it with two cropped shots, one of the menu rail (labels 1–4) and one of the cart side (labels 5–10). Or make the image open full-screen with a tap.

2. **Jump links, Related Documentation and the sidebar: consistency.** One place can go by two names on this page. The sidebar says **Find Products**, **Take Payment** and **Receipts and the Paid Screen**. The jump links and the Related cards say **Find a product**, **Product Panel** and **Checkout**. The approved page's own title is "Product Panel". Also, label 4 calls Support "the WCPOS chat" while the menu list calls it "the WCPOS Discord chat". A cashier who looks for "Take Payment" in the sidebar won't link it to "Checkout". **Smallest fix:** give each destination one name and use it in the jump links, the label text and the Related cards, matching the sidebar. Use one wording for Support in both places.

3. **"Register closed?" call-out and If something goes wrong: structure and language.** The most common thing a cashier gets stuck on is that the bar says **Closed** and nothing goes in the cart. On this page, that is only in a grey call-out at the top, written in setting language ("With **Open and close the register** switched on…"). The troubleshooting section has no entry for it, but it does have entries for "This screen doesn't exist" (old bookmarks) and Store health logs. "On the free plugin" is also wording for the store owner, not the cashier. **Smallest fix:** add a first entry under If something goes wrong: "**The bar says Closed.** You can search and check prices, but you can't sell until the register is open. See Open the Register." Then cut the call-out to one line that doesn't name the setting.
