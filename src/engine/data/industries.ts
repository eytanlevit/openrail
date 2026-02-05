/** Industry definitions and supply chain configuration */

import { IndustryType, IndustryDefinition, CargoType } from '../types/economy';

export const INDUSTRY_DEFINITIONS: IndustryDefinition[] = [
  // Primary industries (produce from terrain)
  {
    type: IndustryType.COAL_MINE,
    name: 'Coal Mine',
    inputs: [],
    outputs: [{ cargo: CargoType.COAL, amount: 30 }],
    preferredTerrain: ['hills', 'mountain'],
    cost: 50000,
  },
  {
    type: IndustryType.IRON_MINE,
    name: 'Iron Mine',
    inputs: [],
    outputs: [{ cargo: CargoType.IRON, amount: 20 }],
    preferredTerrain: ['hills', 'mountain'],
    cost: 60000,
  },
  {
    type: IndustryType.LUMBER_MILL,
    name: 'Lumber Mill',
    inputs: [],
    outputs: [{ cargo: CargoType.LUMBER, amount: 25 }],
    preferredTerrain: ['forest'],
    cost: 30000,
  },
  {
    type: IndustryType.FARM,
    name: 'Farm',
    inputs: [],
    outputs: [{ cargo: CargoType.GRAIN, amount: 35 }],
    preferredTerrain: ['grass'],
    cost: 20000,
  },
  {
    type: IndustryType.RANCH,
    name: 'Ranch',
    inputs: [],
    outputs: [{ cargo: CargoType.LIVESTOCK, amount: 15 }],
    preferredTerrain: ['grass', 'desert'],
    cost: 25000,
  },
  {
    type: IndustryType.OIL_WELL,
    name: 'Oil Well',
    inputs: [],
    outputs: [{ cargo: CargoType.OIL, amount: 20 }],
    preferredTerrain: ['desert', 'sand'],
    cost: 80000,
  },
  {
    type: IndustryType.QUARRY,
    name: 'Quarry',
    inputs: [],
    outputs: [{ cargo: CargoType.IRON, amount: 15 }],
    preferredTerrain: ['mountain'],
    cost: 45000,
  },

  // Secondary industries (process primary goods)
  {
    type: IndustryType.STEEL_MILL,
    name: 'Steel Mill',
    inputs: [
      { cargo: CargoType.COAL, amount: 15 },
      { cargo: CargoType.IRON, amount: 15 },
    ],
    outputs: [{ cargo: CargoType.STEEL, amount: 20 }],
    preferredTerrain: ['grass', 'hills'],
    cost: 100000,
  },
  {
    type: IndustryType.FACTORY,
    name: 'Factory',
    inputs: [{ cargo: CargoType.STEEL, amount: 10 }],
    outputs: [{ cargo: CargoType.GOODS, amount: 25 }],
    preferredTerrain: ['grass'],
    cost: 80000,
  },
  {
    type: IndustryType.BREWERY,
    name: 'Brewery',
    inputs: [{ cargo: CargoType.GRAIN, amount: 15 }],
    outputs: [{ cargo: CargoType.BEER, amount: 20 }],
    preferredTerrain: ['grass'],
    cost: 40000,
  },
  {
    type: IndustryType.FOOD_PROCESSING,
    name: 'Food Processing Plant',
    inputs: [
      { cargo: CargoType.GRAIN, amount: 10 },
      { cargo: CargoType.LIVESTOCK, amount: 10 },
    ],
    outputs: [{ cargo: CargoType.FOOD, amount: 25 }],
    preferredTerrain: ['grass'],
    cost: 50000,
  },
  {
    type: IndustryType.REFINERY,
    name: 'Oil Refinery',
    inputs: [{ cargo: CargoType.OIL, amount: 15 }],
    outputs: [{ cargo: CargoType.GOODS, amount: 15 }],
    preferredTerrain: ['sand', 'grass'],
    cost: 120000,
  },
  {
    type: IndustryType.TEXTILE_MILL,
    name: 'Textile Mill',
    inputs: [{ cargo: CargoType.LIVESTOCK, amount: 10 }],
    outputs: [{ cargo: CargoType.GOODS, amount: 15 }],
    preferredTerrain: ['grass'],
    cost: 45000,
  },
  {
    type: IndustryType.PAPER_MILL,
    name: 'Paper Mill',
    inputs: [{ cargo: CargoType.LUMBER, amount: 15 }],
    outputs: [{ cargo: CargoType.GOODS, amount: 10 }],
    preferredTerrain: ['forest', 'grass'],
    cost: 55000,
  },
];

/** Get definition for an industry type */
export function getIndustryDefinition(type: IndustryType): IndustryDefinition {
  const def = INDUSTRY_DEFINITIONS.find(d => d.type === type);
  if (!def) throw new Error(`Unknown industry type: ${type}`);
  return def;
}

/** Get all primary industries (no inputs required) */
export function getPrimaryIndustries(): IndustryDefinition[] {
  return INDUSTRY_DEFINITIONS.filter(d => d.inputs.length === 0);
}

/** Get all secondary industries (require inputs) */
export function getSecondaryIndustries(): IndustryDefinition[] {
  return INDUSTRY_DEFINITIONS.filter(d => d.inputs.length > 0);
}

/** Supply chain: which industries produce cargo that other industries need */
export const SUPPLY_CHAINS: Array<{
  source: IndustryType;
  cargo: CargoType;
  destination: IndustryType;
}> = [
  { source: IndustryType.COAL_MINE, cargo: CargoType.COAL, destination: IndustryType.STEEL_MILL },
  { source: IndustryType.IRON_MINE, cargo: CargoType.IRON, destination: IndustryType.STEEL_MILL },
  { source: IndustryType.STEEL_MILL, cargo: CargoType.STEEL, destination: IndustryType.FACTORY },
  { source: IndustryType.FARM, cargo: CargoType.GRAIN, destination: IndustryType.BREWERY },
  { source: IndustryType.FARM, cargo: CargoType.GRAIN, destination: IndustryType.FOOD_PROCESSING },
  { source: IndustryType.RANCH, cargo: CargoType.LIVESTOCK, destination: IndustryType.FOOD_PROCESSING },
  { source: IndustryType.RANCH, cargo: CargoType.LIVESTOCK, destination: IndustryType.TEXTILE_MILL },
  { source: IndustryType.OIL_WELL, cargo: CargoType.OIL, destination: IndustryType.REFINERY },
  { source: IndustryType.LUMBER_MILL, cargo: CargoType.LUMBER, destination: IndustryType.PAPER_MILL },
];

/** City demand configuration: what cargo cities consume */
export const CITY_DEMAND_PER_1000_POP: Record<string, number> = {
  [CargoType.PASSENGERS]: 10,
  [CargoType.MAIL]: 5,
  [CargoType.GOODS]: 8,
  [CargoType.FOOD]: 6,
  [CargoType.BEER]: 3,
  [CargoType.COAL]: 2, // heating
};
