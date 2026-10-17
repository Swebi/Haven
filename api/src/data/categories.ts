/**
 * The category taxonomy: the single source of truth for system categories.
 *
 * - Seeded by slug, idempotently, on API boot and by `npm run seed` (`services/seed-categories.ts`).
 * - System categories are never deleted. Remove one from this file and the seed sets `archivedAt`,
 *   so tagged payments and vendor rules never lose their category.
 * - Slugs are stable ids: `food-drinks`, `food-drinks/tea-coffee`. Renaming a name is fine;
 *   changing a slug creates a new category and archives the old one.
 * - `icon` is a key into `client/src/components/icons/iconMap.ts`.
 * - Array order is display order. Groups come first, then standalone categories, then Income.
 *
 * `kind` decides what counts as "spent": only EXPENSE does. See CLAUDE.md.
 */

export type CategoryKind = 'EXPENSE' | 'MOVEMENT' | 'INCOME';
export type CategoryDirection = 'DEBIT' | 'CREDIT' | 'BOTH';

export interface SubSeed {
  name: string;
  icon: string;
  keywords: string[];
}

export interface CategorySeed {
  name: string;
  icon: string;
  description: string;
  kind: CategoryKind;
  directions: CategoryDirection;
  keywords: string[];
  subs: SubSeed[];
}

export interface FlatCategorySeed {
  slug: string;
  parentSlug: string | null;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  kind: CategoryKind;
  directions: CategoryDirection;
  sortOrder: number;
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const kw = (s: string): string[] =>
  s
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

const s = (name: string, icon: string, keywords = ''): SubSeed => ({
  name,
  icon,
  keywords: kw(keywords),
});

function group(
  name: string,
  icon: string,
  description: string,
  subs: SubSeed[],
  opts: { kind?: CategoryKind; directions?: CategoryDirection; keywords?: string } = {},
): CategorySeed {
  return {
    name,
    icon,
    description,
    subs,
    kind: opts.kind ?? 'EXPENSE',
    directions: opts.directions ?? 'DEBIT',
    keywords: kw(opts.keywords ?? ''),
  };
}

export const CATEGORY_TREE: CategorySeed[] = [
  group(
    'Food & Drinks',
    'fork-knife',
    'eating out, delivery and chai breaks',
    [
      s('Eating out', 'fork-knife', 'restaurant,dine,dinner,lunch,hotel'),
      s('Take away', 'bag-simple', 'takeaway,parcel,pickup'),
      s('Tea & Coffee', 'coffee', 'chai,tea,coffee,cafe,tapri'),
      s('Fast food', 'hamburger', 'burger,pizza,kfc,mcdonalds,fries'),
      s('Snacks', 'cookie', 'namkeen,chips,biscuit,munch'),
      s('Delivery', 'moped', 'swiggy,zomato,food delivery,order in'),
      s('Street food', 'bowl-food', 'chaat,pani puri,vada pav,thela,momos'),
      s('Juice & shakes', 'orange-slice', 'juice,shake,smoothie,lassi,nariyal pani'),
      s('Sweets & desserts', 'ice-cream', 'mithai,ice cream,dessert,halwai,kulfi'),
      s('Bakery', 'bread', 'bread,cake,pastry,puff'),
      s('Mess & canteen', 'cooking-pot', 'mess,canteen,tiffin,dabba,cafeteria'),
    ],
    { keywords: 'food,restaurant,meal' },
  ),
  group('Transport', 'car', 'cabs, autos, trains and the petrol that feeds them', [
    s('Uber', 'car', 'uber,cab,ride'),
    s('Rapido', 'motorcycle', 'rapido,bike taxi,ride'),
    s('Auto', 'auto-rickshaw', 'auto,rickshaw,tuk tuk'),
    s('Cab', 'taxi', 'taxi,cab,ola,meru,ride'),
    s('Train', 'train', 'train,irctc,railway,local'),
    s('Ola', 'taxi', 'ola,cab,ride'),
    s('Bus', 'bus', 'bus,redbus,ksrtc,best,state transport'),
    s('Metro', 'subway', 'metro,tram,local train,rail'),
    s('Fuel', 'gas-pump', 'petrol,diesel,cng,pump,fuel'),
    s('Parking', 'garage', 'parking,valet'),
    s('Toll & FASTag', 'toll-gate', 'toll,fastag,highway,expressway'),
    s('Vehicle service', 'wrench', 'service,garage,mechanic,puncture,repair,wash'),
  ]),
  group('Shopping', 'shopping-bag', 'clothes, gadgets and other impulse', [
    s('Clothes', 't-shirt', 'clothes,shirt,jeans,kurta,myntra'),
    s('Footwear', 'sneaker', 'shoes,sandals,chappal,sneakers'),
    s('Electronics', 'laptop', 'phone,laptop,charger,earbuds,gadget'),
    s('Festival', 'sparkle', 'diwali,eid,pooja,festival,decorations'),
    s('Video games', 'game-controller', 'game,steam,playstation,xbox'),
    s('Accessories', 'handbag-simple', 'bag,wallet,belt,sunglasses'),
    s('Watches & jewellery', 'diamond', 'watch,jewellery,gold,ring,chain'),
    s('Books & stationery', 'book-open', 'book,pen,notebook,stationery,xerox'),
    s('Furniture', 'armchair', 'furniture,sofa,table,mattress,almirah'),
  ]),
  group('Groceries', 'basket', 'kirana runs and the weekly sabzi', [
    s('Staples', 'grains', 'atta,rice,dal,oil,kirana,masala'),
    s('Vegetables', 'carrot', 'sabzi,vegetables,subzi,mandi'),
    s('Fruits', 'orange', 'fruit,phal,banana,apple,mango'),
    s('Meat', 'fish-simple', 'chicken,mutton,fish,meat,butcher'),
    s('Eggs', 'egg', 'eggs,anda'),
    s('Dairy', 'drop', 'milk,doodh,paneer,curd,dahi,butter'),
    s('Quick commerce', 'lightning', 'blinkit,zepto,instamart,bbnow,10 minute'),
    s('Snacks & beverages', 'cookie', 'chips,cold drink,soda,biscuits'),
  ]),
  group('Home', 'house', 'the place you live in, and what keeps it running', [
    s('Essentials', 'lightbulb', 'bulbs,tape,batteries,basics'),
    s('Toiletries', 'toilet-paper', 'soap,shampoo,toothpaste,tissue'),
    s('Decor', 'lamp', 'decor,frames,plants,curtains'),
    s('Cleaning', 'broom', 'cleaning,detergent,mop,phenyl,vim'),
    s('Upkeep', 'hammer', 'upkeep,maintenance,fix'),
    s('Appliances', 'washing-machine', 'fridge,washing machine,ac,mixer,geyser'),
    s('Repairs', 'toolbox', 'repair,handyman,fix,leak'),
    s('Domestic help', 'broom', 'maid,bai,cook,driver,help,salary'),
  ]),
  group('Entertainment', 'film-slate', 'films, shows and other ways to spend an evening', [
    s('Movies', 'film-strip', 'movie,pvr,inox,cinema,bookmyshow'),
    s('Shows', 'microphone-stage', 'show,standup,theatre,play'),
    s('Bowling', 'bowling-ball', 'bowling,arcade,timezone'),
    s('Others', 'dots-three', 'other,fun'),
    s('Gaming', 'game-controller', 'gaming,pc,cafe,esports,bgmi'),
    s('Concerts', 'music-notes', 'concert,gig,festival,tickets'),
    s('Reading & audiobooks', 'book-open-text', 'kindle,audible,books,magazine'),
  ]),
  group('Events', 'confetti', 'parties, poojas and weddings you were invited to', [
    s('Party', 'confetti', 'party,club,pub,bar'),
    s('Spiritual', 'hands-praying', 'temple,pooja,puja,satsang,mandir,gurudwara'),
    s('Wedding', 'wedding-ring', 'wedding,shaadi,sangeet,mehendi,reception'),
    s('Others', 'dots-three', 'other,event'),
    s('Birthday', 'cake', 'birthday,cake,surprise'),
    s('Festival', 'sparkle', 'festival,diwali,holi,navratri,ganesh'),
    s('College fest', 'ticket', 'fest,college,pass,entry'),
  ]),
  group('Travel', 'airplane', 'trips: the going, the staying and the souvenirs', [
    s('Activities', 'person-simple-hike', 'trek,activity,rafting,tour,ticket'),
    s('Camping', 'tent', 'camping,tent,campfire'),
    s('Hotel', 'bed', 'hotel,stay,oyo,airbnb,resort,hostel'),
    s('Commute', 'road-horizon', 'commute,local,transfer,cab on trip'),
    s('Meals', 'fork-knife', 'meals,breakfast,dhaba,trip food'),
    s('Flights', 'airplane-tilt', 'flight,indigo,air india,airport,makemytrip'),
    s('Intercity travel', 'train-regional', 'intercity,irctc,redbus,sleeper'),
    s('Visa & documents', 'identification-card', 'visa,passport,documents,vfs'),
    s('Souvenirs', 'gift', 'souvenir,memento,keychain,gifts'),
  ]),
  group('Medical', 'first-aid', 'doctors, medicines and the odd test', [
    s('Medicines', 'pill', 'medicine,pharmacy,chemist,apollo,medplus'),
    s('Hospital', 'hospital', 'hospital,admission,surgery,ward'),
    s('Clinic', 'stethoscope', 'clinic,doctor,consultation,opd'),
    s('Dentist', 'tooth', 'dentist,dental,teeth,braces'),
    s('Lab test', 'flask', 'lab,test,blood,pathology,thyrocare'),
    s('Eye care', 'eyeglasses', 'eye,optician,lens,specs,glasses'),
    s('Physiotherapy', 'person-simple-tai-chi', 'physio,rehab,massage'),
    s('Health checkup', 'heartbeat', 'checkup,screening,full body'),
    s('Vaccination', 'syringe', 'vaccine,jab,shot,immunisation'),
  ]),
  group('Personal', 'user-sparkle', 'money spent on, and for, yourself', [
    s('Self-care', 'heart', 'self care,spa,wellness,me time'),
    s('Grooming', 'scissors', 'haircut,salon,barber,shave,trim'),
    s('Hobbies', 'palette', 'hobby,art,craft,music,guitar'),
    s('Vices', 'cigarette', 'cigarette,smoke,liquor,beer,paan'),
    s('Therapy', 'chats-circle', 'therapy,counselling,psychologist'),
    s('Skincare & beauty', 'sparkle', 'skincare,beauty,nykaa,makeup,cream'),
    s('Fragrance', 'flower-lotus', 'perfume,deo,attar,fragrance'),
  ]),
  group('Fitness', 'barbell', 'gyms, courts and the supplements nobody finishes', [
    s('Gym', 'barbell', 'gym,cult,membership,trainer'),
    s('Badminton', 'badminton', 'badminton,court,shuttle'),
    s('Football', 'soccer-ball', 'football,futsal,turf'),
    s('Cricket', 'cricket', 'cricket,nets,turf,bat'),
    s('Classes', 'chalkboard-teacher', 'class,zumba,dance,crossfit,coach'),
    s('Turf booking', 'park', 'turf,playo,slot,ground'),
    s('Yoga', 'person-simple-tai-chi', 'yoga,pilates,meditation'),
    s('Swimming', 'person-simple-swim', 'swimming,pool,laps'),
    s('Supplements', 'pill', 'protein,whey,creatine,vitamins'),
    s('Sports gear', 'basketball', 'decathlon,racket,jersey,gear,kit'),
  ]),
  group('Services', 'wrench', 'people who fix, stitch and deliver things', [
    s('Laundry', 'washing-machine', 'laundry,dhobi,wash,iron,dry clean'),
    s('Tailor', 'needle', 'tailor,darzi,stitching,alteration'),
    s('Courier', 'package', 'courier,delhivery,dtdc,parcel,speedpost'),
    s('Carpenter', 'hammer', 'carpenter,badhai,woodwork'),
    s('Plumber', 'pipe-wrench', 'plumber,pipe,tap,leak'),
    s('Electrician', 'plug', 'electrician,wiring,switch,fan'),
    s('Pest control', 'bug', 'pest,termite,cockroach,fumigation'),
    s('Printing & xerox', 'printer', 'xerox,print,photocopy,lamination'),
    s('Legal & paperwork', 'gavel', 'lawyer,notary,affidavit,stamp paper'),
  ]),
  group('Bill', 'receipt', 'rent, wi-fi, electricity and other things that arrive monthly', [
    s('Phone', 'device-mobile', 'recharge,jio,airtel,vi,postpaid,mobile'),
    s('Rent', 'house-line', 'rent,landlord,flat'),
    s('Water', 'drop', 'water,tanker,jal board'),
    s('Electricity', 'lightning', 'electricity,bijli,bescom,msedcl,power'),
    s('Gas', 'flame', 'gas,cylinder,lpg,png,indane'),
    s('Internet & Wi-Fi', 'wifi-high', 'wifi,broadband,fiber,act,airtel xstream'),
    s('DTH & cable', 'television-simple', 'dth,tata play,dish tv,cable'),
    s('Society maintenance', 'buildings', 'society,maintenance,rwa,apartment'),
    s('Hostel & PG', 'bed', 'hostel,pg,paying guest,mess fee'),
  ]),
  group('Subscription', 'repeat', 'recurring payments to online services', [
    s('Software', 'app-window', 'software,app,license,saas'),
    s('News', 'newspaper', 'news,newspaper,magazine,times'),
    s('Netflix', 'play-circle', 'netflix,hotstar,streaming,ott'),
    s('Prime', 'play-circle', 'prime,amazon prime,video'),
    s('Music', 'music-notes', 'spotify,gaana,jiosaavn,youtube music,apple music'),
    s('Cloud storage', 'cloud', 'icloud,google one,drive,dropbox'),
    s('AI tools', 'robot', 'chatgpt,claude,copilot,ai,midjourney'),
    s('Memberships', 'crown', 'membership,club,premium,plus'),
  ]),
  group('EMI', 'calendar-check', 'loan instalments, paid on the due date', [
    s('Electronics', 'laptop', 'phone emi,laptop emi,bajaj finserv'),
    s('House', 'house', 'home loan,house emi'),
    s('Vehicle', 'car', 'car loan,bike loan,vehicle emi'),
    s('Education', 'graduation-cap', 'education loan,student loan'),
    s('Others', 'dots-three', 'other emi,loan'),
    s('Personal loan', 'hand-coins', 'personal loan,instalment'),
  ]),
  group('Credit Bill', 'credit-card', 'card and pay-later bills, the only trace of that spending', [
    s('Credit card', 'credit-card', 'credit card,hdfc card,sbi card,statement'),
    s('Simpl', 'circle-dashed', 'simpl,pay later'),
    s('Slice', 'pizza', 'slice,card'),
    s('Lazypay', 'play', 'lazypay,pay later'),
    s('Amazon Pay Later', 'package', 'amazon pay later,apl'),
    s('Others', 'dots-three', 'other,bnpl'),
  ]),
  group(
    'Investment',
    'trend-up',
    'money moved into things you hope will grow',
    [
      s('Mutual funds', 'plant', 'mutual fund,sip,groww,zerodha coin,mf'),
      s('Stocks', 'chart-line-up', 'stocks,shares,zerodha,upstox,demat'),
      s('IPO', 'rocket-launch', 'ipo,allotment,application'),
      s('PPF', 'bank', 'ppf,provident fund'),
      s('NPS', 'piggy-bank', 'nps,pension,retirement'),
      s('Fixed deposit', 'vault', 'fd,fixed deposit,rd,recurring deposit'),
      s('Gold', 'coins', 'gold,sgb,digital gold,silver'),
      s('Bonds', 'certificate', 'bonds,debenture,gilt'),
      s('Crypto', 'currency-btc', 'crypto,bitcoin,wazirx,coindcx'),
      s('Others', 'dots-three', 'other,invest'),
    ],
    { kind: 'MOVEMENT', keywords: 'invest,sip' },
  ),
  group('Support', 'hand-heart', 'money sent home, to family and loved ones', [
    s('Parents', 'users', 'parents,ma,papa,ghar,home'),
    s('Spouse', 'heart', 'spouse,wife,husband,partner'),
    s('Mom', 'flower-tulip', 'mom,mummy,maa'),
    s('Dad', 'user-circle', 'dad,papa,pitaji'),
    s('Pocket money', 'coin', 'pocket money,allowance'),
    s('Siblings', 'users-three', 'brother,sister,bhai,didi'),
    s('Grandparents', 'users', 'grandparents,nana,nani,dada,dadi'),
    s('Relatives', 'tree', 'relatives,uncle,aunt,cousin'),
  ]),
  group('Insurance', 'shield-check', 'premiums paid so you do not have to think about it', [
    s('Health', 'heartbeat', 'health insurance,mediclaim,star health'),
    s('Vehicle', 'car', 'car insurance,bike insurance,motor'),
    s('Life', 'shield-check', 'life insurance,lic,term plan'),
    s('Electronics', 'plug', 'phone insurance,gadget cover'),
    s('Others', 'dots-three', 'other insurance'),
    s('Travel', 'airplane', 'travel insurance'),
    s('Home', 'house', 'home insurance,fire cover'),
  ]),
  group('Tax', 'percent', 'what the government collects', [
    s('Income tax', 'bank', 'income tax,itr,tds,cbdt'),
    s('GST', 'receipt', 'gst,gstin'),
    s('Property tax', 'house-line', 'property tax,municipal,bbmp'),
    s('Others', 'dots-three', 'other tax'),
    s('Advance tax', 'calendar-check', 'advance tax,instalment'),
    s('Professional tax', 'briefcase', 'professional tax,pt'),
  ]),
  group('Government & fees', 'stamp', 'fees paid for papers, permits and penalties', [
    s(
      'Documents & certificates',
      'certificate',
      'certificate,domicile,aadhaar,pan,income certificate',
    ),
    s('Passport & visa', 'identification-card', 'passport,visa,pcc'),
    s('Challans & fines', 'warning', 'challan,fine,traffic,penalty'),
    s('RTO & licence', 'identification-card', 'rto,licence,license,rc,driving'),
    s('Registration fees', 'stamp', 'registration,stamp duty,sub registrar'),
  ]),
  group('Top-up', 'wallet', 'money added to wallets and cards', [
    s('UPI Lite', 'lightning', 'upi lite,lite'),
    s('Paytm', 'wallet', 'paytm'),
    s('Amazon', 'package', 'amazon pay,amazon balance'),
    s('PhonePe', 'wallet', 'phonepe'),
    s('Wallet', 'wallet', 'wallet,mobikwik,freecharge'),
    s('FASTag', 'toll-gate', 'fastag recharge'),
    s('Metro card', 'subway', 'metro card,recharge,smart card'),
    s('Gift card', 'gift', 'gift card,voucher'),
    s('Game credits', 'game-controller', 'game credits,uc,diamonds,steam wallet'),
  ]),
  group('Children', 'baby', 'it takes a village, and a fair amount of cash', [
    s('Nutrition', 'orange', 'baby food,milk,nutrition,cerelac'),
    s('Necessities', 'shopping-cart', 'diapers,wipes,necessities'),
    s('Toys', 'puzzle-piece', 'toys,hamleys,lego'),
    s('Medical', 'first-aid', 'paediatrician,vaccines,child doctor'),
    s('Care', 'hand-heart', 'daycare,creche,nanny,care'),
    s('School', 'backpack', 'school,tuition,fees,uniform'),
    s('Activities', 'palette', 'classes,hobby,camp'),
    s('Clothes', 't-shirt', 'kids clothes,firstcry'),
  ]),
  group('Education', 'graduation-cap', 'fees, forms and course material', [
    s('College fees', 'graduation-cap', 'college,fees,tuition,semester'),
    s('Exam & application fees', 'student', 'exam,application,form,entrance,gate,cat'),
    s('Courses & certifications', 'certificate', 'course,udemy,coursera,certification'),
    s('Coaching', 'chalkboard-teacher', 'coaching,tuition,classes,upgrad'),
    s('Study material', 'books', 'books,notes,material,printouts'),
  ]),
  group('Pet Care', 'paw-print', 'whatever the snugglebug costs you', [
    s('Food', 'bowl-food', 'pet food,kibble,pedigree,whiskas'),
    s('Toys', 'bone', 'pet toys,chew,ball'),
    s('Grooming', 'scissors', 'pet grooming,bath,haircut'),
    s('Vet', 'stethoscope', 'vet,vaccination,pet clinic'),
    s('Others', 'dots-three', 'other pet'),
    s('Boarding', 'house', 'boarding,pet sitter,daycare'),
    s('Accessories', 'dog', 'leash,collar,bed,accessories'),
  ]),
  group('Business', 'briefcase', 'money spent to run the work, not the household', [
    s('Salary', 'currency-inr', 'salary,payroll,staff'),
    s('Inventory', 'package', 'inventory,stock,wholesale,raw material'),
    s('Rent', 'house-line', 'shop rent,office rent,coworking'),
    s('Logistics', 'truck', 'logistics,shipping,freight,delhivery'),
    s('Software', 'app-window', 'saas,tools,licence,subscriptions'),
    s('Marketing', 'megaphone', 'ads,marketing,promotion,meta ads'),
    s('Hosting & domains', 'globe', 'hosting,domain,aws,vercel,godaddy'),
    s('Equipment', 'desktop-tower', 'equipment,machine,laptop,printer'),
    s('Professional fees', 'handshake', 'ca,accountant,lawyer,consultant,freelancer'),
    s('Office supplies', 'paperclip', 'office,stationery,pantry,supplies'),
    s('Others', 'dots-three', 'other business'),
  ]),
  group('Misc.', 'dots-three', 'everything else', [
    s('Tip', 'heart', 'tip,gratuity,bakshish'),
    s('Verification', 'seal-check', 'verification,penny drop,re 1,test payment'),
    s('Bribe', 'money', 'bribe,chai pani,speed money'),
    s('Forex', 'globe-hemisphere-west', 'forex,currency,exchange,usd,card load'),
    s('Deposit', 'hand-deposit', 'deposit,security deposit,advance,token'),
    s('Unknown', 'question', 'unknown,mystery,dont know'),
    s('Others', 'dots-three', 'other,misc'),
  ]),
];

/** Categories with no subcategories. They sit after the groups, in this order. */
export const STANDALONE: CategorySeed[] = [
  group('Self Transfer', 'arrows-left-right', 'between your own accounts', [], {
    kind: 'MOVEMENT',
    directions: 'BOTH',
    keywords: 'own account,transfer,self',
  }),
  group('Savings', 'piggy-bank', 'set aside for goals and dreams', [], {
    kind: 'MOVEMENT',
    directions: 'BOTH',
    keywords: 'savings,save,goal',
  }),
  group('Gift', 'gift', 'bought for, or sent to, someone else', [], {
    keywords: 'gift,present,shagun',
  }),
  group('Lent', 'hand-coins', 'money you expect to get back', [], {
    kind: 'MOVEMENT',
    keywords: 'lent,loan to friend,udhaar,borrowed by',
  }),
  group('Donation', 'hand-heart', 'charities, NGOs and temple boxes', [], {
    keywords: 'donation,charity,ngo,daan,seva',
  }),
  group('Hidden Charges', 'eye-slash', 'fees the bank did not mention', [], {
    keywords: 'charges,fee,penalty,sms charges,amc',
  }),
  group('Cash Withdrawal', 'money', 'cash out of an ATM or a branch', [], {
    keywords: 'atm,cash,withdrawal',
  }),
  group('Return', 'arrow-u-up-left', 'borrowed money, paid back', [], {
    kind: 'MOVEMENT',
    directions: 'BOTH',
    keywords: 'return,repay,paid back,settle',
  }),
];

/** Money in. Seeded now but dormant until credit emails are parsed. */
export const INCOME: CategorySeed = group(
  'Income',
  'tray-arrow-down',
  'money that arrived',
  [
    s('Stipend & salary', 'currency-inr', 'salary,stipend,payroll'),
    s('Freelance', 'laptop', 'freelance,client,invoice'),
    s('Refund', 'arrow-u-up-left', 'refund,reversal,chargeback'),
    s('Cashback & rewards', 'sparkle', 'cashback,reward,points'),
    s('Interest', 'percent', 'interest,fd interest,savings interest'),
    s('Reimbursement', 'receipt', 'reimbursement,expense claim'),
    s('Gift received', 'gift', 'gift received,shagun'),
    s('Other income', 'dots-three', 'other,income'),
  ],
  { kind: 'INCOME', directions: 'CREDIT', keywords: 'income,credit,received' },
);

/** Every system category as flat rows with parent slugs and sort order. Parents come first. */
export function flattenTaxonomy(): FlatCategorySeed[] {
  const rows: FlatCategorySeed[] = [];
  const all = [...CATEGORY_TREE, ...STANDALONE, INCOME];
  all.forEach((c, i) => {
    const slug = slugify(c.name);
    const sortOrder = (i + 1) * 1000;
    rows.push({
      slug,
      parentSlug: null,
      name: c.name,
      description: c.description,
      icon: c.icon,
      keywords: c.keywords,
      kind: c.kind,
      directions: c.directions,
      sortOrder,
    });
    c.subs.forEach((sub, j) => {
      rows.push({
        slug: `${slug}/${slugify(sub.name)}`,
        parentSlug: slug,
        name: sub.name,
        description: '',
        icon: sub.icon,
        keywords: sub.keywords,
        kind: c.kind,
        directions: c.directions,
        sortOrder: sortOrder + j + 1,
      });
    });
  });
  return rows;
}

/** Stable primary key for a system category, so SQL migrations and the seed agree. */
export function systemCategoryId(slug: string): string {
  return `sys_${slug.replace('/', '__')}`;
}
