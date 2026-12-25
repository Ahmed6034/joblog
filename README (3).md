# Job Log

Job paperwork for Baker Hughes completion jobs, built to be used on a phone on site.

One place to type the job header once, record each operation with the date and time it happened,
keep a reusable list of equipment with material and serial numbers, and print the forms ready for
the customer's company man to sign:

- Completion Job Log (dated operations and remarks, signature block)
- Service Ticket for rental equipment
- Service Ticket for saleable equipment
- Personnel and Services Charges
- Equipment Movement Record (load out list)

Equipment is stored once in a catalogue with a category (Rental or Saleable), so a job splits its
items into the two tickets by itself. Removing a line from a job never deletes it from the catalogue.

## Importing a material list

Equipment can be typed in, or imported from the material list file that comes with the job (xlsx, csv,
or a digital PDF). The file is read on the device with the parsers in `vendor/`: SheetJS for
spreadsheets (Apache-2.0) and Mozilla's pdf.js for PDF text (Apache-2.0). Columns are matched by their
header names, so the header row can sit anywhere in the sheet. Parsed lines are shown for review before
anything is saved, and each line can be edited or removed there.

Scans and photographs of a printed list are not supported: reading them reliably needs OCR, and a
misread serial number on a service ticket is worse than typing it.

## How it works

- Offline first. Everything lives in the browser's local storage on the device; the app makes no
  network requests of any kind after the first load.
- Install it from Chrome on Android (menu, then Install app / Add to home screen).
- Settings has a backup that writes a JSON file, and a restore that reads it back. Take the backup
  regularly; clearing the browser's site data would erase the jobs.
- Printing uses the browser's print dialog, so "Save as PDF" works too. A4.

No build step, no dependencies. Open `index.html`, or serve the folder.

## Files

| file | what it is |
| --- | --- |
| `index.html` | the shell |
| `app.css` | layout and the print styles for the forms |
| `app.js` | the whole app: storage, screens, and the printed forms |
| `sw.js` | service worker, caches the app for offline use |
| `manifest.webmanifest` | install metadata |
| `icon.svg`, `icon-192.png`, `icon-512.png` | icons |

## A note on the data

Job data stays on the device. Nothing is uploaded, sent or synced anywhere.
