# Fonts

Inter (text and forms) and Anek (headings, rates, and the Hindi names of materials). Both are under the SIL Open Font
License, in `OFL.txt`. The files hold only the characters the site uses, 80 KB in all, and come from our own site, so a
page never waits for another server and the phone apps have them offline.

`anek-devanagari-words.woff2` holds only the words in `src/data/hindiWords.js`. After adding a word there, build the
files again with `scripts/fonts/build.py`; the steps are at the top of that file. It stops if a word would be drawn wrongly.
