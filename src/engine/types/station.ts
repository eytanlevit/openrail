/** Station types */

import { GridPosition } from './grid';
import { CargoType } from './economy';

export enum StationType {
  DEPOT = 'depot',       // Small, 1 platform, 3-tile radius
  STATION = 'station',   // Medium, 2 platforms, 5-tile radius
  TERMINAL = 'terminal', // Large, 4 platforms, 8-tile radius
}

export const STATION_CONFIG: Record<StationType, {
  cost: number;
  maintenance: number;
  platforms: number;
  serviceRadius: number;
  maxCargo: number;
}> = {
  [StationType.DEPOT]: {
    cost: 5000,
    maintenance: 200,
    platforms: 1,
    serviceRadius: 3,
    maxCargo: 200,
  },
  [StationType.STATION]: {
    cost: 15000,
    maintenance: 500,
    platforms: 2,
    serviceRadius: 5,
    maxCargo: 500,
  },
  [StationType.TERMINAL]: {
    cost: 40000,
    maintenance: 1200,
    platforms: 4,
    serviceRadius: 8,
    maxCargo: 1500,
  },
};

export interface Station {
  id: string;
  name: string;
  type: StationType;
  position: GridPosition;
  ownerId: string; // company ID
  trackIds: string[]; // tracks connected to this station
  cargo: Map<CargoType, number>; // cargo waiting at station
  serviceRadius: number;
  /** IDs of industries/cities within service radius */
  servedIndustryIds: string[];
  servedCityIds: string[];
  /** Monthly stats */
  monthlyRevenue: number;
  monthlyCargoHandled: number;
}
