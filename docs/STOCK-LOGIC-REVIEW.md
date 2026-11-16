# Inventory and purchase logic review — 16 November 2026

Scope: independent test site only. No data migration or user-record rewrite.

Reviewed pathways: standalone inventory creation, inventory creation linked to an existing purchase, legacy inventory-plus-new-purchase command, manual New/Used additions, receipt creation into new/existing inventory, combined-price component receipts, historical links, expense-only entries, receipt quantity/condition/target changes, refunds/returns, deletion, installation/uninstallation, consumption, duplicate purchase detection, revision conflicts, backup validation and CSV links.

Verified defects fixed:
- The legacy purchase command used a different quantity-delta mechanism and saved no receipt. Deletion could consequently leave its received stock behind. New legacy commands now use the same receipt engine as the current editor; pre-existing historical links are not retroactively assumed to be receipts.
- Switching a saved historical link into a receipt could add already-recorded stock again. Such conversions are rejected with instructions to retain the link and record genuine additional stock separately.
- A combined-price line's quantity could be counted as physical stock when calculating returns. New return requests use only component quantities for combined purchases. Existing recorded refunds remain intact. Historical bundles without component quantities require an Inventory stock adjustment plus a financial refund; the app explains this limitation.
- Add inventory could link a new item to a bundle already containing received components. That duplicate-prone path now directs the user to existing links.
- Switching a received line to New item reused its old receipt identity. The form now assigns a new line identity, allowing the receipt engine to reverse the old receipt and receive the new item atomically, subject to available stock.
- Invalid stock condition strings fell through to automatic condition handling. Explicit unknown conditions are now rejected.

Validation: 88 tests passing and TypeScript passing, including eight added regression scenarios. Two pre-existing error-message assertions updated because the unified engine and earlier return-capacity validation now reject the same unsafe requests with more precise messages. No production or copied user records were changed during testing.

Limits: stock is aggregated by item and condition, not serialized or tracked by purchase lot. A receipt reversal checks available stock in the relevant condition; it cannot identify which physically identical unit came from which order. Historical links alone do not establish received quantities or unknown component prices. Manual stock additions are intentional count adjustments and do not infer a purchase or expenditure. No claim of exhaustive proof or physical Android testing for this change.
