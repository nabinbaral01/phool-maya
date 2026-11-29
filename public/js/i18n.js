/**
 * Storefront language: Danish for visitors whose browser prefers Danish,
 * English for everyone else. A choice made in the header is remembered.
 *
 * English text is the key. `t()` returns the Danish version when one exists
 * and falls back to the English text otherwise, so a string that has not been
 * translated (or a product name typed in the admin panel) still reads fine.
 */

const LANG_KEY = 'mf_lang';
export const LANGS = { en: 'English', da: 'Dansk' };

function detect() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && LANGS[saved]) return saved;
  } catch { /* storage blocked: fall through to the browser's preference */ }
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  return prefs.some((l) => /^da\b/i.test(l)) ? 'da' : 'en';
}

export let lang = detect();
/** Locale for numbers and dates; undefined lets English visitors keep their own format. */
export const locale = () => (lang === 'da' ? 'da-DK' : undefined);

export function setLang(next) {
  if (!LANGS[next]) return;
  lang = next;
  try { localStorage.setItem(LANG_KEY, next); } catch { /* not remembered, still applied */ }
  document.documentElement.lang = next;
}
document.documentElement.lang = lang;

/* ------------------------------------------------------------------ */
/* Danish                                                              */
/* ------------------------------------------------------------------ */

const DA = {
  // Header, footer, basket
  'Home': 'Forside',
  'Shop': 'Butik',
  'DIY Kits': 'DIY-sæt',
  'Track Order': 'Følg ordre',
  'Contact': 'Kontakt',
  'Currency': 'Valuta',
  'Language': 'Sprog',
  'Menu': 'Menu',
  'Open basket': 'Åbn kurv',
  'Close basket': 'Luk kurv',
  'Basket': 'Kurv',
  'All Bouquets': 'Alle buketter',
  'New Arrivals': 'Nyheder',
  'Home Decor': 'Boligindretning',
  'Support': 'Hjælp',
  'Contact Us': 'Kontakt os',
  'FAQ': 'Spørgsmål og svar',
  'Shop Admin': 'Butiksadmin',
  'Get in touch': 'Kontakt',
  'Secure card payments by Stripe': 'Sikker kortbetaling via Stripe',
  'Your basket': 'Din kurv',
  '© {year} {shop}. All bouquets handmade to order.': '© {year} {shop}. Alle buketter er håndlavet efter bestilling.',
  'Prices in {code} are estimates. You will be charged {amount}.':
    'Priser i {code} er vejledende. Du bliver opkrævet {amount}.',
  'Added "{name}" to your basket': '"{name}" er lagt i kurven',
  'Your basket is empty.': 'Din kurv er tom.',
  'Browse bouquets': 'Se buketter',
  '{price} each': '{price} pr. stk.',
  'Decrease': 'Færre',
  'Increase': 'Flere',
  'Remove': 'Fjern',
  'Discount code': 'Rabatkode',
  'Apply': 'Anvend',
  'Subtotal': 'Subtotal',
  'Discount': 'Rabat',
  'Discount {code}': 'Rabat {code}',
  'Shipping': 'Fragt',
  'Free': 'Gratis',
  'Total': 'I alt',
  'Spend {amount} more for free shipping': 'Køb for {amount} mere, og få gratis fragt',
  'Go to checkout': 'Gå til kassen',
  'Request failed ({status})': 'Forespørgslen mislykkedes ({status})',

  // Home
  'Handmade · Never wilts': 'Håndlavet · Visner aldrig',
  'Shop bouquets': 'Se buketter',
  'Try a DIY kit': 'Prøv et DIY-sæt',
  'Bouquet photos': 'Buketbilleder',
  'Choose a photo': 'Vælg et billede',
  'Photo {n}': 'Billede {n}',
  'Handmade bouquet': 'Håndlavet buket',
  'Straight from the worktable': 'Direkte fra arbejdsbordet',
  'Every bouquet we have made lately. Tap one to buy it.':
    'Alle de buketter, vi har lavet for nylig. Tryk på en for at købe den.',
  'Scroll left': 'Rul til venstre',
  'Scroll right': 'Rul til højre',
  'Bouquet photos. Scroll or drag to browse.': 'Buketbilleder. Rul eller træk for at se flere.',
  'Best-loved bouquets': 'Mest elskede buketter',
  'Shop all bouquets →': 'Se alle buketter →',
  'Twisted with care': 'Snoet med omhu',
  'No factories, no moulds. Every petal is looped by hand by our small team, so no two bouquets are ever quite the same.':
    'Ingen fabrikker, ingen forme. Hvert kronblad bindes i hånden af vores lille team, så ingen to buketter er helt ens.',
  'Allergy-free & pet-safe': 'Allergivenlig og sikker for kæledyr',
  "No pollen, no water, no wilting leaves on the floor. Just soft, fuzzy colour that's safe around kids and curious pets.":
    'Ingen pollen, intet vand og ingen visne blade på gulvet. Bare bløde, lodne farver, der er sikre omkring børn og nysgerrige kæledyr.',
  'Built to outlast the moment': 'Lavet til at holde',
  'A real bouquet fades in a week. Yours will still be on the shelf next year, and the year after that.':
    'En rigtig buket visner på en uge. Din står stadig på hylden næste år og året efter.',
  'Prefer to twist your own?': 'Vil du hellere sno din egen?',
  'Our DIY kits come with pre-cut pipe cleaners, a printed pattern card, and everything you need to shape your first bouquet in an evening. No experience needed.':
    'Vores DIY-sæt indeholder tilskårne piberensere, et trykt mønsterkort og alt, hvad du skal bruge for at forme din første buket på en aften. Ingen erfaring nødvendig.',
  'Shop DIY kits': 'Se DIY-sæt',
  'What our flower-people say': 'Det siger vores kunder',
  'Real words from real inboxes.': 'Ægte ord fra ægte indbakker.',
  'No reviews yet. Yours could be the first.': 'Ingen anmeldelser endnu. Din kan blive den første.',
  'Questions, answered': 'Spørgsmål og svar',
  "Can't find what you need? {link} and we'll reply within a day.":
    'Kan du ikke finde det, du leder efter? {link}, så svarer vi inden for et døgn.',
  'Message us': 'Skriv til os',
  'Get first look at new blooms': 'Se nye blomster først',
  'Occasional emails about new colours, restocks, and gift-day reminders. No spam, ever.':
    'Lejlighedsvise mails om nye farver, varer på lager igen og påmindelser om mærkedage. Aldrig spam.',
  'Email address': 'E-mailadresse',
  'you@example.com': 'dig@eksempel.dk',
  'Subscribe': 'Tilmeld',
  'No bouquets yet. Add your first one in the admin panel.':
    'Ingen buketter endnu. Tilføj din første i adminpanelet.',

  // Product cards, quick view, product page
  'Sold out': 'Udsolgt',
  'Loading…': 'Indlæser…',
  'Close': 'Luk',
  '{n} sold': '{n} solgt',
  '{n} in stock': '{n} på lager',
  'Out of stock': 'Ikke på lager',
  'Decrease quantity': 'Reducer antal',
  'Increase quantity': 'Øg antal',
  'Add to basket': 'Læg i kurv',
  '+ Add to basket': '+ Læg i kurv',
  'Buy now': 'Køb nu',
  'See full details →': 'Se alle detaljer →',
  'only {n} left': 'kun {n} tilbage',
  'Every bouquet': 'Alle buketter',
  'Hand-twisted, made to order, and shipped in protective boxes.':
    'Snoet i hånden, lavet efter bestilling og sendt i beskyttende æsker.',
  'All': 'Alle',
  'Search bouquets…': 'Søg i buketter…',
  'Most popular': 'Mest populære',
  'Newest first': 'Nyeste først',
  'Price: low to high': 'Pris: lav til høj',
  'Price: high to low': 'Pris: høj til lav',
  'Name A–Z': 'Navn A–Å',
  '{n} bouquet': '{n} buket',
  '{n} bouquets': '{n} buketter',
  'Nothing matches that yet.': 'Intet matcher din søgning endnu.',
  'Clear filters': 'Ryd filtre',
  'Free shipping': 'Gratis fragt',
  'Free shipping over {amount}': 'Gratis fragt over {amount}',
  'Carefully packed': 'Omhyggeligt pakket',
  'Show photo {i} of {n}': 'Vis billede {i} af {n}',
  'Save {amount}': 'Spar {amount}',
  'Reviews': 'Anmeldelser',
  '{n} verified review.': '{n} bekræftet anmeldelse.',
  '{n} verified reviews.': '{n} bekræftede anmeldelser.',
  'No reviews yet. Be the first to write one.': 'Ingen anmeldelser endnu. Skriv den første.',
  'Write a review': 'Skriv en anmeldelse',
  'Your name': 'Dit navn',
  'Where from': 'Hvor er du fra?',
  'Rating': 'Bedømmelse',
  'Loved it': 'Elskede den',
  'Really good': 'Rigtig god',
  'Fine': 'Fin',
  'Not for me': 'Ikke noget for mig',
  'Disappointed': 'Skuffet',
  'Email (kept private)': 'E-mail (vises ikke)',
  'Your review': 'Din anmeldelse',
  'Submit review': 'Send anmeldelse',
  'You might also like': 'Du vil måske også kunne lide',

  // Checkout
  'Card payment': 'Kortbetaling',
  'Pay securely by card through Stripe': 'Betal sikkert med kort via Stripe',
  'Cash on delivery': 'Betaling ved levering',
  'Pay the courier when your bouquet arrives': 'Betal budet, når buketten ankommer',
  'Bank transfer': 'Bankoverførsel',
  'We email you the account details right away': 'Vi sender dig kontooplysningerne med det samme',
  'Card on delivery': 'Kort ved levering',
  'Card machine brought to your door': 'Vi tager en kortterminal med til døren',
  'Your order': 'Din ordre',
  'What you ordered': 'Det har du bestilt',
  'Checkout': 'Kassen',
  'We hand-make every order, so expect 2–4 days before it ships.':
    'Vi laver hver ordre i hånden, så regn med 2–4 dage, før den bliver sendt.',
  'Delivery details': 'Leveringsoplysninger',
  'Full name *': 'Fulde navn *',
  'Email *': 'E-mail *',
  'Email': 'E-mail',
  'Phone': 'Telefon',
  'City': 'By',
  'Street address': 'Adresse',
  'Postcode': 'Postnummer',
  'Country': 'Land',
  'Street address *': 'Adresse *',
  'Postcode *': 'Postnummer *',
  'City *': 'By *',
  'Denmark': 'Danmark',
  'A Danish postcode has 4 digits.': 'Et dansk postnummer har 4 cifre.',
  'We deliver within Denmark only': 'Vi leverer kun i Danmark',
  'Buying from another country? Message us and we will arrange delivery with you.':
    'Køber du fra et andet land? Skriv til os, så aftaler vi levering med dig.',
  'Message us on WhatsApp': 'Skriv til os på WhatsApp',
  'Please enter your street address.': 'Indtast din adresse.',
  'Please enter a Danish postcode (4 digits).': 'Indtast et dansk postnummer (4 cifre).',
  'Please enter your city.': 'Indtast din by.',
  'Gift note or delivery instructions': 'Gavehilsen eller leveringsinstruktioner',
  'Anything we should know?': 'Er der noget, vi skal vide?',
  'How would you like to pay?': 'Hvordan vil du betale?',
  'Card payments are being set up. Checkout opens very soon.':
    'Kortbetaling er ved at blive sat op. Kassen åbner meget snart.',
  'Continue to payment': 'Fortsæt til betaling',
  'Place order': 'Afgiv ordre',
  'No card details are stored on this site.': 'Ingen kortoplysninger gemmes på denne side.',
  'Placing your order…': 'Afgiver din ordre…',
  'Opening secure payment…': 'Åbner sikker betaling…',
  'Payment cancelled. Your basket is still here.': 'Betalingen blev annulleret. Din kurv er her stadig.',
  'Confirming your payment…': 'Bekræfter din betaling…',
  "We're still waiting for the payment": 'Vi venter stadig på betalingen',
  'If your card was charged, your order {no} is safe. It will update in a minute. You can check it any time on the Track Order page.':
    'Hvis dit kort er blevet trukket, er din ordre {no} i sikkerhed. Den opdateres om et øjeblik. Du kan altid tjekke den på siden Følg ordre.',
  'Track order': 'Følg ordre',
  'Thank you! Your bouquet is on its way': 'Tak! Din buket er på vej',
  "We've sent a confirmation to {email}. Keep this number safe:":
    'Vi har sendt en bekræftelse til {email}. Gem dette nummer:',
  'your email': 'din e-mail',
  'Total {amount}': 'I alt {amount}',
  'What happens next': 'Hvad sker der nu?',
  'Order received': 'Ordre modtaget',
  "We've got it. Nothing for you to do.": 'Vi har modtaget den. Du skal ikke gøre mere.',
  'Hand-twisted': 'Snoet i hånden',
  'Your bouquet is made to order, usually in 2–4 days.': 'Din buket laves efter bestilling, normalt på 2–4 dage.',
  'On its way': 'På vej',
  "You'll get a note the moment it ships.": 'Du får besked, så snart den bliver sendt.',
  'Track this order': 'Følg denne ordre',
  'Keep shopping': 'Shop videre',

  // Track order
  'Where is my bouquet?': 'Hvor er min buket?',
  'Enter the order number from your confirmation, plus the email you used.':
    'Indtast ordrenummeret fra din bekræftelse og den e-mail, du brugte.',
  'Order number': 'Ordrenummer',
  'Find my order': 'Find min ordre',
  'Placed {date}': 'Bestilt {date}',
  'Get in touch if this looks wrong.': 'Kontakt os, hvis det ser forkert ud.',
  'Not yet': 'Endnu ikke',
  'Payment: {method}': 'Betaling: {method}',
  'Shipping to': 'Leveres til',
  'pending': 'afventer',
  'confirmed': 'bekræftet',
  'packing': 'pakkes',
  'shipped': 'afsendt',
  'delivered': 'leveret',
  'cancelled': 'annulleret',
  'refunded': 'refunderet',
  'paid': 'betalt',
  'unpaid': 'ikke betalt',

  // Contact and errors
  'Say hello': 'Sig hej',
  'Custom colours, bulk orders, or a question about an order? We read everything.':
    'Særlige farver, større ordrer eller et spørgsmål om en ordre? Vi læser alt.',
  'Your name *': 'Dit navn *',
  'Subject': 'Emne',
  'Message *': 'Besked *',
  'Send message': 'Send besked',
  'Other ways': 'Andre måder',
  'We answer messages within one working day. For order questions, include your order number so we can look it up straight away.':
    'Vi besvarer beskeder inden for én hverdag. Har du spørgsmål til en ordre, så skriv ordrenummeret, så vi kan finde den med det samme.',
  "We couldn't find that page": 'Vi kunne ikke finde siden',
  'Back to the shop': 'Tilbage til butikken',
  'Something went wrong': 'Noget gik galt',
  'Try again': 'Prøv igen',
  'The shop is offline': 'Butikken er offline',

  // Messages from the server
  'One item is no longer available and was removed.': 'En vare er ikke længere tilgængelig og er fjernet.',
  'Product not found': 'Produktet blev ikke fundet',
  'Please enter your name.': 'Indtast dit navn.',
  'Please enter a valid email address.': 'Indtast en gyldig e-mailadresse.',
  'Card payments are not available yet. Please try again soon.':
    'Kortbetaling er ikke tilgængelig endnu. Prøv igen snart.',
  'We could not start the card payment. Please try again.': 'Vi kunne ikke starte kortbetalingen. Prøv igen.',
  'Missing payment details.': 'Betalingsoplysningerne mangler.',
  'Card payments are not available.': 'Kortbetaling er ikke tilgængelig.',
  'We could not find that payment.': 'Vi kunne ikke finde betalingen.',
  'That payment is for a different order.': 'Betalingen hører til en anden ordre.',
  'Order not found.': 'Ordren blev ikke fundet.',
  'Enter both your order number and email.': 'Indtast både dit ordrenummer og din e-mail.',
  'No order matches that number and email.': 'Ingen ordre passer til det nummer og den e-mail.',
  'Please add your name and a few words.': 'Skriv dit navn og et par ord.',
  'Unknown product.': 'Ukendt produkt.',
  'Thank you! Your review will appear once we have read it.': 'Tak! Din anmeldelse vises, når vi har læst den.',
  'That email does not look right.': 'Den e-mail ser ikke rigtig ud.',
  "You're on the list! Watch your inbox for new blooms.": 'Du er tilmeldt! Hold øje med din indbakke for nye blomster.',
  'Please fill in your name, a valid email, and a message.': 'Udfyld dit navn, en gyldig e-mail og en besked.',
  'Message sent. We reply within one working day.': 'Beskeden er sendt. Vi svarer inden for én hverdag.',
  'That code does not exist.': 'Den kode findes ikke.',
  'That code is no longer active.': 'Den kode er ikke længere aktiv.',
  'That code has expired.': 'Den kode er udløbet.',
  'That code has been fully redeemed.': 'Den kode er brugt op.',

  // Shop content typed in the admin panel (used when it still matches)
  'Handmade Pipe Cleaner Flowers That Never Fade': 'Håndlavede piberenserblomster, der aldrig falmer',
  'Flowers that stay as long as the feeling does.': 'Blomster, der holder lige så længe som følelsen.',
  'Every bouquet is handmade with love, which means no two are exactly alike! 💐':
    'Hver buket er håndlavet med kærlighed, så ingen to er helt ens! 💐',
  'Handmade pipe cleaner flowers, twisted with patience in small batches. Designed in Denmark, gifted everywhere.':
    'Håndlavede piberenserblomster, snoet med tålmodighed i små portioner. Designet i Danmark, givet som gave overalt.',
  'Birthday': 'Fødselsdag',
  'Anniversary': 'Jubilæum',
  'Get Well': 'God bedring',
  'Congrats': 'Tillykke',
  'Thank You': 'Tak',
  'Single Flower as Token of Love': 'Enkelt blomst som kærlighedstegn',
  'No water needed': 'Kræver intet vand',
  'Pet safe': 'Sikker for kæledyr',
  'Ships in 2–4 days': 'Sendes inden for 2–4 dage',
  'Hand-twisted in small batches': 'Snoet i hånden i små portioner',
  'Hand-twisted in small batches.': 'Snoet i hånden i små portioner.',
  'Wrapping paper may differ from the picture.': 'Indpakningspapiret kan afvige fra billedet.',
  'Once purchased, can’t be returned.': 'Kan ikke returneres efter køb.',
  '14-day returns': '14 dages returret',
  'On Sale': 'Tilbud',
  'Bestseller': 'Bestseller',
  'Premium': 'Premium',
  'What are your bouquets made from?': 'Hvad er jeres buketter lavet af?',
  'Every flower starts as a bundle of fuzzy craft pipe cleaners, hand-twisted into petals, leaves, and stems. No plastic moulds, no wire mesh, just colour and patience.':
    'Hver blomst starter som et bundt bløde piberensere, der snos i hånden til kronblade, blade og stilke. Ingen plastikforme, intet trådnet, kun farver og tålmodighed.',
  'Do you ship internationally?': 'Sender I til udlandet?',
  'Yes, we ship across the EU. If you want to order from outside Denmark, message us on WhatsApp (+45 31878442).':
    'Ja, vi sender til hele EU. Vil du bestille uden for Danmark, så skriv til os på WhatsApp (+45 31878442).',
  'Yes, we ship across the EU, UK, and North America. Delivery is 3–7 business days within Europe and 6–12 business days internationally.':
    'Ja, vi sender til hele EU, Storbritannien og Nordamerika. Levering tager 3–7 hverdage i Europa og 6–12 hverdage til resten af verden.',
  'Will my bouquet really last forever?': 'Holder min buket virkelig for evigt?',
  'With no water and no sunlight sensitivity, most bouquets stay vivid for years. We recommend keeping them out of water and direct sun to preserve colour longest.':
    'Uden vand og uden følsomhed over for sollys holder de fleste buketter farverne i årevis. Hold dem væk fra vand og direkte sol, så farverne holder længst.',
  'With no water and no sunlight sensitivity, most bouquets stay vivid for years. We recommend keeping them out of direct sun to preserve colour longest.':
    'Uden vand og uden følsomhed over for sollys holder de fleste buketter farverne i årevis. Hold dem væk fra direkte sol, så farverne holder længst.',
  'Can I customise the colours?': 'Kan jeg selv vælge farverne?',
  'Absolutely. Choose a palette on any bouquet page, and for larger custom orders message us directly with your colours or occasion.':
    'Ja, selvfølgelig. Vælg en farvepalet på en buketside. Til større specialbestillinger kan du skrive direkte til os med dine farver eller anledningen.',
  'What comes in a DIY kit?': 'Hvad følger med i et DIY-sæt?',
  'Pre-cut pipe cleaners in your chosen palette, a printed step-by-step pattern card, floral tape, and a wrap sheet: everything except scissors.':
    'Tilskårne piberensere i din valgte farvepalet, et trykt mønsterkort med trin-for-trin-vejledning, blomstertape og indpakningspapir. Alt undtagen en saks.',
  'How do I track my order?': 'Hvordan følger jeg min ordre?',
  'Every order gets a number like FB-10021. Enter it with your email on the Track Order page and you will see exactly where it is.':
    'Hver ordre får et nummer som FB-10021. Indtast det sammen med din e-mail på siden Følg ordre, så kan du se præcis, hvor den er.'
};

/** Server messages that carry a name or number, matched by shape. */
const DA_PATTERNS = [
  [/^(.+) just sold out\.$/, '$1 er lige blevet udsolgt.'],
  [/^Only (\d+) left of (.+)\.$/, 'Kun $1 tilbage af $2.'],
  [/^Sorry, (.+) sold out while you were checking out\.$/, 'Beklager, $1 blev udsolgt, mens du var i kassen.'],
  [/^Spend at least (.+) to use this code\.$/, 'Køb for mindst $1 for at bruge denne kode.']
];

/**
 * Translate `text`, then fill `{name}` slots from `vars`. Values are inserted
 * as given, so escape them first when the result goes into HTML.
 */
export function t(text, vars) {
  let out = String(text ?? '');
  if (lang === 'da') {
    if (Object.hasOwn(DA, out)) out = DA[out];
    else {
      const trimmed = out.trim();
      if (Object.hasOwn(DA, trimmed)) out = DA[trimmed];
      else for (const [re, rep] of DA_PATTERNS) if (re.test(out)) { out = out.replace(re, rep); break; }
    }
  }
  return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : out;
}
