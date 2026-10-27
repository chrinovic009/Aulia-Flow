import { create } from 'zustand';

export type DepotMovement = { id: string; date: string; type: string; reference: string; product: string; quantity: number; location: string; note: string };
export type DepotReturn = { id: string; date: string; driver: string; reusable: number; damaged: number; receiptCode: string };
export type DepotCount = { id: string; date: string; product: string; opening: number; received: number; dispatched: number; damaged: number; theoretical: number; physical: number; variance: number };

type DepotState = {
  balances: Record<string, number>;
  receivedLots: string[];
  movements: DepotMovement[];
  returns: DepotReturn[];
  counts: DepotCount[];
  damages: Record<string, number>;
  receiveLot: (lot: { lotNumber: string; product: string; quantity: number }, location: string, damaged: number, note: string) => boolean;
  addDamage: (product: string, quantity: number, note: string) => void;
  dispatchStock: (product: string, quantity: number) => boolean;
  addReturn: (driver: string, reusable: number, damaged: number) => void;
  addMovement: (entry: Omit<DepotMovement, 'id' | 'date'>) => void;
  saveCount: (entry: Omit<DepotCount, 'id' | 'date' | 'variance'>) => void;
};

function now(): string {
  return new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export const useDepotStore = create<DepotState>((set, get) => ({
  balances: { 'Sachet 500 ml': 0, 'Bouteille 1,5 L': 0, 'Bouteille 600 ml': 0, 'Bouteille 350 ml': 0, Recharge: 0, 'Bidon 20 L': 0 },
  receivedLots: [],
  movements: [],
  returns: [],
  counts: [],
  damages: {},
  receiveLot: (lot, location, damaged, note) => {
    if (get().receivedLots.includes(lot.lotNumber) || !Number.isInteger(damaged) || damaged < 0 || damaged > lot.quantity) return false;
    const accepted = lot.quantity - damaged;
    set((state) => ({
      balances: { ...state.balances, [lot.product]: (state.balances[lot.product] ?? 0) + accepted },
      receivedLots: [...state.receivedLots, lot.lotNumber],
      damages: { ...state.damages, [lot.product]: (state.damages[lot.product] ?? 0) + damaged },
      movements: [{ id: `DEP-${Date.now()}`, date: now(), type: 'Réception Production', reference: lot.lotNumber, product: lot.product, quantity: accepted, location, note: damaged ? `${damaged} avarié(s) · ${note}` : note }, ...state.movements]
    }));
    return true;
  },
  addDamage: (product, quantity, note) => set((state) => ({
    balances: { ...state.balances, [product]: Math.max(0, (state.balances[product] ?? 0) - quantity) },
    damages: { ...state.damages, [product]: (state.damages[product] ?? 0) + quantity },
    movements: [{ id: `DEP-${Date.now()}`, date: now(), type: 'Avarie dépôt', reference: 'Déclaration de shift', product, quantity: -quantity, location: 'Plancher dépôt', note }, ...state.movements]
  })),
  dispatchStock: (product, quantity) => {
    const available = get().balances[product] ?? 0;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > available) return false;
    set((state) => ({
      balances: { ...state.balances, [product]: (state.balances[product] ?? 0) - quantity },
      movements: [{ id: `DEP-${Date.now()}`, date: now(), type: 'Chargement quai', reference: 'Bon de chargement', product, quantity: -quantity, location: 'Quai expédition', note: 'Chargement confirmé par le responsable du dépôt' }, ...state.movements]
    }));
    return true;
  },
  addReturn: (driver, reusable, damaged) => set((state) => ({
    returns: [{ id: `RET-${Date.now()}`, date: now(), driver, reusable, damaged, receiptCode: `REC-VID-${Date.now().toString().slice(-6)}` }, ...state.returns]
  })),
  addMovement: (entry) => set((state) => ({ movements: [{ ...entry, id: `DEP-${Date.now()}`, date: now() }, ...state.movements] })),
  saveCount: (entry) => set((state) => ({
    counts: [{ ...entry, id: `INV-${Date.now()}`, date: now(), variance: entry.physical - entry.theoretical }, ...state.counts]
  }))
}));
