# Translations

The English pages in the root are the source. `nl/`, `de/`, `es/` and `fr/` are generated.

1. Change texts in the English pages.
2. Add or update the line in `t_html1.txt`, `t_html2.txt` (page texts) or `t_js.txt` (texts the booking scripts write):
   `English || Nederlands || Deutsch || Español || Français`
3. Run `python3 tools/i18n/build.py`. It rebuilds the language folders and `assets/i18n.js`, and lists English texts that have no translation (guest reviews and names stay in English on purpose).

`build.py` also writes the search engine parts through `seo.py`: page titles, canonical and language links, link previews (Open Graph), structured data (schema.org), plain-HTML apartment cards for crawlers, `sitemap.xml`, `robots.txt` and `llms.txt`. Guest reviews are in `t_reviews.txt`.
