import type { Catalog, FlatCategory } from './categories';

/**
 * Rule-based vendor suggestions, no LLM. Each rule tests the vendor's merchantKey (lowercase)
 * and names a category by its slug (see api/src/data/categories.ts). The first rule whose
 * category is available wins, so keep specific rules above general ones.
 * Suggestions are shown as a chip and never applied on their own.
 */
interface Rule {
  match: RegExp;
  slug: string;
}

const RULES: Rule[] = [
  // food
  { match: /swiggy|zomato|eatsure|box8|faasos/, slug: 'food-drinks/delivery' },
  {
    match: /starbucks|chaayos|chai|tea|coffee|cafe|brew|tokai|barista|ccd|tapri/,
    slug: 'food-drinks/tea-coffee',
  },
  { match: /juice|shake|smoothie|lassi/, slug: 'food-drinks/juice-shakes' },
  {
    match: /sweet|mithai|halwai|ice ?cream|kulfi|baskin|naturals|dessert/,
    slug: 'food-drinks/sweets-desserts',
  },
  { match: /bakery|bake|cake|bread/, slug: 'food-drinks/bakery' },
  {
    match: /mcdonald|kfc|burger|domino|pizza|subway|wow momo|taco|popeyes/,
    slug: 'food-drinks/fast-food',
  },
  { match: /canteen|mess|tiffin|dabba/, slug: 'food-drinks/mess-canteen' },
  { match: /chaat|momo|vada|pani ?puri|thela|dosa/, slug: 'food-drinks/street-food' },
  {
    match: /restaurant|kitchen|dhaba|biryani|hotel|bistro|eatery|diner/,
    slug: 'food-drinks/eating-out',
  },
  // groceries
  { match: /blinkit|zepto|instamart|bbnow|dunzo/, slug: 'groceries/quick-commerce' },
  {
    match: /bigbasket|dmart|reliance fresh|more retail|nature'?s basket|kirana|supermarket|grocer/,
    slug: 'groceries',
  },
  { match: /milk|dairy|amul|mother dairy|nandini/, slug: 'groceries/dairy' },
  { match: /sabzi|vegetable|mandi/, slug: 'groceries/vegetables' },
  { match: /fruit|phal/, slug: 'groceries/fruits' },
  { match: /chicken|mutton|meat|fish|licious|freshtohome/, slug: 'groceries/meat' },
  // transport
  { match: /uber/, slug: 'transport/uber' },
  { match: /rapido/, slug: 'transport/rapido' },
  { match: /\bola\b|olacabs/, slug: 'transport/ola' },
  { match: /irctc|railway|indian rail/, slug: 'travel/intercity-travel' },
  { match: /redbus|abhibus|ksrtc|msrtc|tsrtc/, slug: 'travel/intercity-travel' },
  { match: /metro|dmrc|bmrcl|nmrc/, slug: 'transport/metro' },
  { match: /fastag|toll|nhai|paytm fastag/, slug: 'transport/toll-fastag' },
  {
    match: /petrol|fuel|hpcl|bpcl|iocl|indian oil|shell|reliance bp|nayara/,
    slug: 'transport/fuel',
  },
  { match: /parking/, slug: 'transport/parking' },
  { match: /auto|rickshaw/, slug: 'transport/auto' },
  // travel
  {
    match:
      /makemytrip|goibibo|cleartrip|ixigo|easemytrip|indigo|air india|vistara|akasa|spicejet|airport/,
    slug: 'travel/flights',
  },
  { match: /oyo|airbnb|treebo|fabhotels|resort|stay|zostel|hostel world/, slug: 'travel/hotel' },
  // shopping
  {
    match:
      /myntra|ajio|zara|h&m|hm |uniqlo|lifestyle|westside|pantaloons|max fashion|fabindia|trends/,
    slug: 'shopping/clothes',
  },
  { match: /nike|adidas|puma|bata|woodland|skechers|footwear|shoe/, slug: 'shopping/footwear' },
  {
    match: /croma|reliance digital|apple|samsung|oneplus|vijay sales|electronics/,
    slug: 'shopping/electronics',
  },
  { match: /amazon|flipkart|meesho|nykaa fashion/, slug: 'shopping' },
  { match: /crossword|bookstore|stationery|sapna book|kitab/, slug: 'shopping/books-stationery' },
  { match: /ikea|pepperfry|urban ladder|furniture|wakefit|sleepwell/, slug: 'shopping/furniture' },
  { match: /steam|playstation|xbox|epic games|nintendo/, slug: 'shopping/video-games' },
  // medical, personal, fitness
  {
    match: /pharmacy|pharma|medic|apollo|medplus|netmeds|pharmeasy|1mg|chemist|wellness forever/,
    slug: 'medical/medicines',
  },
  { match: /thyrocare|lal path|metropolis|pathology|diagnostic|lab/, slug: 'medical/lab-test' },
  { match: /dental|dentist|smile/, slug: 'medical/dentist' },
  { match: /hospital|clinic|doctor|dr\.? /, slug: 'medical/clinic' },
  { match: /lenskart|titan eye|optical|spectacle/, slug: 'medical/eye-care' },
  { match: /cult|gym|fitness|anytime|gold'?s/, slug: 'fitness/gym' },
  { match: /decathlon|sports|nivia|cosco/, slug: 'fitness/sports-gear' },
  { match: /playo|turf|futsal|badminton|cricket/, slug: 'fitness/turf-booking' },
  { match: /salon|barber|trimmers|looks|green trends|lakme|haircut/, slug: 'personal/grooming' },
  { match: /nykaa|sephora|purplle|mamaearth|minimalist/, slug: 'personal/skincare-beauty' },
  // bills and subscriptions
  { match: /jio|airtel|vodafone|\bvi\b|bsnl|recharge/, slug: 'bill/phone' },
  { match: /act fibernet|hathway|broadband|wifi|wi-fi|excitel/, slug: 'bill/internet-wi-fi' },
  { match: /tata play|dish ?tv|d2h|sun direct/, slug: 'bill/dth-cable' },
  {
    match: /bescom|msedcl|tata power|adani electricity|electricity|bijli|discom|torrent power/,
    slug: 'bill/electricity',
  },
  { match: /indane|bharat gas|hp gas|mahanagar gas|gas/, slug: 'bill/gas' },
  { match: /jal board|water/, slug: 'bill/water' },
  {
    match: /society|apartment|rwa|maintenance|nobroker|nestaway/,
    slug: 'bill/society-maintenance',
  },
  { match: /rent|landlord/, slug: 'bill/rent' },
  { match: /netflix|hotstar|disney|zee5|sonyliv|jiocinema/, slug: 'subscription/netflix' },
  { match: /prime video|amazon prime/, slug: 'subscription/prime' },
  { match: /spotify|gaana|jiosaavn|apple music|youtube music|wynk/, slug: 'subscription/music' },
  { match: /icloud|google one|dropbox|google storage/, slug: 'subscription/cloud-storage' },
  {
    match: /openai|chatgpt|anthropic|claude|midjourney|perplexity|cursor/,
    slug: 'subscription/ai-tools',
  },
  { match: /times of india|hindu|economist|substack|medium|newspaper/, slug: 'subscription/news' },
  // entertainment, events, services
  { match: /bookmyshow|pvr|inox|cinepolis|cinema|movie/, slug: 'entertainment/movies' },
  { match: /bowling|timezone|smaaash/, slug: 'entertainment/bowling' },
  { match: /urban company|urbanclap|housejoy/, slug: 'services' },
  { match: /laundry|dhobi|dry ?clean|ironing/, slug: 'services/laundry' },
  { match: /tailor|darzi/, slug: 'services/tailor' },
  {
    match: /delhivery|dtdc|bluedart|blue dart|ecom express|courier|speedpost/,
    slug: 'services/courier',
  },
  { match: /xerox|print|photocopy/, slug: 'services/printing-xerox' },
  // money, tax, government
  { match: /zerodha|groww|upstox|angel one|kuvera|coin|mutual fund|smallcase/, slug: 'investment' },
  { match: /lic|insurance|policybazaar|acko|digit|star health|hdfc ergo/, slug: 'insurance' },
  { match: /cred|credit card|sbi card|hdfc card|icici card|amex/, slug: 'credit-bill/credit-card' },
  { match: /simpl/, slug: 'credit-bill/simpl' },
  { match: /lazypay/, slug: 'credit-bill/lazypay' },
  { match: /income tax|itr|gst|tds/, slug: 'tax' },
  { match: /passport|visa|vfs/, slug: 'government-fees/passport-visa' },
  { match: /rto|parivahan|challan|traffic police/, slug: 'government-fees/challans-fines' },
  { match: /donat|charity|ngo|temple|mandir|trust|foundation/, slug: 'donation' },
  { match: /atm|cash withdrawal/, slug: 'cash-withdrawal' },
  {
    match: /udemy|coursera|unacademy|byju|vedantu|upgrad|physics ?wallah/,
    slug: 'education/courses-certifications',
  },
  { match: /petco|heads up for tails|supertails|pet|vet\b/, slug: 'pet-care' },
];

/** The category to suggest for a vendor, or null. Only categories in `catalog` qualify. */
export function suggestCategory(merchantKey: string, catalog: Catalog): FlatCategory | null {
  const bySlug = new Map(catalog.flat.map((f) => [f.node.slug, f]));
  for (const rule of RULES) {
    if (!rule.match.test(merchantKey)) continue;
    const hit = bySlug.get(rule.slug);
    if (hit) return hit;
  }
  return null;
}
