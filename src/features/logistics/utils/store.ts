import { create } from 'zustand';
import type { Consumable } from '@/features/production/utils/store';

export type Shipment = {
  id: string;
  customer: string;
  product: string;
  quantity: number;
  financeStatus: 'Paiement reçu' | 'Crédit autorisé' | 'En attente de paiement';
  status: 'En attente Finance' | 'Validé pour chargement' | 'Parti';
  vehicle: string;
  driver: string;
  departure?: string;
  securityCode: string;
};

export type WarehouseMovement = { id: string; date: string; kind: string; reference: string; item: string; quantity: number; by: string };
export type ConsignmentReturn = { id: string; date: string; source: string; good: number; damaged: number; note: string };
export type InventoryCount = { id: string; date: string; product: string; expected: number; counted: number; variance: number; by: string };

type ShipmentInput = Partial<Pick<Shipment, 'vehicle' | 'driver' | 'quantity'>>;
type LogisticsState = {
  shipments: Shipment[];
  finishedAdjustments: Record<string, number>;
  movements: WarehouseMovement[];
  returns: ConsignmentReturn[];
  inventoryCounts: InventoryCount[];
  dispatched: Record<string, number>;
  warehouseInputs: Consumable[];
  updateShipment: (id: string, update: ShipmentInput) => void;
  dispatchShipment: (id: string) => boolean;
  addMovement: (movement: Omit<WarehouseMovement, 'id' | 'date'>) => void;
  receiveWarehouseInput: (name: string, quantity: number) => void;
  issueWarehouseInput: (name: string, quantity: number) => boolean;
  addConsignmentReturn: (item: Omit<ConsignmentReturn, 'id' | 'date'>) => void;
  recordInventoryCount: (entry: Omit<InventoryCount, 'id' | 'date' | 'variance'>) => void;
};

export const finishedStockBase: Record<string, number> = {
  'Sachet 500 ml': 0,
  'Bouteille 1,5 L': 0,
  'Bouteille 600 ml': 0,
  'Bouteille 350 ml': 0,
  Recharge: 0,
  'Bidon 20 L': 0
};

const initialWarehouseInputs: Consumable[] = [
  { name: 'Préformes PET', quantity: 0, unit: 'unités', minimum: 0 },
  { name: 'Bouchons 28 mm', quantity: 0, unit: 'unités', minimum: 0 },
  { name: 'Étiquettes bouteille', quantity: 0, unit: 'unités', minimum: 0 },
  { name: 'Film étirable', quantity: 0, unit: 'kg', minimum: 0 },
  { name: 'Film sachet 500 ml', quantity: 0, unit: 'unités', minimum: 0 },
  { name: 'Chlore de traitement', quantity: 0, unit: 'L', minimum: 0 },
  { name: 'Cartouches filtrantes', quantity: 0, unit: 'unités', minimum: 0 },
  { name: 'Réactifs laboratoire', quantity: 0, unit: 'tests', minimum: 0 },
  { name: 'Palettes en bois', quantity: 0, unit: 'unités', minimum: 0 }
];

function timestamp() {
  return new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export const useLogisticsStore = create<LogisticsState>((set, get) => ({
  shipments: [],
  finishedAdjustments: {},
  movements: [],
  returns: [],
  inventoryCounts: [],
  dispatched: {},
  warehouseInputs: initialWarehouseInputs,
  updateShipment: (id, update) => set((state) => ({ shipments: state.shipments.map((shipment) => shipment.id === id ? { ...shipment, ...update } : shipment) })),
  dispatchShipment: (id) => {
    const shipment = get().shipments.find((item) => item.id === id);
    if (!shipment || shipment.status !== 'Validé pour chargement' || !shipment.vehicle.trim() || !shipment.driver.trim()) return false;
    const departure = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    set((state) => ({
      shipments: state.shipments.map((item) => item.id === id ? { ...item, status: 'Parti', departure } : item),
      dispatched: { ...state.dispatched, [shipment.product]: (state.dispatched[shipment.product] ?? 0) + shipment.quantity },
      movements: [{ id: `MV-${Date.now()}`, date: timestamp(), kind: 'Sortie camion', reference: shipment.id, item: shipment.product, quantity: shipment.quantity, by: shipment.driver }, ...state.movements]
    }));
    return true;
  },
  addMovement: (movement) => set((state) => ({ movements: [{ ...movement, id: `MV-${Date.now()}`, date: timestamp() }, ...state.movements] })),
  receiveWarehouseInput: (name, quantity) => set((state) => ({ warehouseInputs: state.warehouseInputs.map((item) => item.name === name ? { ...item, quantity: item.quantity + quantity } : item) })),
  issueWarehouseInput: (name, quantity) => {
    const available = get().warehouseInputs.find((item) => item.name === name)?.quantity ?? 0;
    if (quantity > available) return false;
    set((state) => ({ warehouseInputs: state.warehouseInputs.map((item) => item.name === name ? { ...item, quantity: item.quantity - quantity } : item) }));
    return true;
  },
  addConsignmentReturn: (item) => set((state) => ({ returns: [{ ...item, id: `RET-${Date.now()}`, date: timestamp() }, ...state.returns] })),
  recordInventoryCount: (entry) => set((state) => ({
    inventoryCounts: [{ ...entry, id: `INV-${Date.now()}`, date: timestamp(), variance: entry.counted - entry.expected }, ...state.inventoryCounts],
    finishedAdjustments: { ...state.finishedAdjustments, [entry.product]: (state.finishedAdjustments[entry.product] ?? 0) + (entry.counted - entry.expected) }
  }))
}));
