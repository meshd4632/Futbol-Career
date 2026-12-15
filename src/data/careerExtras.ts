export type ShopCategory = 'STAFF_GEAR' | 'LUXURY' | 'CARS' | 'HOUSES';

export interface PersonalShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  cost: number;
  weeklyUpkeep: number;
  description: string;
  staminaBonus?: number; // extra weekly stamina recovery
  xpMultBonus?: number; // e.g. 0.15 = +15% training XP
  drillRollBonus?: number; // e.g. 0.04 = +4% drill roll
  weeklyPopBonus?: number; // extra weekly fan popularity
  weeklyMoraleBonus?: number; // extra weekly morale
  instantTrustBonus?: number; // one-time trust boost on purchase
  instantMoraleBonus?: number; // one-time morale boost on purchase
}

export const PERSONAL_SHOP_ITEMS: PersonalShopItem[] = [
  {
    id: 'custom_cleats',
    name: 'Pro Cleats & Compression Kit',
    category: 'STAFF_GEAR',
    cost: 5000,
    weeklyUpkeep: 0,
    description: 'Custom-molded boots and recovery sleeves to reduce matchday fatigue.',
    staminaBonus: 3,
  },
  {
    id: 'private_chef',
    name: 'Private Chef & Nutritionist',
    category: 'STAFF_GEAR',
    cost: 25000,
    weeklyUpkeep: 5000,
    description: 'Tailored meal plans that speed up recovery and keep morale high.',
    staminaBonus: 5,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'skills_coach',
    name: 'Private Skills Coach',
    category: 'STAFF_GEAR',
    cost: 75000,
    weeklyUpkeep: 2500,
    description: 'Extra 1-on-1 sessions that boost XP earned from weekly training.',
    xpMultBonus: 0.15,
  },
  {
    id: 'video_analyst',
    name: 'Tactical Video Analyst',
    category: 'STAFF_GEAR',
    cost: 125000,
    weeklyUpkeep: 2500,
    description: 'Breaks down opposition tendencies, improving training grades and XP.',
    xpMultBonus: 0.1,
    drillRollBonus: 0.05,
  },
  {
    id: 'sports_psychologist',
    name: 'Sports Psychologist',
    category: 'STAFF_GEAR',
    cost: 150000,
    weeklyUpkeep: 2500,
    description: 'Sharpens match focus, consistency in drills, and mental resilience.',
    xpMultBonus: 0.10,
    drillRollBonus: 0.05,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'cryo_suite',
    name: 'Home Cryo & Rehab Suite',
    category: 'STAFF_GEAR',
    cost: 250000,
    weeklyUpkeep: 2500,
    description: 'Elite recovery chamber at home for rapid stamina restoration.',
    staminaBonus: 10,
  },
  {
    id: 'branding_manager',
    name: 'Personal Branding Manager',
    category: 'STAFF_GEAR',
    cost: 50000,
    weeklyUpkeep: 2500,
    description: 'Handles interviews, social presence, and fan engagement.',
    weeklyPopBonus: 1,
    instantMoraleBonus: 1,
  },
  {
    id: 'pr_agency',
    name: 'PR & Media Team',
    category: 'STAFF_GEAR',
    cost: 250000,
    weeklyUpkeep: 5000,
    description: 'Builds your global brand and keeps fan popularity climbing every week.',
    weeklyPopBonus: 1,
  },
  {
    id: 'youth_foundation',
    name: 'Community Youth Foundation',
    category: 'STAFF_GEAR',
    cost: 2500000,
    weeklyUpkeep: 2500,
    description: 'Invest in local academies—beloved by fans and respected by managers.',
    weeklyPopBonus: 5,
    instantTrustBonus: 5,
    instantMoraleBonus: 5,
  },
];

export const CAR_ITEMS: PersonalShopItem[] = [
  {
    id: 'car_daily_sedan',
    name: 'Reliable Daily Sedan',
    category: 'CARS',
    cost: 25000,
    weeklyUpkeep: 100,
    description: 'Dependable daily commuter to get to training on time.',
    instantMoraleBonus: 1,
  },
  {
    id: 'car_hot_hatch',
    name: 'Sporty Compact Hatchback',
    category: 'CARS',
    cost: 50000,
    weeklyUpkeep: 250,
    description: 'Agile city ride with a bit of flair.',
    instantMoraleBonus: 1,
  },
  {
    id: 'car_exec_suv',
    name: 'Executive Luxury SUV',
    category: 'CARS',
    cost: 75000,
    weeklyUpkeep: 750,
    description: 'Spacious comfort and tinted windows for post-match departures.',
    weeklyPopBonus: 1,
    instantMoraleBonus: 1,
  },
  {
    id: 'car_electric_performance',
    name: 'Electric Performance Sedan',
    category: 'CARS',
    cost: 100000,
    weeklyUpkeep: 1000,
    description: 'Whisper-quiet instant torque with sleek modern tech.',
    weeklyPopBonus: 1,
    instantMoraleBonus: 3,
  },
  {
    id: 'car_grand_tourer',
    name: 'Grand Tourer Coupe',
    category: 'CARS',
    cost: 125000,
    weeklyUpkeep: 1500,
    description: 'Sleek V8 coupe that turns heads outside the stadium.',
    weeklyPopBonus: 1,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'car_supercar',
    name: 'Track-Spec Supercar',
    category: 'CARS',
    cost: 250000,
    weeklyUpkeep: 2500,
    description: 'Carbon-fiber supercar built for superstar arrivals.',
    weeklyPopBonus: 1,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'car_exotic_convertible',
    name: 'Exotic V12 Spyder',
    category: 'CARS',
    cost: 500000,
    weeklyUpkeep: 5000,
    description: 'Open-top Italian V12 built for sunny coastal drives.',
    weeklyPopBonus: 3,
    weeklyMoraleBonus: 3,
  },
  {
    id: 'car_hypercar',
    name: 'Limited-Edition Hypercar',
    category: 'CARS',
    cost: 1000000,
    weeklyUpkeep: 7500,
    description: 'One of 50 in the world—instant viral clips every time you park.',
    weeklyPopBonus: 5,
    weeklyMoraleBonus: 3,
  },
  {
    id: 'car_collector_hypercar',
    name: 'Bespoke Collector Hypercar',
    category: 'CARS',
    cost: 5000000,
    weeklyUpkeep: 10000,
    description: 'Custom-commissioned automotive art for global icons.',
    weeklyPopBonus: 5,
    weeklyMoraleBonus: 3,
  },
];

export const HOUSE_ITEMS: PersonalShopItem[] = [
  {
    id: 'house_studio',
    name: 'Starter Studio Apartment',
    category: 'HOUSES',
    cost: 75000,
    weeklyUpkeep: 500,
    description: 'Cozy apartment close to the club training ground.',
    weeklyMoraleBonus: 1,
  },
  {
    id: 'house_city_loft',
    name: 'Modern City Loft',
    category: 'HOUSES',
    cost: 250000,
    weeklyUpkeep: 1000,
    description: 'Skyline views and a dedicated recovery space.',
    weeklyPopBonus: 1,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'house_suburban',
    name: 'Suburban Villa',
    category: 'HOUSES',
    cost: 500000,
    weeklyUpkeep: 2500,
    description: 'Quiet neighborhood with a backyard pitch and home gym.',
    staminaBonus: 1,
    weeklyPopBonus: 1,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'waterfront_villa',
    name: 'Waterfront Villa',
    category: 'HOUSES',
    cost: 1250000,
    weeklyUpkeep: 5000,
    description: 'A premier residence that elevates both lifestyle morale and star status.',
    staminaBonus: 3,
    weeklyPopBonus: 3,
    weeklyMoraleBonus: 3,
  },
  {
    id: 'house_glass_mansion',
    name: 'Hillside Glass Mansion',
    category: 'HOUSES',
    cost: 2500000,
    weeklyUpkeep: 10000,
    description: 'Infinity pool, private spa, and paparazzi-proof gates.',
    staminaBonus: 5,
    weeklyPopBonus: 3,
    weeklyMoraleBonus: 3,
  },
  {
    id: 'house_mega_estate',
    name: 'Private Mega-Estate',
    category: 'HOUSES',
    cost: 7500000,
    weeklyUpkeep: 25000,
    description: 'Full-sized indoor pitch, helipad, and resort-grade recovery wing.',
    staminaBonus: 10,
    weeklyPopBonus: 5,
    weeklyMoraleBonus: 5,
  },
];

export const LUXURY_ITEMS: PersonalShopItem[] = [
  {
    id: 'lux_rolex',
    name: 'Platinum Rolex Daytona',
    category: 'LUXURY',
    cost: 75000,
    weeklyUpkeep: 500,
    description: 'Iconic Swiss timepiece worn by the world’s top footballers.',
    weeklyPopBonus: 1,
    weeklyMoraleBonus: 1,
  },
  {
    id: 'lux_diamond_chain',
    name: 'Full VVS Diamond Chain Set',
    category: 'LUXURY',
    cost: 350000,
    weeklyUpkeep: 1500,
    description: 'Custom-iced diamond chains and bracelet turning heads on arrival.',
    weeklyPopBonus: 2,
    weeklyMoraleBonus: 2,
  },
  {
    id: 'lux_art_collection',
    name: 'Fine Art & Rare Watch Vault',
    category: 'LUXURY',
    cost: 1800000,
    weeklyUpkeep: 5000,
    description: 'Museum-grade art and collector watches elevating your global prestige.',
    weeklyPopBonus: 3,
    weeklyMoraleBonus: 2,
    instantTrustBonus: 3,
  },
  {
    id: 'lux_superyacht',
    name: 'Mediterranean Superyacht',
    category: 'LUXURY',
    cost: 6500000,
    weeklyUpkeep: 25000,
    description: '160-foot private yacht with onboard gym, spa, and crew.',
    staminaBonus: 5,
    weeklyPopBonus: 4,
    weeklyMoraleBonus: 4,
  },
  {
    id: 'lux_private_jet',
    name: 'Long-Range Private Jet',
    category: 'LUXURY',
    cost: 14000000,
    weeklyUpkeep: 45000,
    description: 'Fly directly from international duty to matchday with zero travel fatigue.',
    staminaBonus: 8,
    weeklyPopBonus: 6,
    weeklyMoraleBonus: 5,
  },
  {
    id: 'lux_private_island',
    name: 'Private Tropical Island',
    category: 'LUXURY',
    cost: 25000000,
    weeklyUpkeep: 75000,
    description: 'Your own private island retreat with resort villas and training pitch.',
    staminaBonus: 12,
    weeklyPopBonus: 8,
    weeklyMoraleBonus: 8,
  },
];

export const ALL_SHOP_ITEMS: PersonalShopItem[] = [
  ...PERSONAL_SHOP_ITEMS,
  ...LUXURY_ITEMS,
  ...CAR_ITEMS,
  ...HOUSE_ITEMS,
];

export interface StockDefinition {
  ticker: string;
  name: string;
  sector: string;
  basePrice: number;
  volatility: number; // max weekly % swing
  drift: number; // slight weekly upward bias
}

export const STOCK_LIST: StockDefinition[] = [
  { ticker: 'EURO', name: 'EuroStadium REIT', sector: 'Real Estate', basePrice: 110, volatility: 0.04, drift: 0.004 },
  { ticker: 'APEX', name: 'Apex Athletics', sector: 'Sportswear', basePrice: 45, volatility: 0.06, drift: 0.005 },
  { ticker: 'VOLT', name: 'Volt Energy Corp', sector: 'Beverages', basePrice: 82, volatility: 0.08, drift: 0.006 },
  { ticker: 'STRD', name: 'Stride Tech', sector: 'Wearables', basePrice: 140, volatility: 0.11, drift: 0.007 },
  { ticker: 'AURE', name: 'Aureus Luxury', sector: 'Luxury', basePrice: 310, volatility: 0.09, drift: 0.006 },
  { ticker: 'NOVA', name: 'Nova AI Labs', sector: 'Tech', basePrice: 220, volatility: 0.15, drift: 0.009 },
];

export function getInitialStockPrices(): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const s of STOCK_LIST) {
    prices[s.ticker] = s.basePrice;
  }
  return prices;
}

export function getOwnedShopTotals(ownedIds: string[] = []) {
  const ownedSet = new Set(ownedIds);
  let weeklyUpkeep = 0;
  let staminaBonus = 0;
  let xpMultBonus = 0;
  let drillRollBonus = 0;
  let weeklyPopBonus = 0;
  let weeklyMoraleBonus = 0;

  for (const item of ALL_SHOP_ITEMS) {
    if (!ownedSet.has(item.id)) continue;
    weeklyUpkeep += item.weeklyUpkeep;
    staminaBonus += item.staminaBonus ?? 0;
    xpMultBonus += item.xpMultBonus ?? 0;
    drillRollBonus += item.drillRollBonus ?? 0;
    weeklyPopBonus += item.weeklyPopBonus ?? 0;
    weeklyMoraleBonus += item.weeklyMoraleBonus ?? 0;
  }

  return {
    weeklyUpkeep,
    staminaBonus,
    xpMultBonus,
    drillRollBonus,
    weeklyPopBonus,
    weeklyMoraleBonus,
  };
}

export interface LegacyLegend {
  name: string;
  nationality: string;
  era: string;
  peakOvr: number;
  goals: number;
  assists: number;
  apps: number;
  trophies: number;
  awards: number;
}

export const ALL_TIME_LEGENDS: LegacyLegend[] = [
  { name: 'Lionel Messi', nationality: 'Argentina', era: '2004–Present', peakOvr: 94, goals: 850, assists: 380, apps: 1080, trophies: 45, awards: 14 },
  { name: 'Cristiano Ronaldo', nationality: 'Portugal', era: '2002–Present', peakOvr: 94, goals: 920, assists: 255, apps: 1250, trophies: 35, awards: 9 },
  { name: 'Pelé', nationality: 'Brazil', era: '1956–1977', peakOvr: 95, goals: 762, assists: 300, apps: 815, trophies: 29, awards: 7 },
  { name: 'Robert Lewandowski', nationality: 'Poland', era: '2006–Present', peakOvr: 92, goals: 680, assists: 180, apps: 950, trophies: 28, awards: 4 },
  { name: 'Gerd Müller', nationality: 'Germany', era: '1963–1981', peakOvr: 93, goals: 735, assists: 105, apps: 793, trophies: 19, awards: 5 },
  { name: 'Alfredo Di Stéfano', nationality: 'Argentina / Spain', era: '1945–1966', peakOvr: 94, goals: 514, assists: 160, apps: 706, trophies: 24, awards: 4 },
  { name: 'Karim Benzema', nationality: 'France', era: '2004–Present', peakOvr: 91, goals: 480, assists: 210, apps: 930, trophies: 34, awards: 2 },
  { name: 'Johan Cruyff', nationality: 'Netherlands', era: '1964–1984', peakOvr: 94, goals: 405, assists: 290, apps: 710, trophies: 22, awards: 5 },
  { name: 'Thierry Henry', nationality: 'France', era: '1994–2014', peakOvr: 92, goals: 411, assists: 200, apps: 917, trophies: 20, awards: 3 },
  { name: 'Luka Modrić', nationality: 'Croatia', era: '2003–Present', peakOvr: 91, goals: 130, assists: 220, apps: 1020, trophies: 32, awards: 2 },
  { name: 'Andrés Iniesta', nationality: 'Spain', era: '2002–2024', peakOvr: 91, goals: 105, assists: 195, apps: 960, trophies: 37, awards: 1 },
  { name: 'Xavi Hernández', nationality: 'Spain', era: '1998–2019', peakOvr: 91, goals: 112, assists: 240, apps: 1005, trophies: 33, awards: 1 },
  { name: 'Ronaldo Nazário', nationality: 'Brazil', era: '1993–2011', peakOvr: 94, goals: 414, assists: 110, apps: 616, trophies: 18, awards: 4 },
  { name: 'Marco van Basten', nationality: 'Netherlands', era: '1981–1995', peakOvr: 93, goals: 301, assists: 95, apps: 431, trophies: 17, awards: 5 },
  { name: 'Michel Platini', nationality: 'France', era: '1972–1987', peakOvr: 93, goals: 354, assists: 145, apps: 655, trophies: 12, awards: 5 },
  { name: 'Diego Maradona', nationality: 'Argentina', era: '1976–1997', peakOvr: 95, goals: 345, assists: 230, apps: 680, trophies: 12, awards: 4 },
  { name: 'Zinedine Zidane', nationality: 'France', era: '1989–2006', peakOvr: 93, goals: 156, assists: 210, apps: 789, trophies: 15, awards: 4 },
  { name: 'Ronaldinho', nationality: 'Brazil', era: '1998–2015', peakOvr: 92, goals: 290, assists: 215, apps: 750, trophies: 14, awards: 3 },
  { name: 'Franz Beckenbauer', nationality: 'Germany', era: '1964–1983', peakOvr: 94, goals: 112, assists: 95, apps: 840, trophies: 19, awards: 3 },
  { name: 'Paolo Maldini', nationality: 'Italy', era: '1985–2009', peakOvr: 93, goals: 40, assists: 45, apps: 1028, trophies: 26, awards: 1 },
  { name: 'Manuel Neuer', nationality: 'Germany', era: '2005–Present', peakOvr: 91, goals: 0, assists: 5, apps: 920, trophies: 30, awards: 2 },
  { name: 'Gianluigi Buffon', nationality: 'Italy', era: '1995–2023', peakOvr: 91, goals: 0, assists: 0, apps: 1151, trophies: 28, awards: 1 },
  { name: 'Kevin De Bruyne', nationality: 'Belgium', era: '2008–Present', peakOvr: 91, goals: 165, assists: 295, apps: 760, trophies: 19, awards: 2 },
  { name: 'Kylian Mbappé', nationality: 'France', era: '2015–Present', peakOvr: 92, goals: 360, assists: 165, apps: 500, trophies: 20, awards: 3 },
  { name: 'Ferenc Puskás', nationality: 'Hungary', era: '1943–1966', peakOvr: 94, goals: 724, assists: 190, apps: 718, trophies: 17, awards: 4 },
  { name: 'Eusébio', nationality: 'Portugal', era: '1957–1979', peakOvr: 93, goals: 623, assists: 150, apps: 639, trophies: 18, awards: 3 },
  { name: 'George Best', nationality: 'Northern Ireland', era: '1963–1984', peakOvr: 93, goals: 256, assists: 165, apps: 705, trophies: 7, awards: 2 },
  { name: 'Bobby Charlton', nationality: 'England', era: '1956–1976', peakOvr: 92, goals: 309, assists: 140, apps: 882, trophies: 10, awards: 2 },
  { name: 'Bobby Moore', nationality: 'England', era: '1958–1978', peakOvr: 92, goals: 29, assists: 50, apps: 896, trophies: 5, awards: 1 },
  { name: 'Lev Yashin', nationality: 'Russia', era: '1950–1970', peakOvr: 94, goals: 0, assists: 0, apps: 416, trophies: 12, awards: 3 },
  { name: 'Garrincha', nationality: 'Brazil', era: '1953–1972', peakOvr: 93, goals: 245, assists: 220, apps: 650, trophies: 11, awards: 2 },
  { name: 'Zico', nationality: 'Brazil', era: '1971–1994', peakOvr: 93, goals: 525, assists: 245, apps: 770, trophies: 17, awards: 2 },
  { name: 'Sócrates', nationality: 'Brazil', era: '1974–1989', peakOvr: 91, goals: 258, assists: 195, apps: 650, trophies: 7, awards: 1 },
  { name: 'Romário', nationality: 'Brazil', era: '1985–2009', peakOvr: 93, goals: 755, assists: 130, apps: 963, trophies: 18, awards: 3 },
  { name: 'Rivaldo', nationality: 'Brazil', era: '1991–2015', peakOvr: 92, goals: 437, assists: 180, apps: 938, trophies: 16, awards: 2 },
  { name: 'Kaká', nationality: 'Brazil', era: '2001–2017', peakOvr: 92, goals: 237, assists: 190, apps: 751, trophies: 11, awards: 2 },
  { name: 'Neymar', nationality: 'Brazil', era: '2009–Present', peakOvr: 92, goals: 439, assists: 250, apps: 720, trophies: 29, awards: 2 },
  { name: 'Cafu', nationality: 'Brazil', era: '1989–2008', peakOvr: 90, goals: 64, assists: 145, apps: 840, trophies: 22, awards: 1 },
  { name: 'Roberto Carlos', nationality: 'Brazil', era: '1991–2015', peakOvr: 91, goals: 113, assists: 170, apps: 1090, trophies: 22, awards: 1 },
  { name: 'Dani Alves', nationality: 'Brazil', era: '2001–2023', peakOvr: 90, goals: 75, assists: 220, apps: 1030, trophies: 43, awards: 1 },
  { name: 'Franco Baresi', nationality: 'Italy', era: '1977–1997', peakOvr: 93, goals: 33, assists: 35, apps: 800, trophies: 19, awards: 2 },
  { name: 'Alessandro Nesta', nationality: 'Italy', era: '1993–2014', peakOvr: 92, goals: 17, assists: 25, apps: 730, trophies: 18, awards: 1 },
  { name: 'Fabio Cannavaro', nationality: 'Italy', era: '1992–2011', peakOvr: 91, goals: 23, assists: 20, apps: 825, trophies: 11, awards: 2 },
  { name: 'Andrea Pirlo', nationality: 'Italy', era: '1995–2017', peakOvr: 91, goals: 86, assists: 190, apps: 872, trophies: 19, awards: 2 },
  { name: 'Francesco Totti', nationality: 'Italy', era: '1993–2017', peakOvr: 91, goals: 316, assists: 210, apps: 844, trophies: 6, awards: 2 },
  { name: 'Alessandro Del Piero', nationality: 'Italy', era: '1991–2014', peakOvr: 91, goals: 346, assists: 165, apps: 868, trophies: 17, awards: 1 },
  { name: 'Roberto Baggio', nationality: 'Italy', era: '1982–2004', peakOvr: 92, goals: 318, assists: 175, apps: 700, trophies: 5, awards: 2 },
  { name: 'Giuseppe Meazza', nationality: 'Italy', era: '1927–1947', peakOvr: 92, goals: 338, assists: 95, apps: 507, trophies: 8, awards: 2 },
  { name: 'Dino Zoff', nationality: 'Italy', era: '1961–1983', peakOvr: 91, goals: 0, assists: 0, apps: 825, trophies: 11, awards: 1 },
  { name: 'Iker Casillas', nationality: 'Spain', era: '1999–2020', peakOvr: 91, goals: 0, assists: 2, apps: 1048, trophies: 27, awards: 2 },
  { name: 'Sergio Ramos', nationality: 'Spain', era: '2004–Present', peakOvr: 91, goals: 140, assists: 48, apps: 995, trophies: 29, awards: 2 },
  { name: 'Carles Puyol', nationality: 'Spain', era: '1999–2014', peakOvr: 90, goals: 24, assists: 22, apps: 785, trophies: 24, awards: 1 },
  { name: 'Sergio Busquets', nationality: 'Spain', era: '2008–Present', peakOvr: 90, goals: 21, assists: 65, apps: 925, trophies: 36, awards: 1 },
  { name: 'David Villa', nationality: 'Spain', era: '2000–2020', peakOvr: 90, goals: 426, assists: 105, apps: 836, trophies: 15, awards: 2 },
  { name: 'Raúl González', nationality: 'Spain', era: '1994–2015', peakOvr: 91, goals: 432, assists: 145, apps: 1034, trophies: 23, awards: 2 },
  { name: 'Luís Figo', nationality: 'Portugal', era: '1989–2009', peakOvr: 91, goals: 158, assists: 220, apps: 920, trophies: 22, awards: 2 },
  { name: 'Lothar Matthäus', nationality: 'Germany', era: '1979–2000', peakOvr: 93, goals: 227, assists: 145, apps: 935, trophies: 19, awards: 3 },
  { name: 'Karl-Heinz Rummenigge', nationality: 'Germany', era: '1974–1989', peakOvr: 92, goals: 317, assists: 110, apps: 685, trophies: 10, awards: 3 },
  { name: 'Philipp Lahm', nationality: 'Germany', era: '2002–2017', peakOvr: 90, goals: 22, assists: 95, apps: 765, trophies: 22, awards: 1 },
  { name: 'Thomas Müller', nationality: 'Germany', era: '2008–Present', peakOvr: 89, goals: 290, assists: 275, apps: 860, trophies: 34, awards: 2 },
  { name: 'Toni Kroos', nationality: 'Germany', era: '2007–2024', peakOvr: 90, goals: 79, assists: 195, apps: 830, trophies: 34, awards: 1 },
  { name: 'Miroslav Klose', nationality: 'Germany', era: '1998–2016', peakOvr: 89, goals: 316, assists: 115, apps: 795, trophies: 11, awards: 2 },
  { name: 'Oliver Kahn', nationality: 'Germany', era: '1987–2008', peakOvr: 91, goals: 0, assists: 1, apps: 866, trophies: 24, awards: 2 },
  { name: 'Bastian Schweinsteiger', nationality: 'Germany', era: '2002–2019', peakOvr: 89, goals: 95, assists: 120, apps: 790, trophies: 25, awards: 1 },
  { name: 'Ruud Gullit', nationality: 'Netherlands', era: '1979–1998', peakOvr: 92, goals: 235, assists: 140, apps: 650, trophies: 17, awards: 2 },
  { name: 'Frank Rijkaard', nationality: 'Netherlands', era: '1980–1995', peakOvr: 91, goals: 114, assists: 85, apps: 645, trophies: 20, awards: 1 },
  { name: 'Dennis Bergkamp', nationality: 'Netherlands', era: '1986–2006', peakOvr: 91, goals: 274, assists: 175, apps: 740, trophies: 14, awards: 2 },
  { name: 'Clarence Seedorf', nationality: 'Netherlands', era: '1992–2014', peakOvr: 90, goals: 141, assists: 135, apps: 878, trophies: 21, awards: 1 },
  { name: 'Arjen Robben', nationality: 'Netherlands', era: '2000–2021', peakOvr: 90, goals: 246, assists: 175, apps: 704, trophies: 30, awards: 1 },
  { name: 'Robin van Persie', nationality: 'Netherlands', era: '2001–2019', peakOvr: 90, goals: 322, assists: 115, apps: 695, trophies: 7, awards: 2 },
  { name: 'Virgil van Dijk', nationality: 'Netherlands', era: '2011–Present', peakOvr: 90, goals: 55, assists: 20, apps: 590, trophies: 11, awards: 2 },
  { name: 'Wayne Rooney', nationality: 'England', era: '2002–2021', peakOvr: 91, goals: 366, assists: 195, apps: 884, trophies: 17, awards: 2 },
  { name: 'Steven Gerrard', nationality: 'England', era: '1998–2016', peakOvr: 90, goals: 212, assists: 165, apps: 863, trophies: 11, awards: 1 },
  { name: 'Frank Lampard', nationality: 'England', era: '1995–2016', peakOvr: 90, goals: 303, assists: 175, apps: 1019, trophies: 14, awards: 1 },
  { name: 'Paul Scholes', nationality: 'England', era: '1993–2013', peakOvr: 90, goals: 169, assists: 105, apps: 784, trophies: 25, awards: 1 },
  { name: 'Alan Shearer', nationality: 'England', era: '1988–2006', peakOvr: 90, goals: 409, assists: 75, apps: 797, trophies: 2, awards: 3 },
  { name: 'Harry Kane', nationality: 'England', era: '2011–Present', peakOvr: 91, goals: 425, assists: 105, apps: 660, trophies: 1, awards: 4 },
  { name: 'David Beckham', nationality: 'England', era: '1992–2013', peakOvr: 89, goals: 146, assists: 245, apps: 844, trophies: 20, awards: 1 },
  { name: 'Ashley Cole', nationality: 'England', era: '1999–2019', peakOvr: 89, goals: 21, assists: 80, apps: 805, trophies: 16, awards: 1 },
  { name: 'John Terry', nationality: 'England', era: '1998–2018', peakOvr: 90, goals: 73, assists: 30, apps: 837, trophies: 17, awards: 1 },
  { name: 'Rio Ferdinand', nationality: 'England', era: '1996–2015', peakOvr: 90, goals: 16, assists: 20, apps: 765, trophies: 14, awards: 1 },
  { name: 'Kenny Dalglish', nationality: 'Scotland', era: '1969–1990', peakOvr: 91, goals: 344, assists: 185, apps: 855, trophies: 30, awards: 2 },
  { name: 'Ryan Giggs', nationality: 'Wales', era: '1990–2014', peakOvr: 90, goals: 180, assists: 265, apps: 1027, trophies: 34, awards: 1 },
  { name: 'Gareth Bale', nationality: 'Wales', era: '2006–2023', peakOvr: 90, goals: 226, assists: 155, apps: 664, trophies: 19, awards: 2 },
  { name: 'Zlatan Ibrahimović', nationality: 'Sweden', era: '1999–2023', peakOvr: 91, goals: 573, assists: 205, apps: 988, trophies: 32, awards: 3 },
  { name: 'Henrik Larsson', nationality: 'Sweden', era: '1989–2013', peakOvr: 88, goals: 471, assists: 130, apps: 874, trophies: 14, awards: 2 },
  { name: 'Michael Laudrup', nationality: 'Denmark', era: '1981–1998', peakOvr: 91, goals: 174, assists: 235, apps: 695, trophies: 13, awards: 1 },
  { name: 'Peter Schmeichel', nationality: 'Denmark', era: '1981–2003', peakOvr: 91, goals: 11, assists: 3, apps: 877, trophies: 20, awards: 2 },
  { name: 'Hristo Stoichkov', nationality: 'Bulgaria', era: '1982–2003', peakOvr: 91, goals: 318, assists: 135, apps: 685, trophies: 17, awards: 3 },
  { name: 'Pavel Nedvěd', nationality: 'Czech Republic', era: '1991–2009', peakOvr: 90, goals: 170, assists: 145, apps: 760, trophies: 10, awards: 2 },
  { name: 'Petr Čech', nationality: 'Czech Republic', era: '1999–2019', peakOvr: 90, goals: 0, assists: 1, apps: 909, trophies: 19, awards: 2 },
  { name: 'Andriy Shevchenko', nationality: 'Ukraine', era: '1994–2012', peakOvr: 91, goals: 391, assists: 95, apps: 759, trophies: 16, awards: 3 },
  { name: 'Didier Drogba', nationality: 'Ivory Coast', era: '1998–2018', peakOvr: 90, goals: 365, assists: 120, apps: 794, trophies: 17, awards: 2 },
  { name: 'Samuel Eto\'o', nationality: 'Cameroon', era: '1997–2019', peakOvr: 91, goals: 426, assists: 115, apps: 881, trophies: 20, awards: 4 },
  { name: 'George Weah', nationality: 'Liberia', era: '1985–2003', peakOvr: 91, goals: 256, assists: 85, apps: 595, trophies: 9, awards: 3 },
  { name: 'Mohamed Salah', nationality: 'Egypt', era: '2010–Present', peakOvr: 91, goals: 350, assists: 165, apps: 695, trophies: 12, awards: 4 },
  { name: 'Sadio Mané', nationality: 'Senegal', era: '2011–Present', peakOvr: 90, goals: 265, assists: 115, apps: 635, trophies: 13, awards: 2 },
  { name: 'Luis Suárez', nationality: 'Uruguay', era: '2005–Present', peakOvr: 92, goals: 580, assists: 265, apps: 985, trophies: 24, awards: 3 },
  { name: 'Gabriel Batistuta', nationality: 'Argentina', era: '1988–2005', peakOvr: 91, goals: 356, assists: 65, apps: 622, trophies: 8, awards: 2 },
  { name: 'Javier Zanetti', nationality: 'Argentina', era: '1992–2014', peakOvr: 89, goals: 31, assists: 75, apps: 1114, trophies: 16, awards: 1 },
];

export function calculateLegacyScore(stats: {
  goals: number;
  assists: number;
  apps: number;
  trophies: number;
  awards?: number;
  peakOvr: number;
}): number {
  if (stats.apps === 0 && stats.goals === 0 && stats.assists === 0 && stats.trophies === 0 && (stats.awards ?? 0) === 0) {
    return 0;
  }
  return Math.round(
    stats.goals * 2 +
      stats.assists * 1.5 +
      stats.apps * 0.5 +
      stats.trophies * 40 +
      (stats.awards ?? 0) * 55 +
      Math.max(0, stats.peakOvr - 68) * 5
  );
}

export function getLegacyTier(score: number): { label: string; color: string } {
  if (score >= 3800) return { label: 'GOAT Contender', color: 'text-amber-300' };
  if (score >= 2600) return { label: 'All-Time Great', color: 'text-emerald-300' };
  if (score >= 1600) return { label: 'World Superstar', color: 'text-sky-300' };
  if (score >= 900) return { label: 'League Icon', color: 'text-purple-300' };
  if (score >= 400) return { label: 'Club Hero', color: 'text-emerald-400' };
  if (score >= 100) return { label: 'Established Pro', color: 'text-slate-200' };
  return { label: 'Academy Prospect', color: 'text-slate-400' };
}

export interface SponsorDeal {
  id: string;
  name: string;
  tagline: string;
  minPopularity: number;
  weeklyPay: number;
  goalBonus: number;
  assistBonus: number;
}

export const SPONSOR_DEALS: SponsorDeal[] = [
  {
    id: 'local_sportswear',
    name: 'Apex Boots Co.',
    tagline: 'Entry boot deal for rising pros.',
    minPopularity: 20,
    weeklyPay: 1000,
    goalBonus: 1000,
    assistBonus: 500,
  },
  {
    id: 'pulse_audio',
    name: 'Beats Audio Gear',
    tagline: 'Matchday headphones & lifestyle audio partnership.',
    minPopularity: 30,
    weeklyPay: 2500,
    goalBonus: 1000,
    assistBonus: 1000,
  },
  {
    id: 'regional_energy',
    name: 'Volt Hydrate',
    tagline: 'Sports drink partnership with matchday bonuses.',
    minPopularity: 40,
    weeklyPay: 5000,
    goalBonus: 2500,
    assistBonus: 1000,
  },
  {
    id: 'arena_gaming',
    name: 'KickOff Gaming',
    tagline: 'Cover athlete & esports promotional campaign.',
    minPopularity: 50,
    weeklyPay: 5000,
    goalBonus: 2500,
    assistBonus: 2500,
  },
  {
    id: 'global_apparel',
    name: 'Stride Global',
    tagline: 'Signature apparel line for established stars.',
    minPopularity: 60,
    weeklyPay: 10000,
    goalBonus: 5000,
    assistBonus: 2500,
  },
  {
    id: 'skyline_air',
    name: 'Skyline Airways',
    tagline: 'International airline ambassador & travel perks.',
    minPopularity: 70,
    weeklyPay: 25000,
    goalBonus: 7500,
    assistBonus: 5000,
  },
  {
    id: 'chrono_watches',
    name: 'Chrono Geneva',
    tagline: 'Luxury timepiece endorsement for elite performers.',
    minPopularity: 80,
    weeklyPay: 50000,
    goalBonus: 5000,
    assistBonus: 5000,
  },
  {
    id: 'iconic_brand',
    name: 'Aureus Elite',
    tagline: 'World-class flagship endorsement for icons.',
    minPopularity: 90,
    weeklyPay: 100000,
    goalBonus: 10000,
    assistBonus: 5000,
  },
];

export function getActiveSponsorIds(career: {
  activeSponsorId?: string;
  activeSponsorIds?: string[];
}): string[] {
  const set = new Set<string>(career.activeSponsorIds ?? []);
  if (career.activeSponsorId) set.add(career.activeSponsorId);
  return Array.from(set);
}

const NAMED_DERBIES: [string, string, string][] = [
  ['Real Madrid', 'Barcelona', 'El Clásico'],
  ['Real Madrid', 'Atlético Madrid', 'Madrid Derby'],
  ['Arsenal', 'Tottenham', 'North London Derby'],
  ['Manchester United', 'Manchester City', 'Manchester Derby'],
  ['Liverpool', 'Everton', 'Merseyside Derby'],
  ['Liverpool', 'Manchester United', 'North West Derby'],
  ['AC Milan', 'Inter Milan', 'Derby della Madonnina'],
  ['Juventus', 'Inter Milan', "Derby d'Italia"],
  ['Bayern Munich', 'Borussia Dortmund', 'Der Klassiker'],
  ['PSG', 'Marseille', 'Le Classique'],
  ['Roma', 'Lazio', 'Derby della Capitale'],
  ['Celtic', 'Rangers', 'Old Firm Derby'],
];

const SHARED_CITY_TOKENS = [
  'London',
  'Manchester',
  'Madrid',
  'Milan',
  'Rome',
  'Turin',
  'Liverpool',
  'Munich',
  'Paris',
  'Lisbon',
  'Seville',
  'Glasgow',
  'Buenos Aires',
  'Rio',
];

export function getDerbyInfo(
  homeName: string,
  awayName: string,
  homeOvr: number,
  awayOvr: number,
  sameLeague: boolean
): { isDerby: boolean; label?: string } {
  const h = homeName.toLowerCase();
  const a = awayName.toLowerCase();

  for (const [t1, t2, label] of NAMED_DERBIES) {
    const k1 = t1.toLowerCase();
    const k2 = t2.toLowerCase();
    if ((h.includes(k1) && a.includes(k2)) || (h.includes(k2) && a.includes(k1))) {
      return { isDerby: true, label };
    }
  }

  for (const city of SHARED_CITY_TOKENS) {
    const c = city.toLowerCase();
    if (h.includes(c) && a.includes(c)) {
      return { isDerby: true, label: `${city} Derby` };
    }
  }

  if (sameLeague && homeOvr >= 80 && awayOvr >= 80 && Math.abs(homeOvr - awayOvr) <= 3) {
    return { isDerby: true, label: 'Heavyweight Rivalry Clash' };
  }

  return { isDerby: false };
}
