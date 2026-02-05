/** Predefined game scenarios */

import { MapConfig } from '../types/grid';

export interface Scenario {
  id: string;
  name: string;
  description: string;
  mapConfig: MapConfig;
  startYear: number;
  startCash: number;
  objectives: ScenarioObjective[];
  aiCompanies: number;
}

export interface ScenarioObjective {
  type: 'net_worth' | 'connect_cities' | 'deliver_cargo' | 'build_track';
  target: number;
  description: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'eastern_seaboard',
    name: 'Eastern Seaboard',
    description: 'Build a railroad empire along the eastern coast. Connect the major cities and deliver goods to growing populations.',
    mapConfig: {
      width: 120,
      height: 120,
      seed: 1830,
      waterLevel: 0.35,
      forestDensity: 0.3,
      hilliness: 0.3,
    },
    startYear: 1830,
    startCash: 500000,
    objectives: [
      { type: 'net_worth', target: 2000000, description: 'Reach $2,000,000 net worth' },
      { type: 'connect_cities', target: 5, description: 'Connect 5 cities by rail' },
    ],
    aiCompanies: 1,
  },
  {
    id: 'gold_rush',
    name: 'Gold Rush',
    description: 'The California Gold Rush is on! Build railroads through mountains to connect mining towns with coastal ports.',
    mapConfig: {
      width: 120,
      height: 120,
      seed: 1849,
      waterLevel: 0.25,
      forestDensity: 0.2,
      hilliness: 0.6,
    },
    startYear: 1849,
    startCash: 300000,
    objectives: [
      { type: 'deliver_cargo', target: 5000, description: 'Deliver 5,000 tons of cargo' },
      { type: 'build_track', target: 200, description: 'Build 200 miles of track' },
    ],
    aiCompanies: 2,
  },
  {
    id: 'free_play',
    name: 'Free Play',
    description: 'No objectives, no time pressure. Build your dream railroad empire at your own pace.',
    mapConfig: {
      width: 120,
      height: 120,
      seed: 42,
      waterLevel: 0.3,
      forestDensity: 0.25,
      hilliness: 0.4,
    },
    startYear: 1830,
    startCash: 1000000,
    objectives: [],
    aiCompanies: 0,
  },
];

/** City names pool for procedural generation */
export const CITY_NAMES = [
  'Springfield', 'Millville', 'Riverside', 'Georgetown', 'Fairfield',
  'Burlington', 'Lancaster', 'Portland', 'Oakland', 'Clinton',
  'Greenville', 'Winchester', 'Bridgeport', 'Chester', 'Halifax',
  'Dover', 'Salem', 'Bradford', 'Newton', 'Ashland',
  'Canton', 'Troy', 'Warren', 'Oxford', 'Madison',
  'Franklin', 'Monroe', 'Jackson', 'Marion', 'Clayton',
];
