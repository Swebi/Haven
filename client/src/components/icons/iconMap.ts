// The one place category icons are wired up. Haven uses Phosphor (regular weight, 1.5px stroke at
// 24px) plus a few hand-drawn gaps in ./custom. Keys are what the API stores in Category.icon.
// To add an icon: import it below and add one line to ICONS (see README). Do not mix other packs.
import type { Icon, IconProps } from '@phosphor-icons/react';
// One module per icon: the package's barrel re-exports every icon (and its server twin), which
// the dev server would pre-bundle whole. The build keeps only the regular weight (vite-plugins).
import { AirplaneIcon } from '@phosphor-icons/react/dist/csr/Airplane';
import { AirplaneTiltIcon } from '@phosphor-icons/react/dist/csr/AirplaneTilt';
import { AppWindowIcon } from '@phosphor-icons/react/dist/csr/AppWindow';
import { ArmchairIcon } from '@phosphor-icons/react/dist/csr/Armchair';
import { ArrowUUpLeftIcon } from '@phosphor-icons/react/dist/csr/ArrowUUpLeft';
import { ArrowsLeftRightIcon } from '@phosphor-icons/react/dist/csr/ArrowsLeftRight';
import { BabyIcon } from '@phosphor-icons/react/dist/csr/Baby';
import { BackpackIcon } from '@phosphor-icons/react/dist/csr/Backpack';
import { BagSimpleIcon } from '@phosphor-icons/react/dist/csr/BagSimple';
import { BankIcon } from '@phosphor-icons/react/dist/csr/Bank';
import { BarbellIcon } from '@phosphor-icons/react/dist/csr/Barbell';
import { BasketIcon } from '@phosphor-icons/react/dist/csr/Basket';
import { BasketballIcon } from '@phosphor-icons/react/dist/csr/Basketball';
import { BedIcon } from '@phosphor-icons/react/dist/csr/Bed';
import { BeerSteinIcon } from '@phosphor-icons/react/dist/csr/BeerStein';
import { BellIcon } from '@phosphor-icons/react/dist/csr/Bell';
import { BicycleIcon } from '@phosphor-icons/react/dist/csr/Bicycle';
import { BoatIcon } from '@phosphor-icons/react/dist/csr/Boat';
import { BoneIcon } from '@phosphor-icons/react/dist/csr/Bone';
import { BookOpenIcon } from '@phosphor-icons/react/dist/csr/BookOpen';
import { BookOpenTextIcon } from '@phosphor-icons/react/dist/csr/BookOpenText';
import { BooksIcon } from '@phosphor-icons/react/dist/csr/Books';
import { BowlFoodIcon } from '@phosphor-icons/react/dist/csr/BowlFood';
import { BowlingBallIcon } from '@phosphor-icons/react/dist/csr/BowlingBall';
import { BreadIcon } from '@phosphor-icons/react/dist/csr/Bread';
import { BriefcaseIcon } from '@phosphor-icons/react/dist/csr/Briefcase';
import { BroomIcon } from '@phosphor-icons/react/dist/csr/Broom';
import { BugIcon } from '@phosphor-icons/react/dist/csr/Bug';
import { BuildingsIcon } from '@phosphor-icons/react/dist/csr/Buildings';
import { BusIcon } from '@phosphor-icons/react/dist/csr/Bus';
import { CakeIcon } from '@phosphor-icons/react/dist/csr/Cake';
import { CalendarCheckIcon } from '@phosphor-icons/react/dist/csr/CalendarCheck';
import { CameraIcon } from '@phosphor-icons/react/dist/csr/Camera';
import { CarIcon } from '@phosphor-icons/react/dist/csr/Car';
import { CarrotIcon } from '@phosphor-icons/react/dist/csr/Carrot';
import { CatIcon } from '@phosphor-icons/react/dist/csr/Cat';
import { CertificateIcon } from '@phosphor-icons/react/dist/csr/Certificate';
import { ChalkboardTeacherIcon } from '@phosphor-icons/react/dist/csr/ChalkboardTeacher';
import { ChartLineUpIcon } from '@phosphor-icons/react/dist/csr/ChartLineUp';
import { ChatsCircleIcon } from '@phosphor-icons/react/dist/csr/ChatsCircle';
import { CigaretteIcon } from '@phosphor-icons/react/dist/csr/Cigarette';
import { CircleDashedIcon } from '@phosphor-icons/react/dist/csr/CircleDashed';
import { CloudIcon } from '@phosphor-icons/react/dist/csr/Cloud';
import { CoffeeIcon } from '@phosphor-icons/react/dist/csr/Coffee';
import { CoinIcon } from '@phosphor-icons/react/dist/csr/Coin';
import { CoinsIcon } from '@phosphor-icons/react/dist/csr/Coins';
import { CompassIcon } from '@phosphor-icons/react/dist/csr/Compass';
import { ConfettiIcon } from '@phosphor-icons/react/dist/csr/Confetti';
import { CookieIcon } from '@phosphor-icons/react/dist/csr/Cookie';
import { CookingPotIcon } from '@phosphor-icons/react/dist/csr/CookingPot';
import { CreditCardIcon } from '@phosphor-icons/react/dist/csr/CreditCard';
import { CricketIcon } from '@phosphor-icons/react/dist/csr/Cricket';
import { CrownIcon } from '@phosphor-icons/react/dist/csr/Crown';
import { CurrencyBtcIcon } from '@phosphor-icons/react/dist/csr/CurrencyBtc';
import { CurrencyInrIcon } from '@phosphor-icons/react/dist/csr/CurrencyInr';
import { DesktopTowerIcon } from '@phosphor-icons/react/dist/csr/DesktopTower';
import { DeviceMobileIcon } from '@phosphor-icons/react/dist/csr/DeviceMobile';
import { DiamondIcon } from '@phosphor-icons/react/dist/csr/Diamond';
import { DogIcon } from '@phosphor-icons/react/dist/csr/Dog';
import { DotsThreeIcon } from '@phosphor-icons/react/dist/csr/DotsThree';
import { DropIcon } from '@phosphor-icons/react/dist/csr/Drop';
import { EggIcon } from '@phosphor-icons/react/dist/csr/Egg';
import { EyeSlashIcon } from '@phosphor-icons/react/dist/csr/EyeSlash';
import { EyeglassesIcon } from '@phosphor-icons/react/dist/csr/Eyeglasses';
import { FilmSlateIcon } from '@phosphor-icons/react/dist/csr/FilmSlate';
import { FilmStripIcon } from '@phosphor-icons/react/dist/csr/FilmStrip';
import { FirstAidIcon } from '@phosphor-icons/react/dist/csr/FirstAid';
import { FishSimpleIcon } from '@phosphor-icons/react/dist/csr/FishSimple';
import { FlagIcon } from '@phosphor-icons/react/dist/csr/Flag';
import { FlameIcon } from '@phosphor-icons/react/dist/csr/Flame';
import { FlaskIcon } from '@phosphor-icons/react/dist/csr/Flask';
import { FlowerLotusIcon } from '@phosphor-icons/react/dist/csr/FlowerLotus';
import { FlowerTulipIcon } from '@phosphor-icons/react/dist/csr/FlowerTulip';
import { ForkKnifeIcon } from '@phosphor-icons/react/dist/csr/ForkKnife';
import { GameControllerIcon } from '@phosphor-icons/react/dist/csr/GameController';
import { GarageIcon } from '@phosphor-icons/react/dist/csr/Garage';
import { GasPumpIcon } from '@phosphor-icons/react/dist/csr/GasPump';
import { GavelIcon } from '@phosphor-icons/react/dist/csr/Gavel';
import { GiftIcon } from '@phosphor-icons/react/dist/csr/Gift';
import { GlobeIcon } from '@phosphor-icons/react/dist/csr/Globe';
import { GlobeHemisphereWestIcon } from '@phosphor-icons/react/dist/csr/GlobeHemisphereWest';
import { GraduationCapIcon } from '@phosphor-icons/react/dist/csr/GraduationCap';
import { GrainsIcon } from '@phosphor-icons/react/dist/csr/Grains';
import { HamburgerIcon } from '@phosphor-icons/react/dist/csr/Hamburger';
import { HammerIcon } from '@phosphor-icons/react/dist/csr/Hammer';
import { HandCoinsIcon } from '@phosphor-icons/react/dist/csr/HandCoins';
import { HandDepositIcon } from '@phosphor-icons/react/dist/csr/HandDeposit';
import { HandHeartIcon } from '@phosphor-icons/react/dist/csr/HandHeart';
import { HandbagSimpleIcon } from '@phosphor-icons/react/dist/csr/HandbagSimple';
import { HandsPrayingIcon } from '@phosphor-icons/react/dist/csr/HandsPraying';
import { HandshakeIcon } from '@phosphor-icons/react/dist/csr/Handshake';
import { HeadphonesIcon } from '@phosphor-icons/react/dist/csr/Headphones';
import { HeartIcon } from '@phosphor-icons/react/dist/csr/Heart';
import { HeartStraightIcon } from '@phosphor-icons/react/dist/csr/HeartStraight';
import { HeartbeatIcon } from '@phosphor-icons/react/dist/csr/Heartbeat';
import { HospitalIcon } from '@phosphor-icons/react/dist/csr/Hospital';
import { HouseIcon } from '@phosphor-icons/react/dist/csr/House';
import { HouseLineIcon } from '@phosphor-icons/react/dist/csr/HouseLine';
import { IceCreamIcon } from '@phosphor-icons/react/dist/csr/IceCream';
import { IdentificationCardIcon } from '@phosphor-icons/react/dist/csr/IdentificationCard';
import { KeyIcon } from '@phosphor-icons/react/dist/csr/Key';
import { LampIcon } from '@phosphor-icons/react/dist/csr/Lamp';
import { LaptopIcon } from '@phosphor-icons/react/dist/csr/Laptop';
import { LeafIcon } from '@phosphor-icons/react/dist/csr/Leaf';
import { LightbulbIcon } from '@phosphor-icons/react/dist/csr/Lightbulb';
import { LightningIcon } from '@phosphor-icons/react/dist/csr/Lightning';
import { LockIcon } from '@phosphor-icons/react/dist/csr/Lock';
import { MapPinIcon } from '@phosphor-icons/react/dist/csr/MapPin';
import { MartiniIcon } from '@phosphor-icons/react/dist/csr/Martini';
import { MegaphoneIcon } from '@phosphor-icons/react/dist/csr/Megaphone';
import { MicrophoneStageIcon } from '@phosphor-icons/react/dist/csr/MicrophoneStage';
import { MoneyIcon } from '@phosphor-icons/react/dist/csr/Money';
import { MoonIcon } from '@phosphor-icons/react/dist/csr/Moon';
import { MopedIcon } from '@phosphor-icons/react/dist/csr/Moped';
import { MotorcycleIcon } from '@phosphor-icons/react/dist/csr/Motorcycle';
import { MountainsIcon } from '@phosphor-icons/react/dist/csr/Mountains';
import { MusicNotesIcon } from '@phosphor-icons/react/dist/csr/MusicNotes';
import { NeedleIcon } from '@phosphor-icons/react/dist/csr/Needle';
import { NewspaperIcon } from '@phosphor-icons/react/dist/csr/Newspaper';
import { OrangeIcon } from '@phosphor-icons/react/dist/csr/Orange';
import { OrangeSliceIcon } from '@phosphor-icons/react/dist/csr/OrangeSlice';
import { PackageIcon } from '@phosphor-icons/react/dist/csr/Package';
import { PaletteIcon } from '@phosphor-icons/react/dist/csr/Palette';
import { PaperclipIcon } from '@phosphor-icons/react/dist/csr/Paperclip';
import { ParkIcon } from '@phosphor-icons/react/dist/csr/Park';
import { PawPrintIcon } from '@phosphor-icons/react/dist/csr/PawPrint';
import { PercentIcon } from '@phosphor-icons/react/dist/csr/Percent';
import { PersonSimpleHikeIcon } from '@phosphor-icons/react/dist/csr/PersonSimpleHike';
import { PersonSimpleSwimIcon } from '@phosphor-icons/react/dist/csr/PersonSimpleSwim';
import { PersonSimpleTaiChiIcon } from '@phosphor-icons/react/dist/csr/PersonSimpleTaiChi';
import { PiggyBankIcon } from '@phosphor-icons/react/dist/csr/PiggyBank';
import { PillIcon } from '@phosphor-icons/react/dist/csr/Pill';
import { PipeWrenchIcon } from '@phosphor-icons/react/dist/csr/PipeWrench';
import { PizzaIcon } from '@phosphor-icons/react/dist/csr/Pizza';
import { PlantIcon } from '@phosphor-icons/react/dist/csr/Plant';
import { PlayIcon } from '@phosphor-icons/react/dist/csr/Play';
import { PlayCircleIcon } from '@phosphor-icons/react/dist/csr/PlayCircle';
import { PlugIcon } from '@phosphor-icons/react/dist/csr/Plug';
import { PopcornIcon } from '@phosphor-icons/react/dist/csr/Popcorn';
import { PrinterIcon } from '@phosphor-icons/react/dist/csr/Printer';
import { PuzzlePieceIcon } from '@phosphor-icons/react/dist/csr/PuzzlePiece';
import { QuestionIcon } from '@phosphor-icons/react/dist/csr/Question';
import { ReceiptIcon } from '@phosphor-icons/react/dist/csr/Receipt';
import { RepeatIcon } from '@phosphor-icons/react/dist/csr/Repeat';
import { RoadHorizonIcon } from '@phosphor-icons/react/dist/csr/RoadHorizon';
import { RobotIcon } from '@phosphor-icons/react/dist/csr/Robot';
import { RocketLaunchIcon } from '@phosphor-icons/react/dist/csr/RocketLaunch';
import { ScissorsIcon } from '@phosphor-icons/react/dist/csr/Scissors';
import { SealCheckIcon } from '@phosphor-icons/react/dist/csr/SealCheck';
import { ShieldCheckIcon } from '@phosphor-icons/react/dist/csr/ShieldCheck';
import { ShoppingBagIcon } from '@phosphor-icons/react/dist/csr/ShoppingBag';
import { ShoppingCartIcon } from '@phosphor-icons/react/dist/csr/ShoppingCart';
import { SneakerIcon } from '@phosphor-icons/react/dist/csr/Sneaker';
import { SoccerBallIcon } from '@phosphor-icons/react/dist/csr/SoccerBall';
import { SparkleIcon } from '@phosphor-icons/react/dist/csr/Sparkle';
import { StampIcon } from '@phosphor-icons/react/dist/csr/Stamp';
import { StarIcon } from '@phosphor-icons/react/dist/csr/Star';
import { StethoscopeIcon } from '@phosphor-icons/react/dist/csr/Stethoscope';
import { StorefrontIcon } from '@phosphor-icons/react/dist/csr/Storefront';
import { StudentIcon } from '@phosphor-icons/react/dist/csr/Student';
import { SubwayIcon } from '@phosphor-icons/react/dist/csr/Subway';
import { SunIcon } from '@phosphor-icons/react/dist/csr/Sun';
import { SyringeIcon } from '@phosphor-icons/react/dist/csr/Syringe';
import { TShirtIcon } from '@phosphor-icons/react/dist/csr/TShirt';
import { TagIcon } from '@phosphor-icons/react/dist/csr/Tag';
import { TaxiIcon } from '@phosphor-icons/react/dist/csr/Taxi';
import { TelevisionSimpleIcon } from '@phosphor-icons/react/dist/csr/TelevisionSimple';
import { TentIcon } from '@phosphor-icons/react/dist/csr/Tent';
import { TicketIcon } from '@phosphor-icons/react/dist/csr/Ticket';
import { ToiletPaperIcon } from '@phosphor-icons/react/dist/csr/ToiletPaper';
import { ToolboxIcon } from '@phosphor-icons/react/dist/csr/Toolbox';
import { ToothIcon } from '@phosphor-icons/react/dist/csr/Tooth';
import { TrainIcon } from '@phosphor-icons/react/dist/csr/Train';
import { TrainRegionalIcon } from '@phosphor-icons/react/dist/csr/TrainRegional';
import { TrayArrowDownIcon } from '@phosphor-icons/react/dist/csr/TrayArrowDown';
import { TreeIcon } from '@phosphor-icons/react/dist/csr/Tree';
import { TrendUpIcon } from '@phosphor-icons/react/dist/csr/TrendUp';
import { TrophyIcon } from '@phosphor-icons/react/dist/csr/Trophy';
import { TruckIcon } from '@phosphor-icons/react/dist/csr/Truck';
import { UmbrellaIcon } from '@phosphor-icons/react/dist/csr/Umbrella';
import { UserCircleIcon } from '@phosphor-icons/react/dist/csr/UserCircle';
import { UsersIcon } from '@phosphor-icons/react/dist/csr/Users';
import { UsersThreeIcon } from '@phosphor-icons/react/dist/csr/UsersThree';
import { VaultIcon } from '@phosphor-icons/react/dist/csr/Vault';
import { WalletIcon } from '@phosphor-icons/react/dist/csr/Wallet';
import { WarningIcon } from '@phosphor-icons/react/dist/csr/Warning';
import { WashingMachineIcon } from '@phosphor-icons/react/dist/csr/WashingMachine';
import { WifiHighIcon } from '@phosphor-icons/react/dist/csr/WifiHigh';
import { WineIcon } from '@phosphor-icons/react/dist/csr/Wine';
import { WrenchIcon } from '@phosphor-icons/react/dist/csr/Wrench';
import type { ComponentType } from 'react';
import { AutoRickshaw } from './custom/AutoRickshaw';
import { Badminton } from './custom/Badminton';
import { TollGate } from './custom/TollGate';
import { UserSparkle } from './custom/UserSparkle';
import { WeddingRing } from './custom/WeddingRing';

export type CategoryIconComponent = Icon | ComponentType<IconProps>;

export const ICONS: Record<string, CategoryIconComponent> = {
  airplane: AirplaneIcon,
  'airplane-tilt': AirplaneTiltIcon,
  'app-window': AppWindowIcon,
  armchair: ArmchairIcon,
  'arrow-u-up-left': ArrowUUpLeftIcon,
  'arrows-left-right': ArrowsLeftRightIcon,
  baby: BabyIcon,
  backpack: BackpackIcon,
  'bag-simple': BagSimpleIcon,
  bank: BankIcon,
  barbell: BarbellIcon,
  basket: BasketIcon,
  basketball: BasketballIcon,
  bed: BedIcon,
  'beer-stein': BeerSteinIcon,
  bell: BellIcon,
  bicycle: BicycleIcon,
  boat: BoatIcon,
  bone: BoneIcon,
  'book-open': BookOpenIcon,
  'book-open-text': BookOpenTextIcon,
  books: BooksIcon,
  'bowl-food': BowlFoodIcon,
  'bowling-ball': BowlingBallIcon,
  bread: BreadIcon,
  briefcase: BriefcaseIcon,
  broom: BroomIcon,
  bug: BugIcon,
  buildings: BuildingsIcon,
  bus: BusIcon,
  cake: CakeIcon,
  'calendar-check': CalendarCheckIcon,
  camera: CameraIcon,
  car: CarIcon,
  carrot: CarrotIcon,
  cat: CatIcon,
  certificate: CertificateIcon,
  'chalkboard-teacher': ChalkboardTeacherIcon,
  'chart-line-up': ChartLineUpIcon,
  'chats-circle': ChatsCircleIcon,
  cigarette: CigaretteIcon,
  'circle-dashed': CircleDashedIcon,
  cloud: CloudIcon,
  coffee: CoffeeIcon,
  coin: CoinIcon,
  coins: CoinsIcon,
  compass: CompassIcon,
  confetti: ConfettiIcon,
  cookie: CookieIcon,
  'cooking-pot': CookingPotIcon,
  'credit-card': CreditCardIcon,
  cricket: CricketIcon,
  crown: CrownIcon,
  'currency-btc': CurrencyBtcIcon,
  'currency-inr': CurrencyInrIcon,
  'desktop-tower': DesktopTowerIcon,
  'device-mobile': DeviceMobileIcon,
  diamond: DiamondIcon,
  dog: DogIcon,
  'dots-three': DotsThreeIcon,
  drop: DropIcon,
  egg: EggIcon,
  'eye-slash': EyeSlashIcon,
  eyeglasses: EyeglassesIcon,
  'film-slate': FilmSlateIcon,
  'film-strip': FilmStripIcon,
  'first-aid': FirstAidIcon,
  'fish-simple': FishSimpleIcon,
  flag: FlagIcon,
  flame: FlameIcon,
  flask: FlaskIcon,
  'flower-lotus': FlowerLotusIcon,
  'flower-tulip': FlowerTulipIcon,
  'fork-knife': ForkKnifeIcon,
  'game-controller': GameControllerIcon,
  garage: GarageIcon,
  'gas-pump': GasPumpIcon,
  gavel: GavelIcon,
  gift: GiftIcon,
  globe: GlobeIcon,
  'globe-hemisphere-west': GlobeHemisphereWestIcon,
  'graduation-cap': GraduationCapIcon,
  grains: GrainsIcon,
  hamburger: HamburgerIcon,
  hammer: HammerIcon,
  'hand-coins': HandCoinsIcon,
  'hand-deposit': HandDepositIcon,
  'hand-heart': HandHeartIcon,
  'handbag-simple': HandbagSimpleIcon,
  'hands-praying': HandsPrayingIcon,
  handshake: HandshakeIcon,
  headphones: HeadphonesIcon,
  heart: HeartIcon,
  'heart-straight': HeartStraightIcon,
  heartbeat: HeartbeatIcon,
  hospital: HospitalIcon,
  house: HouseIcon,
  'house-line': HouseLineIcon,
  'ice-cream': IceCreamIcon,
  'identification-card': IdentificationCardIcon,
  key: KeyIcon,
  lamp: LampIcon,
  laptop: LaptopIcon,
  leaf: LeafIcon,
  lightbulb: LightbulbIcon,
  lightning: LightningIcon,
  lock: LockIcon,
  'map-pin': MapPinIcon,
  martini: MartiniIcon,
  megaphone: MegaphoneIcon,
  'microphone-stage': MicrophoneStageIcon,
  money: MoneyIcon,
  moon: MoonIcon,
  moped: MopedIcon,
  motorcycle: MotorcycleIcon,
  mountains: MountainsIcon,
  'music-notes': MusicNotesIcon,
  needle: NeedleIcon,
  newspaper: NewspaperIcon,
  orange: OrangeIcon,
  'orange-slice': OrangeSliceIcon,
  package: PackageIcon,
  palette: PaletteIcon,
  paperclip: PaperclipIcon,
  park: ParkIcon,
  'paw-print': PawPrintIcon,
  percent: PercentIcon,
  'person-simple-hike': PersonSimpleHikeIcon,
  'person-simple-swim': PersonSimpleSwimIcon,
  'person-simple-tai-chi': PersonSimpleTaiChiIcon,
  'piggy-bank': PiggyBankIcon,
  pill: PillIcon,
  'pipe-wrench': PipeWrenchIcon,
  pizza: PizzaIcon,
  plant: PlantIcon,
  play: PlayIcon,
  'play-circle': PlayCircleIcon,
  plug: PlugIcon,
  popcorn: PopcornIcon,
  printer: PrinterIcon,
  'puzzle-piece': PuzzlePieceIcon,
  question: QuestionIcon,
  receipt: ReceiptIcon,
  repeat: RepeatIcon,
  'road-horizon': RoadHorizonIcon,
  robot: RobotIcon,
  'rocket-launch': RocketLaunchIcon,
  scissors: ScissorsIcon,
  'seal-check': SealCheckIcon,
  'shield-check': ShieldCheckIcon,
  'shopping-bag': ShoppingBagIcon,
  'shopping-cart': ShoppingCartIcon,
  sneaker: SneakerIcon,
  'soccer-ball': SoccerBallIcon,
  sparkle: SparkleIcon,
  stamp: StampIcon,
  star: StarIcon,
  stethoscope: StethoscopeIcon,
  storefront: StorefrontIcon,
  student: StudentIcon,
  subway: SubwayIcon,
  sun: SunIcon,
  syringe: SyringeIcon,
  't-shirt': TShirtIcon,
  tag: TagIcon,
  taxi: TaxiIcon,
  'television-simple': TelevisionSimpleIcon,
  tent: TentIcon,
  ticket: TicketIcon,
  'toilet-paper': ToiletPaperIcon,
  toolbox: ToolboxIcon,
  tooth: ToothIcon,
  train: TrainIcon,
  'train-regional': TrainRegionalIcon,
  'tray-arrow-down': TrayArrowDownIcon,
  tree: TreeIcon,
  'trend-up': TrendUpIcon,
  trophy: TrophyIcon,
  truck: TruckIcon,
  umbrella: UmbrellaIcon,
  'user-circle': UserCircleIcon,
  users: UsersIcon,
  'users-three': UsersThreeIcon,
  vault: VaultIcon,
  wallet: WalletIcon,
  warning: WarningIcon,
  'washing-machine': WashingMachineIcon,
  'wifi-high': WifiHighIcon,
  wine: WineIcon,
  wrench: WrenchIcon,
  'auto-rickshaw': AutoRickshaw,
  badminton: Badminton,
  'toll-gate': TollGate,
  'user-sparkle': UserSparkle,
  'wedding-ring': WeddingRing,
};

/** Shown for a key that is not in ICONS, so a typo or a retired icon never renders blank. */
export const FALLBACK_ICON: CategoryIconComponent = TagIcon;
