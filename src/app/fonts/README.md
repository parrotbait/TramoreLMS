# Fonts

**Barlow Condensed**, weights 600 and 700, Latin letters only. Used for headings (`src/app/layout.tsx`), except on the Pick and Picks screens, which keep the plain font. Those are marked with the `plain-headings` class (`src/app/globals.css`).

- Source: Google Fonts, https://fonts.google.com/specimen/Barlow+Condensed. The files are the Latin subset, as Google serves them.
- Licence: SIL Open Font License 1.1. Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow). The licence allows use and copying in a project like this one, as long as the font is not sold on its own.
- The Latin letters include the fadas used in Irish names (á é í ó ú).
- They are kept here so a build never needs the internet.

To change the font, replace these files and the `localFont` setting in `layout.tsx`.
