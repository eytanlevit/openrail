/** Company and stock market types */

export interface Company {
  id: string;
  name: string;
  color: string; // company color for trains and track
  cash: number;
  revenue: number; // total lifetime revenue
  expenses: number; // total lifetime expenses
  monthlyRevenue: number;
  monthlyExpenses: number;
  bonds: number; // debt from bonds
  bondInterestRate: number; // annual rate
  trainIds: string[];
  stationIds: string[];
  trackCount: number;
  isPlayer: boolean;
  isAI: boolean;
  netWorth: number; // cash + assets - bonds
}

export interface Stock {
  companyId: string;
  price: number;
  shares: number; // total shares outstanding
  volume: number; // monthly trading volume
  history: number[]; // price history (last 24 months)
}

export interface ShareHolding {
  companyId: string;
  shares: number;
  avgPurchasePrice: number;
}

export interface PlayerCompany extends Company {
  isPlayer: true;
  shareholdings: ShareHolding[]; // shares in other companies
  personalCash: number; // separate from company treasury
}

export interface AICompany extends Company {
  isAI: true;
  aggressiveness: number; // 0-1, how aggressively AI expands
  routeEvalThreshold: number; // min projected ROI to build
}

export const COMPANY_COLORS = [
  '#E74C3C', // Red (player default)
  '#3498DB', // Blue
  '#2ECC71', // Green
  '#F39C12', // Orange
  '#9B59B6', // Purple
  '#1ABC9C', // Teal
  '#E67E22', // Dark orange
  '#34495E', // Dark blue-gray
];
