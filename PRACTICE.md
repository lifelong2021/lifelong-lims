# Lifelong LIMS • Windows practice build

Extract the full branch ZIP to a separate, private folder. With Node.js 24 or newer and internet for dependency downloads, double-click **Start-Practice.cmd**. The first launch installs locked dependencies, builds the app and runs tests. Keep the window open. Use the username and temporary password in that window at http://127.0.0.1:43127. The Control Centre uses the same temporary password. Close the terminal to stop.

Practice mode uses server/practice.sqlite, a separate database in the extracted folder. It does not open the normal lab database, start a LAN listener or connect WhatsApp. Restarting from the same folder keeps records and rotates the admin password. Only use fictional patients. Do not use npm start for practice. Do not share this folder or upload database files.

## Try one visit
1. Create a fictitious patient. Select the built-in CBC, FBS and URINE codes, add the collection details, select STAT and record a partial payment.
2. Search by lab number and press Enter. Check that all ordered tests open together. Try blank, + and ++ in the urine fields. Switch patients and reopen the draft.
3. In the barcode window open Sheet Map and choose Pick individual labels. Select 1, 7 and 24. Test on plain A4 at 100% and decline the print confirmation until alignment is correct.
4. Use Control Centre to set the letterhead and margins. Choose a private PDF folder in result entry before verifying a complete fictional visit. Check both PDFs and the last page. Never release a practice report.

## Optional local master data
Under Test Master or Doctor Master, expand Import and choose the corresponding original text PDF. Review extracted rows, especially shortened names and empty samples. Enter the practice administrator password to save. The expected counts are 429 prices and 78 referrals. Existing tests are preserved. Imported LIST codes are separate catalogue entries and require parameter setup. Doctor import reads names only. No PDF data is committed by the importer.

## Limits
This branch is for local testing. It has no production authorization review or clinical validation. No real patient records, messaging, LAN deployment or clinical use. Check the output of the build and tests before evaluating the interface.
