import { create } from 'zustand';

export type ProductionLot = {
  lotNumber: string;
  date: string;
  time: string;
  shift: string;
  line: string;
  product: string;
  quantity: number;
  status: 'En cours' | 'Terminé';
};

export type Consumable = { name: string; quantity: number; unit: string; minimum: number };
export type ScrapRecord = { id: string; date: string; line: string; type: string; quantity: number; cause: string };
export type QualityRecord = { id: string; date: string; ph: number; conductivity: number; bacteriology: string; operator: string };
export type DowntimeRecord = { id: string; date: string; line: string; reason: string; minutes: number; comment: string };
export type SupplyRequest = { id: string; item: string; quantity: number; unit: string; status: string };

type NewLot = Omit<ProductionLot, 'lotNumber' | 'status'>;

type ProductionState = {
  lots: ProductionLot[];
  consumables: Consumable[];
  scraps: ScrapRecord[];
  quality: QualityRecord[];
  downtimes: DowntimeRecord[];
  supplyRequests: SupplyRequest[];
  addLot: (lot: NewLot) => { lot?: ProductionLot; error?: string };
  addScrap: (entry: Omit<ScrapRecord, 'id'>) => void;
  addQuality: (entry: Omit<QualityRecord, 'id'>) => void;
  addDowntime: (entry: Omit<DowntimeRecord, 'id'>) => void;
  addSupplyRequest: (entry: Omit<SupplyRequest, 'id' | 'status'>) => void;
  setSupplyRequestStatus: (id: string, status: string) => void;
  receiveConsumable: (name: string, quantity: number) => void;
  issueConsumable: (name: string, quantity: number) => boolean;
};

const initialConsumables: Consumable[] = [];

const litersPerUnit: Record<string, number> = {
  'Sachet 500 ml': 0.5,
  'Bouteille 1,5 L': 1.5,
  'Bouteille 600 ml': 0.6,
  'Bouteille 350 ml': 0.35,
  Recharge: 18.9,
  'Bidon 20 L': 20
};

function consumableUsage(product: string, quantity: number): Record<string, number> {
  const packageFilm = Math.ceil(quantity / 48);
  if (product === 'Sachet 500 ml') return { 'Film sachet 500 ml': quantity, 'Chlore de traitement': Math.ceil(quantity * 0.0005) };
  if (product === 'Recharge') return { 'Bouchons 28 mm': quantity, 'Chlore de traitement': Math.ceil(quantity * 0.0189) };
  if (product === 'Bidon 20 L') return { 'Bouchons 28 mm': quantity, 'Étiquettes bouteille': quantity, 'Film étirable': packageFilm, 'Chlore de traitement': Math.ceil(quantity * 0.02) };
  const volume = litersPerUnit[product] ?? 0;
  return { 'Préformes PET': quantity, 'Bouchons 28 mm': quantity, 'Étiquettes bouteille': quantity, 'Film étirable': packageFilm, 'Chlore de traitement': Math.ceil(quantity * volume * 0.001) };
}

export const useProductionStore = create<ProductionState>((set, get) => ({
  lots: [],
  consumables: initialConsumables,
  scraps: [],
  quality: [],
  downtimes: [],
  supplyRequests: [],
  addLot: (input) => {
    const current = get();
    const usage = consumableUsage(input.product, input.quantity);
    const lacking = Object.entries(usage).find(([name, amount]) => (current.consumables.find((item) => item.name === name)?.quantity ?? 0) < amount);
    if (lacking) return { error: `Stock insuffisant : ${lacking[0]}` };
    const dateKey = input.date.replace(/-/g, '');
    const sequence = current.lots.filter((item) => item.date === input.date).length + 1;
    const lot: ProductionLot = { ...input, lotNumber: `LOT-${dateKey}-${String(sequence).padStart(2, '0')}`, status: 'Terminé' };
    set((state) => ({
      lots: [lot, ...state.lots],
      consumables: state.consumables.map((item) => ({ ...item, quantity: Math.max(0, item.quantity - (usage[item.name] ?? 0)) }))
    }));
    return { lot };
  },
  addScrap: (entry) => set((state) => ({ scraps: [{ ...entry, id: `RB-${Date.now()}` }, ...state.scraps] })),
  addQuality: (entry) => set((state) => ({ quality: [{ ...entry, id: `QC-${Date.now()}` }, ...state.quality] })),
  addDowntime: (entry) => set((state) => ({ downtimes: [{ ...entry, id: `ST-${Date.now()}` }, ...state.downtimes] })),
  addSupplyRequest: (entry) => set((state) => ({ supplyRequests: [{ ...entry, id: `APP-${Date.now()}`, status: 'À traiter par le magasin' }, ...state.supplyRequests] })),
  setSupplyRequestStatus: (id, status) => set((state) => ({ supplyRequests: state.supplyRequests.map((request) => request.id === id ? { ...request, status } : request) })),
  receiveConsumable: (name, quantity) => set((state) => ({ consumables: state.consumables.map((item) => item.name === name ? { ...item, quantity: item.quantity + quantity } : item) })),
  issueConsumable: (name, quantity) => {
    const available = get().consumables.find((item) => item.name === name)?.quantity ?? 0;
    if (quantity > available) return false;
    set((state) => ({ consumables: state.consumables.map((item) => item.name === name ? { ...item, quantity: item.quantity - quantity } : item) }));
    return true;
  }
}));
