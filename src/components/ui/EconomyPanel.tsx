'use client';

import React, { useState } from 'react';
import { useGameContext } from '@/context/GameContext';

type TabId = 'overview' | 'revenue' | 'expenses';

export default function EconomyPanel() {
  const { showEconomyPanel, setShowEconomyPanel, gameStateRef, money } = useGameContext();
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  if (!showEconomyPanel) return null;

  const state = gameStateRef.current;
  if (!state) return null;

  const company = state.companies.find(c => c.id === state.playerCompanyId);
  if (!company) return null;

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'revenue', label: 'Revenue' },
    { id: 'expenses', label: 'Expenses' },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
      <div className="bg-gray-900 border border-gray-700 rounded-lg w-[480px] max-h-[70vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-3 border-b border-gray-700">
          <h2 className="text-white font-bold text-sm">Financial Report</h2>
          <button onClick={() => setShowEconomyPanel(false)} className="text-gray-400 hover:text-white">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-700">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Cash" value={`$${company.cash.toLocaleString()}`} color="text-green-400" />
                <StatCard label="Net Worth" value={`$${company.netWorth.toLocaleString()}`} color="text-amber-400" />
                <StatCard label="Monthly Revenue" value={`$${company.monthlyRevenue.toLocaleString()}`} color="text-green-400" />
                <StatCard label="Monthly Expenses" value={`$${company.monthlyExpenses.toLocaleString()}`} color="text-red-400" />
                <StatCard label="Bonds (Debt)" value={`$${company.bonds.toLocaleString()}`} color="text-red-400" />
                <StatCard label="Economy" value={state.economy.cycle.toUpperCase()} color="text-blue-400" />
              </div>
              <div className="text-gray-400 text-[10px] mt-2">
                Trains: {company.trainIds.length} · Stations: {company.stationIds.length} · Track: {company.trackCount} pieces
              </div>
            </div>
          )}

          {activeTab === 'revenue' && (
            <div className="space-y-2">
              <h3 className="text-gray-300 text-xs font-medium">Recent Deliveries</h3>
              {state.deliveries.length === 0 ? (
                <div className="text-gray-500 text-xs py-4 text-center">No deliveries yet</div>
              ) : (
                state.deliveries.slice(-20).reverse().map((d, i) => (
                  <div key={i} className="flex justify-between text-[10px] py-1 border-b border-gray-800">
                    <span className="text-gray-300">{d.amount}× {d.cargoType}</span>
                    <span className="text-gray-500">{d.distance} tiles</span>
                    <span className="text-green-400 font-mono">+${d.revenue.toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'expenses' && (
            <div className="space-y-2">
              <h3 className="text-gray-300 text-xs font-medium">Monthly Expenses Breakdown</h3>
              <ExpenseRow label="Train Maintenance" value={company.trainIds.length * 500} />
              <ExpenseRow label="Track Maintenance" value={company.trackCount * 50} />
              <ExpenseRow label="Station Upkeep" value={company.stationIds.length * 400} />
              <ExpenseRow label="Bond Interest" value={Math.round(company.bonds * company.bondInterestRate / 12)} />
              <div className="border-t border-gray-600 pt-1 mt-2">
                <ExpenseRow
                  label="Total Monthly"
                  value={
                    company.trainIds.length * 500 +
                    company.trackCount * 50 +
                    company.stationIds.length * 400 +
                    Math.round(company.bonds * company.bondInterestRate / 12)
                  }
                  bold
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-gray-800 rounded-lg p-3">
      <div className="text-gray-400 text-[10px]">{label}</div>
      <div className={`${color} text-sm font-mono font-bold mt-0.5`}>{value}</div>
    </div>
  );
}

function ExpenseRow({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between text-[10px] py-1 ${bold ? 'font-bold' : ''}`}>
      <span className={bold ? 'text-white' : 'text-gray-300'}>{label}</span>
      <span className="text-red-400 font-mono">-${value.toLocaleString()}/mo</span>
    </div>
  );
}
