/** Train car definitions */

import { CarType, TrainCar } from '../types/train';

export interface CarDefinition {
  type: CarType;
  name: string;
  capacity: number; // units of cargo
  weight: number; // empty weight (affects train speed)
  cost: number;
  cargoTypes: string[]; // compatible cargo types
}

export const CAR_DEFINITIONS: CarDefinition[] = [
  {
    type: CarType.PASSENGER,
    name: 'Passenger Car',
    capacity: 40,
    weight: 30,
    cost: 5000,
    cargoTypes: ['passengers'],
  },
  {
    type: CarType.MAIL,
    name: 'Mail Car',
    capacity: 20,
    weight: 15,
    cost: 3000,
    cargoTypes: ['mail'],
  },
  {
    type: CarType.FREIGHT,
    name: 'Freight Car',
    capacity: 50,
    weight: 20,
    cost: 3000,
    cargoTypes: ['goods', 'steel', 'lumber', 'grain'],
  },
  {
    type: CarType.COAL_CAR,
    name: 'Coal Hopper',
    capacity: 60,
    weight: 25,
    cost: 2500,
    cargoTypes: ['coal', 'iron'],
  },
  {
    type: CarType.TANKER,
    name: 'Tank Car',
    capacity: 40,
    weight: 20,
    cost: 4000,
    cargoTypes: ['oil', 'beer'],
  },
  {
    type: CarType.LIVESTOCK,
    name: 'Livestock Car',
    capacity: 30,
    weight: 18,
    cost: 3500,
    cargoTypes: ['livestock'],
  },
  {
    type: CarType.REFRIGERATED,
    name: 'Refrigerated Car',
    capacity: 35,
    weight: 25,
    cost: 6000,
    cargoTypes: ['food'],
  },
  {
    type: CarType.FLATBED,
    name: 'Flatbed Car',
    capacity: 45,
    weight: 15,
    cost: 2000,
    cargoTypes: ['lumber', 'steel', 'goods'],
  },
];

/** Create a new train car instance from a definition */
export function createCar(definition: CarDefinition): TrainCar {
  return {
    id: `car_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: definition.type,
    capacity: definition.capacity,
    cargo: [],
    weight: definition.weight,
    cost: definition.cost,
  };
}
