# Search engine and AI helpers for every page: title, canonical, language links,
# link previews, structured data (schema.org), static apartment cards,
# plus sitemap.xml, robots.txt and llms.txt. Called from build.py.
import re, json, html

SITE = 'https://fincaaquarius.com'
LANGS_ALL = ['en', 'nl', 'de', 'es', 'fr']
LOCALE = {'en': 'en_US', 'nl': 'nl_NL', 'de': 'de_DE', 'es': 'es_CR', 'fr': 'fr_FR'}

TITLES = {
 'index': {'en': 'Finca Aquarius | Eco-retreat & B&B near Monteverde, Costa Rica', 'nl': 'Finca Aquarius | Eco-retreat en B&B bij Monteverde, Costa Rica', 'de': 'Finca Aquarius | Öko-Retreat & B&B bei Monteverde, Costa Rica', 'es': 'Finca Aquarius | Eco-retiro y B&B cerca de Monteverde, Costa Rica', 'fr': 'Finca Aquarius | Éco-retraite et B&B près de Monteverde, Costa Rica'},
 'apartments': {'en': 'Apartments with valley view in Monteverde | Finca Aquarius', 'nl': 'Appartementen met uitzicht op de vallei in Monteverde | Finca Aquarius', 'de': 'Apartments mit Talblick in Monteverde | Finca Aquarius', 'es': 'Apartamentos con vista al valle en Monteverde | Finca Aquarius', 'fr': 'Appartements avec vue sur la vallée à Monteverde | Finca Aquarius'},
 'kitchen': {'en': 'Farm-to-table breakfast & dinner in Monteverde | Finca Aquarius', 'nl': 'Ontbijt en diner van eigen land in Monteverde | Finca Aquarius', 'de': 'Frühstück & Abendessen vom Hof in Monteverde | Finca Aquarius', 'es': 'Desayuno y cena de la finca en Monteverde | Finca Aquarius', 'fr': 'Petit-déjeuner et dîner de la ferme à Monteverde | Finca Aquarius'},
 'activities': {'en': 'Things to do in San Luis, Monteverde | Finca Aquarius', 'nl': 'Activiteiten in San Luis, Monteverde | Finca Aquarius', 'de': 'Aktivitäten in San Luis, Monteverde | Finca Aquarius', 'es': 'Qué hacer en San Luis, Monteverde | Finca Aquarius', 'fr': 'Que faire à San Luis, Monteverde | Finca Aquarius'},
 'camping': {'en': 'Camping near Monteverde, ₡ 7.500 per person | Finca Aquarius', 'nl': 'Kamperen bij Monteverde, ₡ 7.500 per persoon | Finca Aquarius', 'de': 'Camping bei Monteverde, ₡ 7.500 pro Person | Finca Aquarius', 'es': 'Camping cerca de Monteverde, ₡ 7.500 por persona | Finca Aquarius', 'fr': 'Camping près de Monteverde, ₡ 7.500 par personne | Finca Aquarius'},
 'culture': {'en': 'Our story: a self-sufficient eco finca in Monteverde | Finca Aquarius', 'nl': 'Ons verhaal: een zelfvoorzienende eco-finca in Monteverde | Finca Aquarius', 'de': 'Unsere Geschichte: eine selbstversorgende Öko-Finca in Monteverde | Finca Aquarius', 'es': 'Nuestra historia: una eco-finca autosuficiente en Monteverde | Finca Aquarius', 'fr': 'Notre histoire : une éco-finca autosuffisante à Monteverde | Finca Aquarius'},
 'book': {'en': 'Book direct: apartments near Monteverde | Finca Aquarius', 'nl': 'Direct boeken: appartementen bij Monteverde | Finca Aquarius', 'de': 'Direkt buchen: Apartments bei Monteverde | Finca Aquarius', 'es': 'Reserve directo: apartamentos cerca de Monteverde | Finca Aquarius', 'fr': 'Réservez en direct : appartements près de Monteverde | Finca Aquarius'},
}

SAME_AS = [
  'https://www.instagram.com/fincaaquariuscostarica/',
  'https://www.airbnb.com/rooms/1127789171630875669',
  'https://www.expedia.com/Monteverde-Hotels-Finca-Aquarius.h111962829.Hotel-Information',
]
AMENITIES = {
 'en': ['King-size bed', 'Private terrace with hammock', 'Kitchenette', 'Fast wifi', 'Desk for remote work', 'Rain shower', 'Free parking', 'Massage', 'Campsite'],
 'nl': ['Kingsize bed', 'Eigen terras met hangmat', 'Kitchenette', 'Snelle wifi', 'Bureau om op afstand te werken', 'Regendouche', 'Gratis parkeren', 'Massage', 'Camping'],
 'de': ['Kingsize-Bett', 'Eigene Terrasse mit Hängematte', 'Kochnische', 'Schnelles WLAN', 'Schreibtisch zum Remote-Arbeiten', 'Regendusche', 'Kostenloses Parken', 'Massage', 'Campingplatz'],
 'es': ['Cama king', 'Terraza privada con hamaca', 'Cocineta', 'Wifi rápido', 'Escritorio para trabajo remoto', 'Ducha de lluvia', 'Parqueo gratuito', 'Masaje', 'Camping'],
 'fr': ['Lit king-size', 'Terrasse privée avec hamac', 'Kitchenette', 'Wifi rapide', 'Bureau pour le télétravail', 'Douche à effet pluie', 'Parking gratuit', 'Massage', 'Camping'],
}

def url(page, lang):
    p = '' if page == 'index' else page
    return SITE + '/' + ('' if lang == 'en' else lang + '/') + p

def text(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', s)).split())

def faq(h):
    items = []
    for q, a in re.findall(r'<details><summary>(.*?)</summary><div class="body">(.*?)</div></details>', h, re.S):
        items.append({'@type': 'Question', 'name': text(q), 'acceptedAnswer': {'@type': 'Answer', 'text': text(a)}})
    return items

def og_image(h):
    m = re.search(r'<img [^>]*(?:fetchpriority="high"|class="bg")[^>]*>', h) or re.search(r'<img [^>]*src="[^"]*assets/img/[^"]+"[^>]*>', h)
    if not m: return None
    s = re.search(r'src="(?:\.\./)?(assets/img/[^"]+)"', m.group(0))
    return SITE + '/' + re.sub(r'\.webp$', '.jpg', s.group(1)) if s else None

def head(h, page, lang):
    """Rewrites the title and the generated SEO block in <head> (safe to run again)."""
    h = re.sub(r'<title>.*?</title>', '<title>' + html.escape(TITLES[page][lang], quote=False) + '</title>', h, count=1, flags=re.S)
    h = re.sub(r'\n?<!--seo-->.*?<!--/seo-->', '', h, flags=re.S)
    h = re.sub(r'<link rel="alternate" hreflang[^>]*>\n?', '', h)
    desc = re.search(r'<meta name="description" content="([^"]*)"', h)
    desc = html.unescape(desc.group(1)) if desc else ''
    title = TITLES[page][lang]
    img = og_image(h)
    tags = [f'<link rel="canonical" href="{url(page, lang)}">']
    tags += [f'<link rel="alternate" hreflang="{l}" href="{url(page, l)}">' for l in LANGS_ALL]
    tags.append(f'<link rel="alternate" hreflang="x-default" href="{url(page, "en")}">')
    tags += [
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="Finca Aquarius">',
      f'<meta property="og:title" content="{html.escape(title)}">',
      f'<meta property="og:description" content="{html.escape(desc)}">',
      f'<meta property="og:url" content="{url(page, lang)}">',
      f'<meta property="og:locale" content="{LOCALE[lang]}">',
      '<meta name="twitter:card" content="summary_large_image">',
    ]
    if img: tags.append(f'<meta property="og:image" content="{img}">')
    graph = []
    if page == 'index':
        graph.append({
          '@type': ['LodgingBusiness', 'BedAndBreakfast'], '@id': SITE + '/#finca',
          'name': 'Finca Aquarius', 'url': url('index', lang), 'description': desc,
          'image': [img] if img else [], 'telephone': '+506 8583 3526',
          'address': {'@type': 'PostalAddress', 'streetAddress': '2 km al oeste de Campo de futbol de San Luis de Monteverde', 'addressLocality': 'Monteverde', 'addressRegion': 'Puntarenas', 'postalCode': '60901', 'addressCountry': 'CR'},
          'geo': {'@type': 'GeoCoordinates', 'latitude': 10.2867339, 'longitude': -84.8231493},
          'hasMap': 'https://www.google.com/maps/search/?api=1&query=Finca+Aquarius&query_place_id=ChIJTRSvnp4ZoI8ReFKds6hHpLs',
          'priceRange': '₡ 40.000 – ₡ 90.000', 'currenciesAccepted': 'CRC, USD', 'numberOfRooms': 3,
          'petsAllowed': True,
          'amenityFeature': [{'@type': 'LocationFeatureSpecification', 'name': a, 'value': True} for a in AMENITIES[lang]],
          'availableLanguage': ['English', 'Spanish', 'Dutch'],
          'sameAs': SAME_AS,
        })
    else:
        graph.append({'@type': 'WebPage', 'name': title, 'url': url(page, lang), 'description': desc, 'inLanguage': lang, 'about': {'@id': SITE + '/#finca'}})
    if page == 'camping':
        graph.append({'@type': 'Campground', 'name': 'Finca Aquarius camping', 'url': url(page, lang), 'description': desc, 'containedInPlace': {'@id': SITE + '/#finca'}, 'priceRange': '₡ 7.500'})
    qa = faq(h)
    if qa: graph.append({'@type': 'FAQPage', 'mainEntity': qa})
    ld = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False)
    tags.append('<script type="application/ld+json">' + ld.replace('</', '<\\/') + '</script>')
    return h.replace('</head>', '<!--seo-->\n' + '\n'.join(tags) + '\n<!--/seo-->\n</head>', 1)

def static_cards(h, finca, tr):
    """Fills the apartment card list with plain HTML, so crawlers without JavaScript see the apartments."""
    m = re.search(r'(<div class="cards[^"]*" id="cards"[^>]*>)(.*?</div><!--/cards-->)', h, re.S) or re.search(r'(<div class="cards[^"]*" id="cards"[^>]*>)(</div>)', h)
    if not m or not finca: return h
    cards = []
    for r in finca['rooms']:
        cards.append('<article class="card static-card"><div class="body">'
                     f'<h3>{html.escape(r["name"])}</h3><p class="sub">{html.escape(r["view"])}</p>'
                     f'<p class="sub room-text">{html.escape(r["text"])}</p><ul class="mini">'
                     + ''.join(f'<li>{html.escape(tr(x))}</li>' for x in ['King-size bed', '2 + 1 guests', 'Fast wifi']) + '<li>54 m&sup2;</li></ul></div></article>')
    return h[:m.start()] + m.group(1) + ''.join(cards) + '</div><!--/cards-->' + h[m.end():]

def sitemap(pages):
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p in pages:
        for l in LANGS_ALL:
            out.append('  <url><loc>%s</loc>%s</url>' % (url(p, l), ''.join(f'<xhtml:link rel="alternate" hreflang="{x}" href="{url(p, x)}"/>' for x in LANGS_ALL) + f'<xhtml:link rel="alternate" hreflang="x-default" href="{url(p, "en")}"/>'))
    out.append('</urlset>')
    return '\n'.join(out) + '\n'

ROBOTS = f"""User-agent: *
Allow: /
Disallow: /.netlify/

Sitemap: {SITE}/sitemap.xml
"""

LLMS = f"""# Finca Aquarius

> Modern, self-sufficient eco-retreat and B&B with three apartments and a campsite in San Luis de Monteverde, Puntarenas, Costa Rica. Run by host Jan together with Connie. Website in English, Dutch, German, Spanish and French.

## Key facts
- Location: San Luis de Monteverde, 10 minutes south of Monteverde centre. The last stretch is an unpaved mountain road; a 4x4 is needed. Jan can arrange a transfer to Monteverde centre.
- Apartments: 3 apartments (Apartment 1 valley view, Apartment 2 middle view, Apartment 3 side mountain view), about 54 m² each, king-size bed, extra bed for a 3rd guest, kitchenette with coffee and tea, desk, fast wifi, rain shower, private terrace with hammock, own entrance.
- Prices for 2 guests: from about ₡ 40.000 to ₡ 90.000 a night depending on season (exact price on the booking form). Extra bed ₡ 10.000 a night. Children under 3 stay free. Discount from 7 nights.
- Minimum stay: 2 nights. Booking direct includes one free breakfast for one guest.
- Food: breakfast ₡ 8.000 per person (daily 7 to 8:30 AM); dinner ₡ 12.000 per person around 6 PM, drinks and dessert not included. Vegan and gluten free possible. Cooking with Jan is free.
- Camping: ₡ 7.500 per person per night, no booking needed, tents, caravans and rooftop tents, shared kitchen, hot showers, laundry, wifi. 7 hectares.
- Activities: massage by Connie (certified therapist), horseback riding, private hikes, bird watching, cow milking, sugarcane juice, natural cosmetics workshop; zip-lining and cloud forest reserves nearby in Monteverde.
- The finca makes its own electricity (water turbine and sun), filters its own water and grows much of its own food.
- Contact: WhatsApp +506 8583 3526.

## Pages
- [Home]({url('index', 'en')})
- [Apartments]({url('apartments', 'en')})
- [Book direct, live availability]({url('book', 'en')})
- [Kitchen: breakfast and dinner]({url('kitchen', 'en')})
- [Activities]({url('activities', 'en')})
- [Camping]({url('camping', 'en')})
- [Our story]({url('culture', 'en')})
- Other languages: {SITE}/nl/, {SITE}/de/, {SITE}/es/, {SITE}/fr/
"""
