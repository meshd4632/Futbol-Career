import type {
  Archetype,
  BoardObjective,
  CareerMode,
  Club,
  CupCompetition,
  DetailedAttributes,
  Fixture,
  Formation,
  League,
  Player,
  PlayerAttributes,
  PlayerCareerState,
  Playstyle,
  Position,
  SquadRole,
  StandingRow,
  TacticalMentality,
  WorldState,
} from '../types/game';
import {
  calculateMarketValue,
  calculateOvr,
  calculateWeeklyWage,
  clamp,
  generateDoubleRoundRobin,
  getPositionalDepth,
  pick,
  randInt,
  shuffle,
  summarizeDetailedAttributes,
  uid,
} from '../utils/helpers';
import { generatePlayerName } from './playerNames';
import { RECOGNIZED_NATIONALITIES } from './nationalities';

export interface ClubTemplate {
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  reputation: number;
  stadium: string;
  country?: string;
}

export interface LeagueBlueprint {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2 | 3 | 4 | 5;
  repRange: [number, number];
  promotionSpots: number;
  relegationSpots: number;
  clubs: string[];
}

const PALETTE: [string, string][] = [
  ['#ef4444', '#ffffff'],
  ['#2563eb', '#ffffff'],
  ['#38bdf8', '#0f172a'],
  ['#dc2626', '#facc15'],
  ['#16a34a', '#ffffff'],
  ['#eab308', '#18181b'],
  ['#7c3aed', '#ffffff'],
  ['#881337', '#38bdf8'],
  ['#f97316', '#18181b'],
  ['#f8fafc', '#1e293b'],
];

export const LEAGUE_BLUEPRINTS: LeagueBlueprint[] = [
  // ENGLAND — 5 DIVISIONS
  {
    id: 'eng-1',
    name: 'Premier League',
    shortName: 'EPL',
    country: 'England',
    tier: 1,
    repRange: [80, 100],
    promotionSpots: 0,
    relegationSpots: 3,
    clubs: [
      'Manchester City', 'Arsenal', 'Liverpool', 'Chelsea',
      'Manchester United', 'Aston Villa', 'Tottenham Hotspur', 'Newcastle United',
      'Brighton & Hove Albion', 'Crystal Palace', 'Fulham', 'Everton',
      'AFC Bournemouth', 'Nottingham Forest', 'Brentford', 'Leeds United',
      'Sunderland', 'Coventry City', 'Ipswich Town', 'Hull City',
    ],
  },
  {
    id: 'eng-2',
    name: 'EFL Championship',
    shortName: 'EFL',
    country: 'England',
    tier: 2,
    repRange: [70, 80],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'West Ham United', 'Burnley', 'Wolverhampton Wanderers', 'Southampton',
      'Sheffield United', 'Middlesbrough', 'Norwich City', 'West Bromwich Albion',
      'Watford', 'Stoke City', 'Bristol City', 'Birmingham City',
      'Wrexham', 'Charlton Athletic', 'Lincoln City', 'Cardiff City',
      'Bolton Wanderers', 'Blackburn Rovers',
    ],
  },
  {
    id: 'eng-3',
    name: 'EFL League One',
    shortName: 'LG1',
    country: 'England',
    tier: 3,
    repRange: [65, 70],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'Leicester City', 'Oxford United', 'Sheffield Wednesday', 'Luton Town',
      'Plymouth Argyle', 'Derby County', 'Portsmouth', 'Reading',
      'Huddersfield Town', 'Blackpool', 'Wigan Athletic', 'Peterborough United',
      'Barnsley', 'Doncaster Rovers', 'Bradford City', 'AFC Wimbledon',
      'Bromley', 'MK Dons', 'Cambridge United', 'Notts County',
    ],
  },
  {
    id: 'eng-4',
    name: 'EFL League Two',
    shortName: 'LG2',
    country: 'England',
    tier: 4,
    repRange: [60, 65],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'Exeter City', 'Port Vale', 'Rotherham United', 'Northampton Town',
      'Crawley Town', 'Bristol Rovers', 'Shrewsbury Town', 'Stockport County',
      'Mansfield Town', 'Colchester United', 'Crewe Alexandra', 'Gillingham',
      'Grimsby Town', 'Salford City', 'Swindon Town', 'Barnet',
      'Oldham Athletic', 'York City', 'Rochdale',
    ],
  },
  {
    id: 'eng-5',
    name: 'National League',
    shortName: 'NL-PREM',
    country: 'England',
    tier: 5,
    repRange: [50, 60],
    promotionSpots: 3,
    relegationSpots: 0,
    clubs: [
      'Harrogate Town', 'Barrow', 'Carlisle United', 'Morecambe',
      'Forest Green Rovers', 'Southend United', 'Hartlepool United', 'Aldershot Town',
      'Dagenham & Redbridge', 'Eastleigh', 'Gateshead', 'FC Halifax Town',
      'Solihull Moors', 'Sutton United', 'Woking', 'Yeovil Town',
    ],
  },

  // SPAIN — 3 DIVISIONS
  {
    id: 'esp-1',
    name: 'La Liga',
    shortName: 'LAL',
    country: 'Spain',
    tier: 1,
    repRange: [80, 100],
    promotionSpots: 0,
    relegationSpots: 3,
    clubs: [
      'Real Madrid', 'FC Barcelona', 'Atletico Madrid', 'Athletic Club',
      'Real Sociedad', 'Sevilla FC', 'Real Betis', 'Villarreal CF',
      'Valencia CF', 'CA Osasuna', 'Celta Vigo', 'Levante UD',
      'Elche CF', 'Racing Santander', 'Deportivo La Coruna', 'Malaga CF',
    ],
  },
  {
    id: 'esp-2',
    name: 'Segunda Division',
    shortName: 'ESP2',
    country: 'Spain',
    tier: 2,
    repRange: [65, 80],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'Real Oviedo', 'Girona FC', 'RCD Mallorca', 'UD Las Palmas',
      'CD Leganes', 'Real Valladolid', 'Granada CF', 'UD Almeria',
      'Cadiz CF', 'Real Zaragoza', 'Sporting Gijon', 'SD Eibar',
      'CD Tenerife', 'Cultural Leonesa', 'AD Ceuta FC', 'SD Huesca',
    ],
  },
  {
    id: 'esp-3',
    name: 'Primera Federacion',
    shortName: 'ESP3',
    country: 'Spain',
    tier: 3,
    repRange: [50, 65],
    promotionSpots: 3,
    relegationSpots: 0,
    clubs: [
      'Real Murcia', 'Hercules CF', 'Gimnastic de Tarragona', 'Cordoba CF',
      'SD Ponferradina', 'Real Union', 'CE Sabadell', 'CD Lugo',
      'Algeciras CF', 'Recreativo de Huelva', 'CD Alcoyano', 'CF Fuenlabrada',
      'Unionistas de Salamanca', 'AD Merida', 'Albacete Balompie', 'Burgos CF',
    ],
  },

  // FRANCE — 3 DIVISIONS
  {
    id: 'fra-1',
    name: 'Ligue 1',
    shortName: 'L1',
    country: 'France',
    tier: 1,
    repRange: [80, 95],
    promotionSpots: 0,
    relegationSpots: 3,
    clubs: [
      'Paris Saint-Germain', 'Olympique de Marseille', 'AS Monaco', 'Olympique Lyonnais',
      'LOSC Lille', 'OGC Nice', 'RC Lens', 'Stade Rennais',
      'RC Strasbourg', 'Toulouse FC', 'Stade Brestois', 'AJ Auxerre',
      'FC Lorient', 'Paris FC', 'ESTAC Troyes', 'Le Mans FC',
    ],
  },
  {
    id: 'fra-2',
    name: 'Ligue 2',
    shortName: 'L2',
    country: 'France',
    tier: 2,
    repRange: [65, 80],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'FC Nantes', 'FC Metz', 'Stade de Reims', 'Montpellier HSC',
      'AS Saint-Etienne', 'Clermont Foot', 'SM Caen', 'EA Guingamp',
      'SC Bastia', 'Grenoble Foot 38', 'Amiens SC', 'Stade Lavallois',
      'Rodez AF', 'Pau FC', 'USL Dunkerque', 'AC Ajaccio',
    ],
  },
  {
    id: 'fra-3',
    name: 'Championnat National',
    shortName: 'FRA3',
    country: 'France',
    tier: 3,
    repRange: [50, 65],
    promotionSpots: 3,
    relegationSpots: 0,
    clubs: [
      'FC Sochaux', 'Valenciennes FC', 'AS Nancy', 'Dijon FCO',
      'US Orleans', 'Le Mans FC', 'Nimes Olympique', 'FC Rouen',
      'LB Chateauroux', 'FC Versailles', 'US Concarneau', 'Quevilly-Rouen',
      'FC Villefranche', 'US Boulogne', 'Bourg-en-Bresse', 'Aubagne FC',
    ],
  },

  // ITALY — 3 DIVISIONS
  {
    id: 'ita-1',
    name: 'Serie A',
    shortName: 'SERA',
    country: 'Italy',
    tier: 1,
    repRange: [80, 90],
    promotionSpots: 0,
    relegationSpots: 3,
    clubs: [
      'Inter Milan', 'AC Milan', 'Juventus', 'SSC Napoli',
      'Atalanta', 'AS Roma', 'SS Lazio', 'ACF Fiorentina',
      'Bologna FC', 'Torino FC', 'Udinese', 'Genoa CFC',
      'Parma Calcio', 'Venezia FC', 'Frosinone Calcio', 'AC Monza',
    ],
  },
  {
    id: 'ita-2',
    name: 'Serie B',
    shortName: 'SERB',
    country: 'Italy',
    tier: 2,
    repRange: [65, 80],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'US Cremonese', 'Hellas Verona', 'Pisa SC', 'Empoli FC',
      'US Sassuolo', 'Palermo FC', 'UC Sampdoria', 'Spezia Calcio',
      'SSC Bari', 'Brescia Calcio', 'Modena FC', 'US Catanzaro',
      'US Salernitana', 'Cesena FC', 'AC Reggiana', 'Mantova 1911',
    ],
  },
  {
    id: 'ita-3',
    name: 'Serie C',
    shortName: 'SERC',
    country: 'Italy',
    tier: 3,
    repRange: [50, 65],
    promotionSpots: 3,
    relegationSpots: 0,
    clubs: [
      'Calcio Padova', 'LR Vicenza', 'US Triestina', 'Ternana Calcio',
      'Pescara Calcio', 'AC Perugia', 'Ascoli Calcio', 'Benevento Calcio',
      'US Avellino', 'Catania FC', 'Calcio Foggia', 'SPAL',
      'SS Arezzo', 'Novara FC', 'FC Pro Vercelli', 'Rimini FC',
    ],
  },

  // GERMANY — 3 DIVISIONS
  {
    id: 'ger-1',
    name: '1. Bundesliga',
    shortName: 'BUN1',
    country: 'Germany',
    tier: 1,
    repRange: [80, 95],
    promotionSpots: 0,
    relegationSpots: 3,
    clubs: [
      'FC Bayern Munich', 'Bayer 04 Leverkusen', 'Borussia Dortmund', 'RB Leipzig',
      'VfB Stuttgart', 'Eintracht Frankfurt', 'SC Freiburg', 'Borussia Monchengladbach',
      'SV Werder Bremen', 'TSG Hoffenheim', '1. FSV Mainz 05', 'FC Augsburg',
      '1. FC Union Berlin', 'FC Schalke 04', 'SV Elversberg', 'SC Paderborn 07',
    ],
  },
  {
    id: 'ger-2',
    name: '2. Bundesliga',
    shortName: 'BUN2',
    country: 'Germany',
    tier: 2,
    repRange: [65, 80],
    promotionSpots: 3,
    relegationSpots: 3,
    clubs: [
      'VfL Wolfsburg', '1. FC Heidenheim', 'FC St. Pauli', '1. FC Koln',
      'Hamburger SV', 'VfL Bochum', 'Holstein Kiel', 'Hertha BSC',
      'Fortuna Dusseldorf', 'Hannover 96', 'Karlsruher SC', '1. FC Nurnberg',
      '1. FC Kaiserslautern', '1. FC Magdeburg', 'Dynamo Dresden', 'Arminia Bielefeld',
    ],
  },
  {
    id: 'ger-3',
    name: '3. Liga',
    shortName: 'BUN3',
    country: 'Germany',
    tier: 3,
    repRange: [50, 65],
    promotionSpots: 3,
    relegationSpots: 0,
    clubs: [
      'SSV Ulm 1846', 'Preussen Munster', 'TSV 1860 Munich', 'Hansa Rostock',
      'Rot-Weiss Essen', '1. FC Saarbrucken', 'FC Ingolstadt 04', 'VfL Osnabruck',
      'SV Waldhof Mannheim', 'SV Wehen Wiesbaden', 'FC Erzgebirge Aue', 'Energie Cottbus',
      'Alemannia Aachen', 'FC Viktoria Koln', 'SpVgg Unterhaching', 'SV Sandhausen',
    ],
  },

  // USA — MLS
  {
    id: 'usa-1',
    name: 'Major League Soccer',
    shortName: 'MLS',
    country: 'USA',
    tier: 1,
    repRange: [65, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Inter Miami CF', 'LAFC', 'Columbus Crew', 'FC Cincinnati',
      'LA Galaxy', 'Seattle Sounders FC', 'Atlanta United FC', 'Philadelphia Union',
      'New York City FC', 'New York Red Bulls', 'Orlando City SC', 'Toronto FC',
      'Charlotte FC', 'Nashville SC', 'Houston Dynamo FC', 'Portland Timbers',
    ],
  },

  // OTHER MAIN NATIONS (1 LEAGUE EACH)
  {
    id: 'ned-1',
    name: 'Eredivisie',
    shortName: 'ERE',
    country: 'Netherlands',
    tier: 1,
    repRange: [65, 85],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'AFC Ajax', 'PSV Eindhoven', 'Feyenoord', 'AZ Alkmaar',
      'FC Twente', 'FC Utrecht', 'Vitesse', 'FC Groningen',
      'SC Heerenveen', 'NEC Nijmegen', 'Sparta Rotterdam', 'Go Ahead Eagles',
      'Willem II', 'NAC Breda', 'PEC Zwolle', 'Fortuna Sittard',
    ],
  },
  {
    id: 'por-1',
    name: 'Primeira Liga',
    shortName: 'POR',
    country: 'Portugal',
    tier: 1,
    repRange: [65, 85],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'SL Benfica', 'Sporting CP', 'FC Porto', 'SC Braga',
      'Vitoria SC', 'FC Famalicao', 'Boavista FC', 'Gil Vicente FC',
      'Rio Ave FC', 'GD Estoril Praia', 'Moreirense FC', 'FC Arouca',
      'SC Farense', 'CD Santa Clara', 'Casa Pia AC', 'CD Nacional',
    ],
  },
  {
    id: 'bra-1',
    name: 'Brasileirao Serie A',
    shortName: 'BRA',
    country: 'Brazil',
    tier: 1,
    repRange: [70, 85],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'CR Flamengo', 'SE Palmeiras', 'Botafogo FR', 'Atletico Mineiro',
      'SC Internacional', 'Gremio FBPA', 'Sao Paulo FC', 'SC Corinthians',
      'Fluminense FC', 'Cruzeiro EC', 'EC Bahia', 'Fortaleza EC',
      'Athletico Paranaense', 'CR Vasco da Gama', 'Red Bull Bragantino', 'EC Vitoria',
    ],
  },
  {
    id: 'arg-1',
    name: 'Liga Profesional',
    shortName: 'ARG',
    country: 'Argentina',
    tier: 1,
    repRange: [65, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'River Plate', 'Boca Juniors', 'Racing Club', 'CA Independiente',
      'San Lorenzo', 'Velez Sarsfield', 'Estudiantes LP', 'Talleres de Cordoba',
      'Rosario Central', 'Newells Old Boys', 'CA Lanus', 'CA Huracan',
      'Argentinos Juniors', 'Godoy Cruz', 'CA Belgrano', 'Defensa y Justicia',
    ],
  },
  {
    id: 'sco-1',
    name: 'Scottish Premiership',
    shortName: 'SCO',
    country: 'Scotland',
    tier: 1,
    repRange: [60, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Celtic FC', 'Rangers FC', 'Aberdeen FC', 'Heart of Midlothian',
      'Hibernian FC', 'Dundee United', 'Motherwell FC', 'Kilmarnock FC',
      'St Mirren FC', 'St Johnstone FC', 'Ross County FC', 'Dundee FC',
    ],
  },
  {
    id: 'bel-1',
    name: 'Belgian Pro League',
    shortName: 'BEL',
    country: 'Belgium',
    tier: 1,
    repRange: [65, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Club Brugge KV', 'RSC Anderlecht', 'Union Saint-Gilloise', 'KRC Genk',
      'Royal Antwerp FC', 'KAA Gent', 'Standard Liege', 'KV Mechelen',
      'Cercle Brugge', 'Sporting Charleroi', 'KVC Westerlo', 'OH Leuven',
      'Sint-Truidense VV', 'KV Kortrijk', 'FCV Dender EH', 'Beerschot VA',
    ],
  },
  {
    id: 'tur-1',
    name: 'Super Lig',
    shortName: 'TUR',
    country: 'Turkey',
    tier: 1,
    repRange: [65, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Galatasaray SK', 'Fenerbahce SK', 'Besiktas JK', 'Trabzonspor',
      'Istanbul Basaksehir', 'Samsunspor', 'Goztepe SK', 'Eyupspor',
      'Kasimpasa SK', 'Caykur Rizespor', 'Antalyaspor', 'Alanyaspor',
      'Konyaspor', 'Sivasspor', 'Gaziantep FK', 'Kayserispor',
    ],
  },
  {
    id: 'ksa-1',
    name: 'Saudi Pro League',
    shortName: 'SPL',
    country: 'Saudi Arabia',
    tier: 1,
    repRange: [65, 85],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Al-Hilal SFC', 'Al-Nassr FC', 'Al-Ittihad Club', 'Al-Ahli Saudi FC',
      'Al-Qadsiah FC', 'Al-Shabab FC', 'Al-Ettifaq FC', 'Al-Taawoun FC',
      'Al-Fateh SC', 'Damac FC', 'Al-Khaleej FC', 'Al-Riyadh SC',
      'Al-Raed SFC', 'Al-Fayha FC', 'Al-Orobah FC', 'Al-Wehda FC',
    ],
  },
  {
    id: 'jpn-1',
    name: 'J1 League',
    shortName: 'J1',
    country: 'Japan',
    tier: 1,
    repRange: [65, 75],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Vissel Kobe', 'Sanfrecce Hiroshima', 'Machida Zelvia', 'Gamba Osaka',
      'Kashima Antlers', 'Urawa Red Diamonds', 'Kawasaki Frontale', 'Yokohama F. Marinos',
      'FC Tokyo', 'Cerezo Osaka', 'Nagoya Grampus', 'Tokyo Verdy',
      'Kashiwa Reysol', 'Shonan Bellmare', 'Avispa Fukuoka', 'Albirex Niigata',
    ],
  },
  {
    id: 'mex-1',
    name: 'Liga MX',
    shortName: 'LMX',
    country: 'Mexico',
    tier: 1,
    repRange: [65, 80],
    promotionSpots: 0,
    relegationSpots: 0,
    clubs: [
      'Club America', 'Cruz Azul', 'Tigres UANL', 'CF Monterrey',
      'Deportivo Toluca', 'Pumas UNAM', 'CD Guadalajara', 'CF Pachuca',
      'Club Leon', 'Atlas FC', 'Club Necaxa', 'Club Tijuana',
      'Santos Laguna', 'Club Puebla', 'Queretaro FC', 'Mazatlan FC',
    ],
  },
];

const NATIONALITY_BY_COUNTRY: Record<string, string[]> = {
  England: ['England', 'England', 'England', 'Scotland', 'Ireland', 'France', 'Brazil', 'Spain'],
  Spain: ['Spain', 'Spain', 'Spain', 'Argentina', 'Brazil', 'France', 'Portugal'],
  France: ['France', 'France', 'France', 'Morocco', 'Senegal', 'Brazil', 'Belgium'],
  Italy: ['Italy', 'Italy', 'Italy', 'Argentina', 'Brazil', 'Serbia', 'France'],
  Germany: ['Germany', 'Germany', 'Germany', 'Austria', 'Switzerland', 'Netherlands', 'France'],
  USA: ['USA', 'USA', 'Canada', 'Mexico', 'Argentina', 'Colombia', 'Brazil'],
  Netherlands: ['Netherlands', 'Netherlands', 'Netherlands', 'Belgium', 'Denmark', 'Morocco'],
  Portugal: ['Portugal', 'Portugal', 'Portugal', 'Brazil', 'Spain', 'Colombia'],
  Brazil: ['Brazil', 'Brazil', 'Brazil', 'Argentina', 'Uruguay', 'Colombia'],
  Argentina: ['Argentina', 'Argentina', 'Argentina', 'Uruguay', 'Paraguay', 'Chile'],
  Scotland: ['Scotland', 'Scotland', 'Scotland', 'England', 'Ireland', 'Japan'],
  Belgium: ['Belgium', 'Belgium', 'Belgium', 'France', 'Netherlands', 'DR Congo'],
  Turkey: ['Turkey', 'Turkey', 'Turkey', 'Brazil', 'Portugal', 'Netherlands'],
  'Saudi Arabia': ['Saudi Arabia', 'Saudi Arabia', 'Brazil', 'Portugal', 'France', 'Morocco'],
  Japan: ['Japan', 'Japan', 'Japan', 'Brazil', 'South Korea'],
  Mexico: ['Mexico', 'Mexico', 'Mexico', 'Argentina', 'Colombia', 'Uruguay'],
};

export const FORMATIONS: Formation[] = [
  // 3 defenders (max 5 per line, last number <= 4)
  '3-3-4', '3-4-3', '3-5-2',
  '3-1-2-4', '3-1-3-3', '3-1-4-2', '3-1-5-1',
  '3-2-1-4', '3-2-2-3', '3-2-3-2', '3-2-4-1',
  '3-3-1-3', '3-3-2-2', '3-3-3-1',
  '3-4-1-2', '3-4-2-1',
  '3-5-1-1',
  '3-1-1-1-4', '3-1-1-2-3', '3-1-1-3-2', '3-1-1-4-1',
  '3-1-2-1-3', '3-1-2-2-2', '3-1-2-3-1',
  '3-1-3-1-2', '3-1-3-2-1',
  '3-1-4-1-1',
  '3-2-1-1-3', '3-2-1-2-2', '3-2-1-3-1',
  '3-2-2-1-2', '3-2-2-2-1',
  '3-2-3-1-1',
  '3-3-1-1-2', '3-3-1-2-1',
  '3-3-2-1-1',
  '3-4-1-1-1',

  // 4 defenders (24 combinations, max 5 per line, last number <= 4)
  '4-2-4', '4-3-3', '4-4-2', '4-5-1',
  '4-1-1-4', '4-1-2-3', '4-1-3-2', '4-1-4-1',
  '4-2-1-3', '4-2-2-2', '4-2-3-1',
  '4-3-1-2', '4-3-2-1',
  '4-4-1-1',
  '4-1-1-1-3', '4-1-1-2-2', '4-1-1-3-1',
  '4-1-2-1-2', '4-1-2-2-1',
  '4-1-3-1-1',
  '4-2-1-1-2', '4-2-1-2-1',
  '4-2-2-1-1',
  '4-3-1-1-1',

  // 5 defenders (14 combinations, last number <= 4)
  '5-1-4', '5-2-3', '5-3-2', '5-4-1',
  '5-1-1-3', '5-1-2-2', '5-1-3-1',
  '5-2-1-2', '5-2-2-1',
  '5-3-1-1',
  '5-1-1-1-2', '5-1-1-2-1',
  '5-1-2-1-1',
  '5-2-1-1-1',
];
export const MENTALITIES: TacticalMentality[] = ['Park the Bus', 'Defensive', 'Balanced', 'Attacking', 'High Pressure'];
export const PLAYSTYLES: Playstyle[] = [
  'Balanced',
  'Gegenpressing',
  'Tiki-Taka',
  'Wing Play',
  'Counter-Attack',
  'Long Ball',
];

export function isWorldCupYear(season: number): boolean {
  return season % 4 === 2; // 2026, 2030, 2034, ...
}

export function isClubWorldCupYear(season: number): boolean {
  return season >= 2025 && season % 4 === 1; // 2025, 2029, 2033, 2037, ...
}

export const SEASON_SCHEDULE = (() => {
  // Real 365-day calendar: Day 1 = July 1, Day 365 = June 30
  // 2026-07-01 is Wednesday (day 1 -> Wed, day 4 -> Sat, day 8 -> Wed, ...)
  const preseasonDays = [18, 22, 25]; // 3rd Sat (Jul 18), 4th Wed (Jul 22), 4th Sat (Jul 25)
  const preseasonWeeks = preseasonDays.map((d) => Math.ceil(d / 7)); // [3, 4, 4]
  const domCupDays = [71, 134, 197, 232, 288, 323]; // Midweek Wednesdays
  const domCupWeeks = domCupDays.map((d) => Math.ceil(d / 7));
  const contLeagueDays = [57, 85, 113, 141, 162, 190, 211, 225]; // Midweek Wednesdays
  const contLeagueWeeks = contLeagueDays.map((d) => Math.ceil(d / 7));
  const contKoDays = [239, 267, 295, 309, 330]; // Midweek Knockouts + Final late May
  const contKoWeeks = contKoDays.map((d) => Math.ceil(d / 7));
  const intlBreakDays = [67, 123, 179, 256]; // Saturdays
  const intlBreakWeeks = intlBreakDays.map((d) => Math.ceil(d / 7));

  const reservedSat = new Set(intlBreakDays);
  const leagueDays: number[] = [];
  // Saturdays from Aug 8 (day 39) to May 23 (day 326)
  for (let d = 39; d <= 326; d += 7) {
    if (!reservedSat.has(d)) leagueDays.push(d);
  }
  // Midweek league rounds if needed for 38+ round leagues
  const extraLeagueDays = [50, 78, 106, 148, 169, 204, 246, 274, 302, 316];
  const allLeagueDays = [...leagueDays, ...extraLeagueDays];
  const leagueWeeks = allLeagueDays.map((d) => Math.ceil(d / 7));

  const wcGroupDays = [339, 344, 349];
  const wcGroupWeeks = wcGroupDays.map((d) => Math.ceil(d / 7));

  return {
    totalDays: 365,
    totalWeeks: 52,
    worldCupTotalWeeks: 52,
    preseasonDays,
    preseasonWeeks,
    leagueDays: allLeagueDays,
    leagueWeeks,
    domCupDays,
    domCupWeeks,
    contLeagueDays,
    contLeagueWeeks,
    contKoDays,
    intlBreakDays,
    intlBreakWeeks,
    contPlayoffWeek: contKoWeeks[0],
    contR16Week: contKoWeeks[1],
    contQfWeek: contKoWeeks[2],
    contSfWeek: contKoWeeks[3],
    contFinalWeek: contKoWeeks[4],
    contPlayoffDay: contKoDays[0],
    contPlayoffLeg2Day: 245,
    contR16Leg1Day: 260,
    contR16Day: contKoDays[1],
    contQfLeg1Day: 281,
    contQfDay: contKoDays[2],
    contSfDay: contKoDays[3],
    contSfLeg2Day: 315,
    contFinalDay: contKoDays[4],
    wcGroupDays,
    wcGroupWeeks,
    wcR16Day: 353,
    wcQfDay: 357,
    wcSfDay: 361,
    wcFinalDay: 365,
    wcR16Week: Math.ceil(353 / 7),
    wcQfWeek: Math.ceil(357 / 7),
    wcSfWeek: Math.ceil(361 / 7),
    wcFinalWeek: Math.ceil(365 / 7),
  };
})();

function makeShortName(name: string): string {
  const words = name.replace(/[^a-zA-Z0-9 ]/g, '').split(/\s+/).filter((w) => w.length > 2);
  if (words.length >= 2) {
    return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
}

const NATIONALITY_HEIGHT_OFFSET: Record<string, number> = {
  // Taller average nations (+4 to +6 cm)
  Netherlands: 6, Serbia: 6, Croatia: 5, 'Bosnia and Herzegovina': 5, Montenegro: 6,
  Germany: 4, Russia: 4, Sweden: 5, Norway: 5, Denmark: 5, Iceland: 5,
  Czechia: 4, Poland: 4, Ukraine: 4, Slovakia: 4, Austria: 4, Switzerland: 3, Finland: 4,
  // Shorter average nations (-3 to -6 cm)
  Japan: -4, 'South Korea': -3, China: -3, Vietnam: -6, Thailand: -5, Indonesia: -6,
  Philippines: -6, Malaysia: -5, Singapore: -4, India: -5, Bangladesh: -6, Nepal: -6,
  Mexico: -3, Peru: -4, Ecuador: -3, Bolivia: -4, Guatemala: -5, Honduras: -3, 'El Salvador': -5,
};

function generatePhysicalProfile(pos: Position, nationality: string): { heightCm: number; weightKg: number } {
  const natOffset = NATIONALITY_HEIGHT_OFFSET[nationality] ?? 0;
  let posHeightOffset = 0;
  let buildWeightOffset = 0;

  switch (pos) {
    case 'GK':
      posHeightOffset = 9;
      buildWeightOffset = 4;
      break;
    case 'CB':
      posHeightOffset = 6;
      buildWeightOffset = 4;
      break;
    case 'ST':
      posHeightOffset = 2;
      buildWeightOffset = 2;
      break;
    case 'CDM':
      posHeightOffset = 2;
      buildWeightOffset = 2;
      break;
    case 'CM':
      posHeightOffset = 0;
      buildWeightOffset = 0;
      break;
    case 'LB':
    case 'RB':
    case 'LM':
    case 'RM':
      posHeightOffset = -1;
      buildWeightOffset = -1;
      break;
    case 'CAM':
    case 'LW':
    case 'RW':
      posHeightOffset = -2;
      buildWeightOffset = -2;
      break;
  }

  const heightCm = clamp(Math.round(179 + natOffset + posHeightOffset + randInt(-6, 6)), 162, 203);
  const weightKg = clamp(Math.round((heightCm - 100) * 0.94 + buildWeightOffset + randInt(-4, 5)), 58, 99);
  return { heightCm, weightKg };
}

function generateDetailedAttributes(
  pos: Position,
  targetOvr: number,
  heightCm: number,
  weightKg: number
): { attributes: PlayerAttributes; detailed: DetailedAttributes } {
  const j = () => randInt(-5, 5);
  const b = targetOvr;
  const tallBonus = Math.round((heightCm - 180) * 0.35);
  const heavyBonus = Math.round((weightKg - 75) * 0.25);

  const offsets = {
    pac: 0, sho: 0, pas: 0, dri: 0, def: 0, phy: 0,
  };

  switch (pos) {
    case 'ST':
      offsets.pac = 2; offsets.sho = 6; offsets.pas = -6; offsets.dri = 1; offsets.def = -28; offsets.phy = 1;
      break;
    case 'LW':
    case 'RW':
      offsets.pac = 6; offsets.sho = 1; offsets.pas = -1; offsets.dri = 5; offsets.def = -25; offsets.phy = -8;
      break;
    case 'CAM':
      offsets.pac = -2; offsets.sho = 1; offsets.pas = 5; offsets.dri = 4; offsets.def = -18; offsets.phy = -8;
      break;
    case 'LM':
    case 'RM':
      offsets.pac = 4; offsets.sho = -1; offsets.pas = 2; offsets.dri = 3; offsets.def = -12; offsets.phy = -4;
      break;
    case 'CM':
      offsets.pac = -4; offsets.sho = -4; offsets.pas = 4; offsets.dri = 1; offsets.def = -2; offsets.phy = 0;
      break;
    case 'CDM':
      offsets.pac = -6; offsets.sho = -12; offsets.pas = 2; offsets.dri = -4; offsets.def = 5; offsets.phy = 4;
      break;
    case 'LB':
    case 'RB':
      offsets.pac = 4; offsets.sho = -14; offsets.pas = -2; offsets.dri = -2; offsets.def = 2; offsets.phy = -1;
      break;
    case 'CB':
      offsets.pac = -5; offsets.sho = -24; offsets.pas = -8; offsets.dri = -12; offsets.def = 6; offsets.phy = 5;
      break;
    case 'GK':
      offsets.pac = -14; offsets.sho = 3; offsets.pas = -4; offsets.dri = 2; offsets.def = 3; offsets.phy = -2;
      break;
  }

  const c = (val: number, min = 25) => clamp(Math.round(val), min, 100);
  const pacB = b + offsets.pac;
  const shoB = b + offsets.sho;
  const pasB = b + offsets.pas;
  const driB = b + offsets.dri;
  const defB = b + offsets.def;
  const phyB = b + offsets.phy;

  const detailed: DetailedAttributes = {
    acceleration: c(pacB - tallBonus * 0.5 + j(), 30),
    sprintSpeed: c(pacB + j(), 30),

    finishing: c(shoB + (pos === 'ST' ? 3 : 0) + j()),
    shotPower: c(shoB + heavyBonus * 0.4 + j()),
    longShots: c(shoB - 1 + j()),
    volleys: c(shoB - 2 + j()),
    penalties: c(shoB - 2 + j()),

    vision: c(pasB + (pos === 'CAM' || pos === 'CM' ? 2 : 0) + j(), 30),
    crossing: c(pasB + (['LB', 'RB', 'LM', 'RM', 'LW', 'RW'].includes(pos) ? 4 : -4) + j(), 28),
    shortPassing: c(pasB + 3 + j(), 32),
    longPassing: c(pasB + j(), 28),
    curve: c(pasB - 1 + j()),

    agility: c(driB - tallBonus * 0.6 + j(), 28),
    balance: c(driB - tallBonus * 0.6 + j(), 28),
    reactions: c(b + j(), 35),
    ballControl: c(driB + 2 + j(), 30),
    dribbling: c(driB + 1 + j(), 28),

    interceptions: c(defB + j()),
    headingAccuracy: c(defB + tallBonus + (pos === 'ST' || pos === 'CB' ? 6 : 0) + j()),
    defensiveAwareness: c(defB + j()),
    standingTackle: c(defB + 1 + j()),
    slidingTackle: c(defB - 1 + j()),

    jumping: c(phyB + tallBonus * 0.5 + j(), 35),
    stamina: c(phyB + (['CM', 'CDM', 'LB', 'RB', 'LM', 'RM'].includes(pos) ? 4 : 0) + j(), 35),
    strength: c(phyB + tallBonus * 0.6 + heavyBonus + j(), 32),
    aggression: c(phyB + j(), 30),
  };

  return {
    attributes: summarizeDetailedAttributes(detailed),
    detailed,
  };
}

function defaultArchetypeForPosition(pos: Position): Archetype {
  switch (pos) {
    case 'GK':
      return pick(['Shot-Stopping', 'Hybrid', 'Ball-Playing']);
    case 'LB':
    case 'RB':
      return pick(['Defensive', 'Balanced', 'Falseback']);
    case 'CB':
      return pick(['Defensive', 'Hybrid', 'Ball-Playing']);
    case 'CDM':
      return pick(['Stopper', 'Balanced', 'Deep-Lying Playmaker']);
    case 'CM':
      return pick(['Defensive', 'Balanced', 'Playmaker']);
    case 'LM':
    case 'RM':
      return pick(['Defensive', 'Balanced', 'Winger']);
    case 'CAM':
      return pick(['Balanced', 'Playmaker', 'Second Striker']);
    case 'LW':
    case 'RW':
      return pick(['Ball-Playing', 'Playmaker', 'Finisher']);
    case 'ST':
      return pick(['False 9', 'Hybrid', 'Finisher']);
  }
}

function pickSquadNationality(country: string, natPool?: string[]): string {
  const roll = Math.random();
  if (roll < 0.50) return country;
  if (roll < 0.78 && natPool && natPool.length > 0) return pick(natPool);
  return pick(RECOGNIZED_NATIONALITIES);
}

function generateSquad(clubId: string, reputation: number, country: string): {
  players: Player[];
  attack: number;
  midfield: number;
  defense: number;
  ovr: number;
} {
  const positions: Position[] = [
    'GK', 'GK', 'GK',
    'LB', 'RB', 'CB', 'CB', 'CB', 'CB', 'LB', 'RB',
    'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'LM', 'RM',
    'LW', 'RW', 'ST', 'ST', 'ST', 'RW',
  ];

  const natPool = NATIONALITY_BY_COUNTRY[country];
  const baseOvr = clamp(Math.round(reputation * 0.9 + 2), 48, 94);

  const players: Player[] = positions.map((pos, idx) => {
    const isStarter = idx < 11 || idx === 14 || idx === 15 || idx === 16;
    const targetOvr = clamp(baseOvr + (isStarter ? randInt(-2, 4) : randInt(-7, -1)), 46, 97);
    const age = randInt(17, 33);
    const nat = pickSquadNationality(country, natPool);
    const { heightCm, weightKg } = generatePhysicalProfile(pos, nat);
    const { attributes: attr, detailed } = generateDetailedAttributes(pos, targetOvr, heightCm, weightKg);
    const ovr = calculateOvr(pos, attr);

    // Varied potential & development rates for younger players (capped at 100)
    let potBoost = 0;
    if (age <= 20) {
      const tierRoll = Math.random();
      potBoost = tierRoll < 0.15 ? randInt(16, 26) : tierRoll < 0.45 ? randInt(9, 16) : randInt(2, 9);
    } else if (age <= 25) {
      potBoost = randInt(2, 9);
    } else if (age <= 27) {
      potBoost = randInt(0, 3);
    }
    const pot = clamp(ovr + potBoost, ovr, 100);
    const devBase = age <= 20 ? randInt(75, 150) : age <= 25 ? randInt(70, 115) : randInt(60, 95);
    const developmentRate = Number((devBase / 100).toFixed(2));

    return {
      id: uid('pl'),
      name: generatePlayerName(nat),
      nationality: nat,
      age,
      heightCm,
      weightKg,
      position: pos,
      archetype: defaultArchetypeForPosition(pos),
      playstyle: pick(PLAYSTYLES),
      ovr,
      pot,
      seasonStartOvr: ovr,
      developmentRate,
      attributes: attr,
      detailed,
      clubId,
      wage: calculateWeeklyWage(ovr, age, pos),
      value: calculateMarketValue(ovr, age, pos, pot),
      contractYears: randInt(1, 5),
      form: randInt(62, 82),
      stamina: 100,
      seasonGoals: 0,
      seasonAssists: 0,
      seasonApps: 0,
      seasonRatingSum: 0,
      seasonMotm: 0,
    };
  });

  const sortedByOvr = [...players].sort((a, b) => b.ovr - a.ovr);
  const fwds = sortedByOvr.filter((p) => ['ST', 'LW', 'RW'].includes(p.position)).slice(0, 3);
  const mids = sortedByOvr.filter((p) => ['CAM', 'CM', 'CDM', 'LM', 'RM'].includes(p.position)).slice(0, 3);
  const defs = sortedByOvr.filter((p) => ['CB', 'LB', 'RB', 'GK'].includes(p.position)).slice(0, 5);

  const avg = (arr: Player[]) => Math.round(arr.reduce((s, p) => s + p.ovr, 0) / Math.max(1, arr.length));
  const attack = avg(fwds);
  const midfield = avg(mids);
  const defense = avg(defs);
  const ovr = Math.round((attack + midfield + defense) / 3);

  return { players, attack, midfield, defense, ovr };
}

export function buildLeagueFixtures(leagueId: string, leagueName: string, clubIds: string[]): Fixture[] {
  const rounds = generateDoubleRoundRobin(clubIds);
  const fixtures: Fixture[] = [];
  rounds.forEach((pairs, rIdx) => {
    const day =
      SEASON_SCHEDULE.leagueDays[rIdx] ??
      Math.min(330, 39 + rIdx * 7);
    const week = Math.ceil(day / 7);
    pairs.forEach(([homeClubId, awayClubId]) => {
      fixtures.push({
        id: uid('fix'),
        competitionType: 'LEAGUE',
        competitionId: leagueId,
        competitionName: leagueName,
        round: rIdx + 1,
        roundLabel: `Matchday ${rIdx + 1}`,
        week,
        day,
        homeClubId,
        awayClubId,
        played: false,
      });
    });
  });
  return fixtures;
}

const DOMESTIC_CUP_NAMES: Record<string, string> = {
  England: 'FA Cup',
  Spain: 'Copa del Rey',
  France: 'Coupe de France',
  Italy: 'Coppa Italia',
  Germany: 'DFB-Pokal',
  USA: 'US Open Cup',
  Netherlands: 'KNVB Cup',
  Portugal: 'Taca de Portugal',
  Brazil: 'Copa do Brasil',
  Argentina: 'Copa Argentina',
  Scotland: 'Scottish Cup',
  Belgium: 'Belgian Cup',
  Turkey: 'Turkish Cup',
  'Saudi Arabia': 'King Cup',
  Japan: 'Emperors Cup',
  Mexico: 'Copa MX',
};

export function buildDomesticCup(
  domesticClubIds: string[],
  cupName = 'National Cup',
  cupId = 'national-cup',
  country = 'England'
): CupCompetition {
  const targetSize =
    domesticClubIds.length >= 64
      ? 64
      : domesticClubIds.length >= 48
      ? 48
      : domesticClubIds.length >= 16
      ? 16
      : 8;
  const pool = shuffle(domesticClubIds).slice(0, targetSize);

  let r1Teams: string[];
  let label: string;
  let day: number;

  if (targetSize === 64) {
    r1Teams = pool;
    label = 'Round of 64';
    day = SEASON_SCHEDULE.domCupDays[0];
  } else if (targetSize === 48) {
    r1Teams = pool.slice(0, 32); // 16 clubs get a bye to Round of 32
    label = 'Preliminary Round';
    day = SEASON_SCHEDULE.domCupDays[0];
  } else if (targetSize === 16) {
    r1Teams = pool;
    label = 'Round of 16';
    day = SEASON_SCHEDULE.domCupDays[2];
  } else {
    r1Teams = pool;
    label = 'Quarter-Finals';
    day = SEASON_SCHEDULE.domCupDays[3];
  }
  const week = Math.ceil(day / 7);

  const r1Fixtures: Fixture[] = [];
  for (let i = 0; i < r1Teams.length; i += 2) {
    if (!r1Teams[i + 1]) break;
    r1Fixtures.push({
      id: uid('cupfix'),
      competitionType: 'DOMESTIC_CUP',
      competitionId: cupId,
      competitionName: cupName,
      round: 1,
      roundLabel: label,
      week,
      day,
      homeClubId: r1Teams[i],
      awayClubId: r1Teams[i + 1],
      played: false,
    });
  }

  return {
    id: cupId,
    name: cupName,
    country,
    type: 'DOMESTIC_CUP',
    currentRound: 1,
    rounds: [
      {
        roundNumber: 1,
        label,
        fixtures: r1Fixtures,
      },
    ],
  };
}

export function buildAllDomesticCups(leagues: League[]): CupCompetition[] {
  const byCountry = new Map<string, string[]>();
  leagues.forEach((l) => {
    const arr = byCountry.get(l.country) ?? [];
    arr.push(...l.clubIds);
    byCountry.set(l.country, arr);
  });

  const cups: CupCompetition[] = [];
  byCountry.forEach((clubIds, country) => {
    const cupName = DOMESTIC_CUP_NAMES[country] ?? `${country} Cup`;
    const cupId = `cup-${country.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    cups.push(buildDomesticCup(clubIds, cupName, cupId, country));
  });
  return cups;
}

export function buildContinentalCup(
  seedClubIds: string[],
  extraClubIds: string[] = [],
  options: { id?: string; name?: string; matchdays?: number } = {}
): CupCompetition {
  const cupId = options.id ?? 'champions-shield';
  const cupName = options.name ?? 'Champions Shield';
  const matchdays = options.matchdays ?? 8;

  const uniqueIds = Array.from(new Set([...seedClubIds, ...extraClubIds])).slice(0, 36);
  const participants = shuffle(uniqueIds);
  const standings: StandingRow[] = participants.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    pts: 0,
    form: [],
  }));

  const fullRounds = generateDoubleRoundRobin(participants);
  const leaguePhaseRounds = fullRounds.slice(0, matchdays);
  const fixtures: Fixture[] = [];

  leaguePhaseRounds.forEach((pairs, rIdx) => {
    const day = SEASON_SCHEDULE.contLeagueDays[rIdx] ?? 57 + rIdx * 14;
    const week = Math.ceil(day / 7);
    pairs.forEach(([homeClubId, awayClubId]) => {
      fixtures.push({
        id: uid('contfix'),
        competitionType: 'CONTINENTAL_CUP',
        competitionId: cupId,
        competitionName: cupName,
        round: rIdx + 1,
        roundLabel: `League Phase • MD ${rIdx + 1}`,
        week,
        day,
        homeClubId,
        awayClubId,
        played: false,
      });
    });
  });

  return {
    id: cupId,
    name: cupName,
    type: 'CONTINENTAL_CUP',
    currentRound: 1,
    rounds: [],
    leaguePhase: {
      clubIds: participants,
      standings,
      fixtures,
    },
  };
}

const WORLD_CUP_NATIONS: { name: string; rep: number; colors: [string, string] }[] = [
  { name: 'Argentina', rep: 90, colors: ['#38bdf8', '#ffffff'] },
  { name: 'France', rep: 90, colors: ['#1d4ed8', '#ffffff'] },
  { name: 'Spain', rep: 89, colors: ['#dc2626', '#facc15'] },
  { name: 'England', rep: 88, colors: ['#f8fafc', '#1e3a8a'] },
  { name: 'Brazil', rep: 88, colors: ['#facc15', '#16a34a'] },
  { name: 'Germany', rep: 87, colors: ['#f8fafc', '#18181b'] },
  { name: 'Portugal', rep: 86, colors: ['#dc2626', '#15803d'] },
  { name: 'Netherlands', rep: 85, colors: ['#f97316', '#ffffff'] },
  { name: 'Italy', rep: 84, colors: ['#2563eb', '#ffffff'] },
  { name: 'Belgium', rep: 83, colors: ['#dc2626', '#18181b'] },
  { name: 'Colombia', rep: 82, colors: ['#facc15', '#1d4ed8'] },
  { name: 'Uruguay', rep: 82, colors: ['#38bdf8', '#18181b'] },
  { name: 'Croatia', rep: 81, colors: ['#dc2626', '#ffffff'] },
  { name: 'Morocco', rep: 81, colors: ['#b91c1c', '#15803d'] },
  { name: 'USA', rep: 79, colors: ['#1d4ed8', '#dc2626'] },
  { name: 'Japan', rep: 79, colors: ['#1e40af', '#ffffff'] },
  { name: 'Mexico', rep: 78, colors: ['#15803d', '#dc2626'] },
  { name: 'Switzerland', rep: 78, colors: ['#dc2626', '#ffffff'] },
  { name: 'Denmark', rep: 78, colors: ['#dc2626', '#ffffff'] },
  { name: 'Senegal', rep: 78, colors: ['#16a34a', '#facc15'] },
  { name: 'South Korea', rep: 77, colors: ['#dc2626', '#1e3a8a'] },
  { name: 'Nigeria', rep: 77, colors: ['#16a34a', '#ffffff'] },
  { name: 'Turkey', rep: 77, colors: ['#dc2626', '#ffffff'] },
  { name: 'Austria', rep: 77, colors: ['#dc2626', '#ffffff'] },
  { name: 'Scotland', rep: 75, colors: ['#1e3a8a', '#ffffff'] },
  { name: 'Norway', rep: 78, colors: ['#dc2626', '#1e3a8a'] },
  { name: 'Canada', rep: 75, colors: ['#dc2626', '#ffffff'] },
  { name: 'Australia', rep: 74, colors: ['#facc15', '#15803d'] },
  { name: 'Egypt', rep: 75, colors: ['#dc2626', '#18181b'] },
  { name: 'Ecuador', rep: 76, colors: ['#facc15', '#1d4ed8'] },
  { name: 'Poland', rep: 75, colors: ['#f8fafc', '#dc2626'] },
  { name: 'Saudi Arabia', rep: 72, colors: ['#15803d', '#ffffff'] },
];

export function getNationalTeamId(country: string): string {
  return `nat_${country.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
}

export function ensureNationalTeams(
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  userCountry: string
): string[] {
  const nations = [...WORLD_CUP_NATIONS];
  if (!nations.some((n) => n.name === userCountry)) {
    nations[nations.length - 1] = { name: userCountry, rep: 73, colors: ['#2563eb', '#ffffff'] };
  }

  return nations.map((n) => {
    const natId = getNationalTeamId(n.name);
    const matchingPlayers = Object.values(players)
      .filter((p) => p.nationality === n.name)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 18);

    const avgOvr =
      matchingPlayers.length >= 6
        ? Math.round(matchingPlayers.slice(0, 11).reduce((s, p) => s + p.ovr, 0) / Math.min(11, matchingPlayers.length))
        : Math.round(n.rep * 0.9);

    clubs[natId] = {
      id: natId,
      name: n.name,
      shortName: n.name.slice(0, 3).toUpperCase(),
      primaryColor: n.colors[0],
      secondaryColor: n.colors[1],
      leagueId: 'international',
      country: n.name,
      reputation: n.rep,
      attack: clamp(avgOvr + 1, 55, 92),
      midfield: clamp(avgOvr, 55, 92),
      defense: clamp(avgOvr - 1, 55, 92),
      ovr: clamp(avgOvr, 55, 92),
      formation: '4-3-3',
      mentality: 'Balanced',
      playstyle: 'Balanced',
      stadium: `${n.name} National Stadium`,
      budget: 0,
      playerIds: matchingPlayers.map((p) => p.id),
    };
    return natId;
  });
}

export function buildInternationalFixtures(season: number, nationalTeamIds: string[]): Fixture[] {
  const isQualifierYear = season % 4 === 1; // Year before World Cup (e.g. 2029, 2033)
  const fixtures: Fixture[] = [];
  SEASON_SCHEDULE.intlBreakDays.forEach((day, idx) => {
    const week = Math.ceil(day / 7);
    const paired = shuffle(nationalTeamIds);
    const label = isQualifierYear
      ? `WC Qualifiers • MD ${idx + 1}`
      : `Intl Friendly • Break ${idx + 1}`;
    const compName = isQualifierYear ? 'World Cup Qualifiers' : 'International Friendlies';
    for (let i = 0; i < paired.length; i += 2) {
      if (!paired[i + 1]) break;
      fixtures.push({
        id: uid('intlfix'),
        competitionType: 'INTERNATIONAL',
        competitionId: isQualifierYear ? 'wc-qualifiers' : 'intl-friendlies',
        competitionName: compName,
        round: idx + 1,
        roundLabel: label,
        week,
        day,
        homeClubId: paired[i],
        awayClubId: paired[i + 1],
        played: false,
      });
    }
  });
  return fixtures;
}

function build32TeamGroupTournament(
  participantIds: string[],
  options: {
    id: string;
    name: string;
    type: 'WORLD_CUP' | 'CLUB_WORLD_CUP';
    competitionType: 'WORLD_CUP' | 'CLUB_WORLD_CUP';
  }
): CupCompetition {
  const participants = shuffle(participantIds).slice(0, 32);
  const groupNames = ['Group A', 'Group B', 'Group C', 'Group D', 'Group E', 'Group F', 'Group G', 'Group H'];
  const groups = groupNames.map((name, gIdx) => {
    const clubIds = participants.slice(gIdx * 4, gIdx * 4 + 4);
    const standings: StandingRow[] = clubIds.map((clubId) => ({
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      pts: 0,
      form: [],
    }));
    const singleRoundPairs: [string, string][][] = [
      [[clubIds[0], clubIds[1]], [clubIds[2], clubIds[3]]],
      [[clubIds[0], clubIds[2]], [clubIds[1], clubIds[3]]],
      [[clubIds[0], clubIds[3]], [clubIds[1], clubIds[2]]],
    ];
    const fixtures: Fixture[] = [];
    singleRoundPairs.forEach((pairs, rIdx) => {
      const day = SEASON_SCHEDULE.wcGroupDays[rIdx];
      const week = Math.ceil(day / 7);
      pairs.forEach(([homeClubId, awayClubId]) => {
        fixtures.push({
          id: uid('tfix'),
          competitionType: options.competitionType,
          competitionId: options.id,
          competitionName: options.name,
          round: rIdx + 1,
          roundLabel: `${name} • MD ${rIdx + 1}`,
          week,
          day,
          homeClubId,
          awayClubId,
          played: false,
        });
      });
    });
    return { name, clubIds, standings, fixtures };
  });

  return {
    id: options.id,
    name: options.name,
    type: options.type,
    currentRound: 1,
    rounds: [],
    groups,
  };
}

export function buildWorldCup(nationalTeamIds: string[]): CupCompetition {
  return build32TeamGroupTournament(nationalTeamIds, {
    id: 'world-cup',
    name: 'FIFA World Cup',
    type: 'WORLD_CUP',
    competitionType: 'WORLD_CUP',
  });
}

export function buildClubWorldCup(getClubsSlice: (leagueId: string, start: number, end: number) => string[]): CupCompetition {
  const clubSeeds = [
    ...getClubsSlice('eng-1', 0, 4),
    ...getClubsSlice('esp-1', 0, 4),
    ...getClubsSlice('ger-1', 0, 4),
    ...getClubsSlice('ita-1', 0, 3),
    ...getClubsSlice('fra-1', 0, 3),
    ...getClubsSlice('bra-1', 0, 3),
    ...getClubsSlice('arg-1', 0, 2),
    ...getClubsSlice('usa-1', 0, 2),
    ...getClubsSlice('mex-1', 0, 2),
    ...getClubsSlice('ksa-1', 0, 2),
    ...getClubsSlice('jpn-1', 0, 1),
    ...getClubsSlice('ned-1', 0, 1),
    ...getClubsSlice('por-1', 0, 1),
  ];
  return build32TeamGroupTournament(clubSeeds, {
    id: 'club-world-cup',
    name: 'FIFA Club World Cup',
    type: 'CLUB_WORLD_CUP',
    competitionType: 'CLUB_WORLD_CUP',
  });
}

export function buildAllUefaCups(getClubsSlice: (leagueId: string, start: number, end: number) => string[]): CupCompetition[] {
  const championsSeeds = [
    ...getClubsSlice('eng-1', 0, 5),
    ...getClubsSlice('esp-1', 0, 5),
    ...getClubsSlice('ger-1', 0, 5),
    ...getClubsSlice('ita-1', 0, 5),
    ...getClubsSlice('fra-1', 0, 5),
    ...getClubsSlice('ned-1', 0, 3),
    ...getClubsSlice('por-1', 0, 3),
    ...getClubsSlice('bel-1', 0, 2),
    ...getClubsSlice('tur-1', 0, 2),
    ...getClubsSlice('sco-1', 0, 1),
  ];

  const europaSeeds = [
    ...getClubsSlice('eng-1', 5, 9),
    ...getClubsSlice('esp-1', 5, 9),
    ...getClubsSlice('ger-1', 5, 9),
    ...getClubsSlice('ita-1', 5, 9),
    ...getClubsSlice('fra-1', 5, 9),
    ...getClubsSlice('ned-1', 3, 7),
    ...getClubsSlice('por-1', 3, 7),
    ...getClubsSlice('bel-1', 2, 6),
    ...getClubsSlice('tur-1', 2, 6),
  ];

  const conferenceSeeds = [
    ...getClubsSlice('eng-1', 9, 13),
    ...getClubsSlice('esp-1', 9, 13),
    ...getClubsSlice('ger-1', 9, 13),
    ...getClubsSlice('ita-1', 9, 13),
    ...getClubsSlice('fra-1', 9, 13),
    ...getClubsSlice('ned-1', 7, 11),
    ...getClubsSlice('por-1', 7, 11),
    ...getClubsSlice('bel-1', 6, 10),
    ...getClubsSlice('tur-1', 6, 10),
  ];

  return [
    buildContinentalCup(championsSeeds, [], { id: 'champions-shield', name: 'Champions Shield', matchdays: 8 }),
    buildContinentalCup(europaSeeds, [], { id: 'europa-shield', name: 'Europa Shield', matchdays: 8 }),
    buildContinentalCup(conferenceSeeds, [], { id: 'conference-shield', name: 'Conference Shield', matchdays: 6 }),
  ];
}

export interface CreateCareerConfig {
  mode?: CareerMode;
  playerName: string;
  nationality: string;
  age: number;
  heightCm?: number;
  weightKg?: number;
  startingOvr?: number;
  potential?: number;
  developmentRate?: number;
  position: Position;
  archetype: Archetype;
  playstyle?: Playstyle;
  startingTier: 1 | 2 | 3 | 4 | 5;
  startingLeagueId?: string;
  startingClubIndex?: number;
  managerReputation?: number;
  customAttributes?: PlayerAttributes;
  customClub?: {
    name: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    stadium: string;
  };
}

export interface StarterLeagueMeta {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2 | 3 | 4 | 5;
}

export function getStarterLeaguesPreview(): {
  league: StarterLeagueMeta;
  clubs: ClubTemplate[];
}[] {
  return LEAGUE_BLUEPRINTS.map((bp) => {
    const [minRep, maxRep] = bp.repRange;
    const clubs: ClubTemplate[] = bp.clubs.map((name, idx) => {
      const ratio = 1 - idx / Math.max(1, bp.clubs.length - 1);
      const rep = Math.round(minRep + ratio * (maxRep - minRep));
      const [primaryColor, secondaryColor] = PALETTE[idx % PALETTE.length];
      return {
        name,
        shortName: makeShortName(name),
        primaryColor,
        secondaryColor,
        reputation: rep,
        stadium: `${name} Stadium`,
        country: bp.country,
      };
    });
    return {
      league: {
        id: bp.id,
        name: bp.name,
        shortName: bp.shortName,
        country: bp.country,
        tier: bp.tier,
      },
      clubs,
    };
  });
}

export function buildPreseasonFixtures(
  clubId: string,
  clubs: Record<string, Club>,
  options?: { region?: 'EUROPE' | 'NORTH_AMERICA' | 'ASIA'; tournamentName?: string }
): Fixture[] {
  const userClub = clubs[clubId];
  const pool = Object.values(clubs).filter(
    (c) => c.id !== clubId && c.leagueId !== 'intl' && c.leagueId !== 'international'
  );
  if (pool.length < 7) return [];

  const targetOvr = userClub?.ovr ?? 70;
  const regionCountries: Record<string, Set<string>> = {
    NORTH_AMERICA: new Set(['USA', 'Mexico']),
    ASIA: new Set(['Japan', 'Saudi Arabia']),
    EUROPE: new Set(['England', 'Spain', 'Germany', 'Italy', 'France', 'Netherlands', 'Portugal', 'Belgium', 'Turkey', 'Scotland']),
  };
  const preferredCountries = options?.region ? regionCountries[options.region] : undefined;

  const rankedBySkill = [...pool].sort((a, b) => {
    const aRegionBonus = preferredCountries?.has(a.country) ? -2 : 0;
    const bRegionBonus = preferredCountries?.has(b.country) ? -2 : 0;
    const aDiff = Math.abs(a.ovr - targetOvr) + aRegionBonus;
    const bDiff = Math.abs(b.ovr - targetOvr) + bRegionBonus;
    return aDiff - bDiff;
  });

  const similarSkillPool = rankedBySkill.slice(0, Math.min(20, rankedBySkill.length));
  const opponents = shuffle(similarSkillPool).slice(0, 7).map((c) => c.id);
  const participants = [clubId, ...opponents]; // 8 clubs total
  const compName = options?.tournamentName ?? 'Pre-Season Tournament';

  // 3 rounds of 4 matches each using circle method on 8 teams
  const fixed = participants[0];
  let rot = participants.slice(1);
  const fixtures: Fixture[] = [];

  for (let r = 0; r < 3; r++) {
    const day = SEASON_SCHEDULE.preseasonDays[r];
    const week = Math.ceil(day / 7);
    const order = [fixed, ...rot];
    for (let i = 0; i < 4; i++) {
      const a = order[i];
      const b = order[7 - i];
      const homeClubId = (r + i) % 2 === 0 ? a : b;
      const awayClubId = (r + i) % 2 === 0 ? b : a;
      fixtures.push({
        id: uid('pre'),
        week,
        day,
        competitionId: 'preseason',
        competitionName: compName,
        competitionType: 'PRESEASON',
        round: r + 1,
        roundLabel: `Matchday ${r + 1}`,
        homeClubId,
        awayClubId,
        played: false,
      });
    }
    rot = [rot[rot.length - 1], ...rot.slice(0, -1)];
  }
  return fixtures;
}

export function generateBoardObjective(club: Club, league?: League): BoardObjective {
  const total = league?.clubIds.length ?? 20;
  const tier = league?.tier ?? 1;
  const tierScale =
    tier === 1 ? 1.0 : tier === 2 ? 0.55 : tier === 3 ? 0.3 : tier === 4 ? 0.18 : 0.1;

  if (club.reputation >= 84) {
    return {
      leagueTargetPos: 1,
      label: 'Win the League Title',
      rewardBudget: Math.round(12000000 * tierScale),
      rewardRep: 4,
    };
  }
  if (club.reputation >= 74) {
    return {
      leagueTargetPos: Math.min(4, total),
      label: 'Finish Top 4',
      rewardBudget: Math.round(7000000 * tierScale),
      rewardRep: 3,
    };
  }
  if (club.reputation >= 62 || tier >= 2) {
    const target = Math.max(2, Math.floor(total / 2));
    return {
      leagueTargetPos: target,
      label: `Finish Top ${target}`,
      rewardBudget: Math.round(4000000 * tierScale),
      rewardRep: 2,
    };
  }
  const safeTarget = Math.max(4, total - (league?.relegationSpots ?? 3));
  return {
    leagueTargetPos: safeTarget,
    label: `Avoid Relegation (Top ${safeTarget})`,
    rewardBudget: Math.round(2500000 * tierScale),
    rewardRep: 2,
  };
}

export function generateStartingPlayerAttributes(
  position: Position,
  archetype: Archetype,
  baseOvr: number,
  maxCap: number,
  heightCm = 178,
  weightKg = 74
): { attributes: PlayerAttributes; detailed: DetailedAttributes; ovr: number } {
  const { attributes: rawAttr, detailed } = generateDetailedAttributes(position, baseOvr, heightCm, weightKg);
  const attr = { ...rawAttr };
  switch (archetype) {
    case 'Shot-Stopping':
      attr.sho = clamp(attr.sho + 5, 40, 95);
      attr.def = clamp(attr.def + 3, 40, 95);
      break;
    case 'Ball-Playing':
      attr.pas = clamp(attr.pas + 5, 40, 95);
      attr.dri = clamp(attr.dri + 3, 40, 95);
      break;
    case 'Hybrid':
      attr.pac = clamp(attr.pac + 3, 40, 95);
      attr.pas = clamp(attr.pas + 2, 40, 95);
      attr.dri = clamp(attr.dri + 2, 40, 95);
      break;
    case 'Defensive':
      attr.def = clamp(attr.def + 5, 40, 95);
      attr.phy = clamp(attr.phy + 3, 40, 95);
      break;
    case 'Balanced':
      attr.pas = clamp(attr.pas + 2, 40, 95);
      attr.dri = clamp(attr.dri + 2, 40, 95);
      attr.phy = clamp(attr.phy + 2, 40, 95);
      break;
    case 'Falseback':
      attr.pac = clamp(attr.pac + 4, 40, 95);
      attr.pas = clamp(attr.pas + 4, 40, 95);
      attr.dri = clamp(attr.dri + 3, 40, 95);
      break;
    case 'Stopper':
      attr.def = clamp(attr.def + 5, 40, 95);
      attr.phy = clamp(attr.phy + 5, 40, 95);
      break;
    case 'Deep-Lying Playmaker':
      attr.pas = clamp(attr.pas + 6, 40, 95);
      attr.dri = clamp(attr.dri + 3, 40, 95);
      break;
    case 'Playmaker':
      attr.pas = clamp(attr.pas + 5, 40, 95);
      attr.dri = clamp(attr.dri + 4, 40, 95);
      break;
    case 'Winger':
      attr.pac = clamp(attr.pac + 5, 40, 95);
      attr.dri = clamp(attr.dri + 4, 40, 95);
      break;
    case 'Second Striker':
      attr.sho = clamp(attr.sho + 4, 40, 95);
      attr.dri = clamp(attr.dri + 4, 40, 95);
      break;
    case 'Finisher':
      attr.sho = clamp(attr.sho + 6, 40, 95);
      attr.pac = clamp(attr.pac + 2, 40, 95);
      break;
    case 'False 9':
      attr.pas = clamp(attr.pas + 5, 40, 95);
      attr.dri = clamp(attr.dri + 5, 40, 95);
      break;
  }

  let userOvr = calculateOvr(position, attr);
  let guard = 0;
  while (userOvr > maxCap && guard < 40) {
    guard++;
    attr.pac = clamp(attr.pac - 1, 30, 100);
    attr.sho = clamp(attr.sho - 1, 25, 100);
    attr.pas = clamp(attr.pas - 1, 30, 100);
    attr.dri = clamp(attr.dri - 1, 30, 100);
    attr.def = clamp(attr.def - 1, 25, 100);
    attr.phy = clamp(attr.phy - 1, 35, 100);
    (Object.keys(detailed) as (keyof DetailedAttributes)[]).forEach((k) => {
      detailed[k] = clamp(detailed[k] - 1, 25, 100);
    });
    userOvr = calculateOvr(position, attr);
  }
  while (userOvr < baseOvr && guard < 60) {
    guard++;
    attr.pac = clamp(attr.pac + 1, 30, 99);
    attr.sho = clamp(attr.sho + 1, 25, 99);
    attr.pas = clamp(attr.pas + 1, 30, 99);
    attr.dri = clamp(attr.dri + 1, 30, 99);
    attr.def = clamp(attr.def + 1, 25, 99);
    attr.phy = clamp(attr.phy + 1, 35, 99);
    (Object.keys(detailed) as (keyof DetailedAttributes)[]).forEach((k) => {
      detailed[k] = clamp(detailed[k] + 1, 25, 99);
    });
    userOvr = calculateOvr(position, attr);
  }
  return { attributes: attr, detailed, ovr: userOvr };
}

export function createNewWorld(config: CreateCareerConfig): WorldState {
  const clubs: Record<string, Club> = {};
  const players: Record<string, Player> = {};
  const leagues: League[] = [];

  for (const bp of LEAGUE_BLUEPRINTS) {
    const [minRep, maxRep] = bp.repRange;
    const clubIds: string[] = [];

    bp.clubs.forEach((name, idx) => {
      const id = uid('club');
      const ratio = 1 - idx / Math.max(1, bp.clubs.length - 1);
      const reputation = Math.round(minRep + ratio * (maxRep - minRep));
      const [primaryColor, secondaryColor] = PALETTE[idx % PALETTE.length];
      const squad = generateSquad(id, reputation, bp.country);
      squad.players.forEach((p) => {
        players[p.id] = p;
      });
      clubs[id] = {
        id,
        name,
        shortName: makeShortName(name),
        primaryColor,
        secondaryColor,
        leagueId: bp.id,
        country: bp.country,
        reputation,
        attack: squad.attack,
        midfield: squad.midfield,
        defense: squad.defense,
        ovr: squad.ovr,
        formation: pick(FORMATIONS),
        mentality: pick(MENTALITIES),
        playstyle: pick(PLAYSTYLES),
        stadium: `${name} Stadium`,
        stadiumCapacity:
          reputation >= 88
            ? 55000
            : reputation >= 78
            ? 40000
            : reputation >= 68
            ? 28000
            : reputation >= 56
            ? 18000
            : 10000,
        stadiumTier:
          reputation >= 88
            ? 5
            : reputation >= 78
            ? 4
            : reputation >= 68
            ? 3
            : reputation >= 56
            ? 2
            : 1,
        popularity: clamp(reputation, 15, 95),
        budget: Math.max(1000000, Math.round(Math.pow(Math.max(10, reputation - 40), 2) * 35000)),
        playerIds: squad.players.map((p) => p.id),
      };
      clubIds.push(id);
    });

    leagues.push({
      id: bp.id,
      name: bp.name,
      shortName: bp.shortName,
      country: bp.country,
      tier: bp.tier,
      clubIds,
      standings: clubIds.map((clubId) => ({
        clubId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        pts: 0,
        form: [],
      })),
      fixtures: buildLeagueFixtures(bp.id, bp.name, clubIds),
      promotionSpots: bp.promotionSpots,
      playoffSpots: 0,
      relegationSpots: bp.relegationSpots,
    });
  }

  // Pick user's starting league & club
  const targetLeague =
    leagues.find((l) => l.id === config.startingLeagueId) ??
    leagues.find((l) => l.tier === config.startingTier) ??
    leagues[0];
  const targetClubIds = targetLeague.clubIds;
  const chosenIdx =
    config.startingClubIndex !== undefined
      ? clamp(config.startingClubIndex, 0, targetClubIds.length - 1)
      : randInt(Math.floor(targetClubIds.length / 2), targetClubIds.length - 1);
  const userClubId = targetClubIds[chosenIdx];
  if (config.customClub && config.customClub.name.trim()) {
    const existing = clubs[userClubId];
    const cleanName = config.customClub.name.trim();
    const cleanShort =
      config.customClub.shortName.trim().toUpperCase().slice(0, 3) || makeShortName(cleanName);
    clubs[userClubId] = {
      ...existing,
      name: cleanName,
      shortName: cleanShort,
      primaryColor: config.customClub.primaryColor || existing.primaryColor,
      secondaryColor: config.customClub.secondaryColor || existing.secondaryColor,
      stadium: config.customClub.stadium.trim() || `${cleanName} Stadium`,
    };
  }
  const userClub = clubs[userClubId];

  // Starting OVR: max 60 (age 15-17), max 65 (age 18-20), or club-scaled / user-chosen (age > 20)
  const maxStartingOvr = config.age <= 17 ? 60 : config.age <= 20 ? 65 : 100;
  const targetStartOvr =
    config.startingOvr !== undefined
      ? clamp(Math.round(config.startingOvr), 45, maxStartingOvr)
      : undefined;
  const clubScaledBase = clamp(Math.round(userClub.ovr - 4), 52, 74);
  const baseAttrOvr =
    targetStartOvr !== undefined ? targetStartOvr : Math.min(clubScaledBase, maxStartingOvr - 2);
  const userNat = config.nationality || 'England';
  const generatedPhys = generatePhysicalProfile(config.position, userNat);
  const userHeightCm = config.heightCm ? clamp(config.heightCm, 150, 200) : generatedPhys.heightCm;
  const userWeightKg = config.weightKg ? clamp(config.weightKg, 50, 100) : generatedPhys.weightKg;
  const desiredCap = targetStartOvr ?? maxStartingOvr;
  const generatedUser = generateStartingPlayerAttributes(
    config.position,
    config.archetype,
    baseAttrOvr,
    desiredCap,
    userHeightCm,
    userWeightKg
  );
  const attr = config.customAttributes
    ? {
        pac: clamp(config.customAttributes.pac, 30, 99),
        sho: clamp(config.customAttributes.sho, 25, 99),
        pas: clamp(config.customAttributes.pas, 30, 99),
        dri: clamp(config.customAttributes.dri, 30, 99),
        def: clamp(config.customAttributes.def, 25, 99),
        phy: clamp(config.customAttributes.phy, 35, 99),
      }
    : generatedUser.attributes;
  const detailed = generatedUser.detailed;
  if (config.customAttributes) {
    const avgDelta = Math.round(
      ((attr.pac - generatedUser.attributes.pac) +
        (attr.sho - generatedUser.attributes.sho) +
        (attr.pas - generatedUser.attributes.pas) +
        (attr.dri - generatedUser.attributes.dri) +
        (attr.def - generatedUser.attributes.def) +
        (attr.phy - generatedUser.attributes.phy)) /
        6
    );
    if (avgDelta !== 0) {
      (Object.keys(detailed) as (keyof DetailedAttributes)[]).forEach((k) => {
        detailed[k] = clamp(detailed[k] + avgDelta, 25, 99);
      });
    }
  }
  let userOvr = calculateOvr(config.position, attr);
  let capGuard = 0;
  while (userOvr > desiredCap && capGuard < 40) {
    capGuard++;
    attr.pac = clamp(attr.pac - 1, 30, 99);
    attr.sho = clamp(attr.sho - 1, 25, 99);
    attr.pas = clamp(attr.pas - 1, 30, 99);
    attr.dri = clamp(attr.dri - 1, 30, 99);
    attr.def = clamp(attr.def - 1, 25, 99);
    attr.phy = clamp(attr.phy - 1, 35, 99);
    userOvr = calculateOvr(config.position, attr);
  }
  const isManagerMode = config.mode === 'MANAGER';
  const userPlayerId = uid('user');
  const userPot =
    config.potential !== undefined
      ? clamp(Math.round(config.potential), userOvr, 100)
      : randInt(90, 100);
  const userDevRate =
    config.developmentRate !== undefined
      ? clamp(Number(config.developmentRate.toFixed(2)), 0.5, 1.5)
      : Number((randInt(100, 150) / 100).toFixed(2));
  const userPlayer: Player = {
    id: userPlayerId,
    name: config.playerName.trim() || 'Alex Mercer',
    nationality: userNat,
    age: config.age,
    heightCm: userHeightCm,
    weightKg: userWeightKg,
    position: config.position,
    archetype: config.archetype,
    playstyle: config.playstyle ?? pick(PLAYSTYLES),
    ovr: userOvr,
    pot: userPot,
    seasonStartOvr: userOvr,
    developmentRate: userDevRate,
    attributes: attr,
    detailed,
    clubId: userClubId,
    wage: calculateWeeklyWage(userOvr, config.age, config.position),
    value: calculateMarketValue(userOvr, config.age, config.position, userPot),
    contractYears: 3,
    form: 75,
    stamina: 100,
    seasonGoals: 0,
    seasonAssists: 0,
    seasonApps: 0,
    seasonRatingSum: 0,
    seasonMotm: 0,
    isUser: true,
  };

  if (!isManagerMode) {
    players[userPlayerId] = userPlayer;
    userClub.playerIds.push(userPlayerId);
  }

  const squadRole: SquadRole =
    userOvr >= userClub.ovr ? 'Important' : userOvr >= userClub.ovr - 4 ? 'Rotation' : 'Prospect';
  const depth = isManagerMode
    ? { depthRank: 1, totalAtPosition: 1, starterOvr: userOvr, label: '1st Choice' }
    : getPositionalDepth(players, userClub, userPlayer);
  const baseTrust = squadRole === 'Important' ? 68 : squadRole === 'Rotation' ? 55 : 42;
  const depthTrustOffset =
    depth.depthRank === 1 ? 8 : depth.depthRank === 2 ? 0 : -6 * (depth.depthRank - 1);

  const career: PlayerCareerState = {
    playerId: isManagerMode ? '' : userPlayerId,
    squadRole,
    managerTrust: clamp(baseTrust + depthTrustOffset, 15, 95),
    morale: 78,
    fanPopularity: 35,
    xp: 0,
    xpToNext: 100,
    skillPoints: 3,
    trainedThisWeek: false,
    transferRequested: false,
    loanRequested: false,
    pendingOffers: [],
    history: [],
    trophies: [],
    careerGoals: 0,
    careerAssists: 0,
    careerApps: 0,
    bankBalance: userPlayer.wage * 2,
    ownedItems: [],
    peakOvr: userOvr,
    seasonsAtClub: 1,
    intlCaps: 0,
    intlGoals: 0,
    intlAssists: 0,
    achievedMilestones: [],
    records: {
      mostGoalsInSeason: 0,
      mostAssistsInSeason: 0,
      bestMatchRating: 0,
      hatTricks: 0,
      currentScoringStreak: 0,
      bestScoringStreak: 0,
    },
  };

  // Domestic Cups for every nation
  const domesticCups = buildAllDomesticCups(leagues);
  const domesticCup = domesticCups.find((c) => c.country === userClub.country) ?? domesticCups[0];

  // All 3 UEFA-style Continental Cups (Champions, Europa, Conference)
  const continentalCups = buildAllUefaCups((lid, start, end) =>
    (leagues.find((l) => l.id === lid)?.clubIds ?? []).slice(start, end)
  );
  const continentalCup = continentalCups[0];

  // National Teams, International Breaks & 2026 World Cup
  const nationalTeamIds = ensureNationalTeams(clubs, players, userNat);
  const startSeason = 2026;
  const internationalFixtures = buildInternationalFixtures(startSeason, nationalTeamIds);
  const worldCup = isWorldCupYear(startSeason) ? buildWorldCup(nationalTeamIds) : undefined;
  const clubWorldCup = isClubWorldCupYear(startSeason)
    ? buildClubWorldCup((lid, start, end) => (leagues.find((l) => l.id === lid)?.clubIds ?? []).slice(start, end))
    : undefined;

  const startingXiIds = [...userClub.playerIds]
    .sort((a, b) => (players[b]?.ovr ?? 0) - (players[a]?.ovr ?? 0))
    .slice(0, 11);
  const userLeagueObj = leagues.find((l) => l.clubIds.includes(userClub.id));
  const preseasonFixtures = buildPreseasonFixtures(userClub.id, clubs);
  const boardObjective = isManagerMode ? generateBoardObjective(userClub, userLeagueObj) : undefined;

  return {
    season: startSeason,
    currentWeek: 1,
    totalWeeks: SEASON_SCHEDULE.totalWeeks,
    currentDay: 1,
    totalDays: SEASON_SCHEDULE.totalDays,
    phase: 'REGULAR_SEASON',
    clubs,
    players,
    leagues,
    domesticCup,
    domesticCups,
    continentalCup,
    continentalCups,
    internationalFixtures,
    worldCup,
    clubWorldCup,
    preseasonFixtures,
    mode: isManagerMode ? 'MANAGER' : 'PLAYER',
    career,
    managerCareer: isManagerMode
      ? {
          clubId: userClub.id,
          managerName: config.playerName.trim() || 'Alex Mercer',
          managerNationality: userNat,
          managerReputation: clamp(Math.round(config.managerReputation ?? 40), 0, 100),
          boardConfidence: 70,
          boardObjective,
          jobOffers: [],
          trophies: [],
          history: [],
          youthProspects: [],
          scoutedThisSeason: false,
          startingXiIds,
        }
      : undefined,
    news: [
      {
        id: uid('news'),
        week: 1,
        season: startSeason,
        category: 'CAREER',
        headline: isManagerMode
          ? `${config.playerName.trim() || 'Alex Mercer'} appointed manager of ${userClub.name}!`
          : `${userPlayer.name} signs for ${userClub.name}!`,
        body: isManagerMode
          ? `${userClub.name} (${targetLeague.name}) have named ${config.playerName.trim() || 'Alex Mercer'} as their new head coach ahead of the ${startSeason} season.`
          : `Promising ${userPlayer.age}-year-old ${userPlayer.position} ${userPlayer.name} has joined ${userClub.name} (${targetLeague.name}) on a 3-year deal ahead of the ${startSeason} World Cup year.`,
      },
    ],
  };
}
