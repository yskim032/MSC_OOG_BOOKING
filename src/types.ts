export type CargoType = 'BBK' | 'OOG';

export type EquipmentType =
  | '20FR'
  | '20HF'
  | '40FR'
  | '40HF'
  | '20OT'
  | '40OT'
  | '20DV'
  | '40DV'
  | '40HC';

export type OogClassification = 'IG' | 'OH' | 'OW' | 'FV';

export interface EquipmentSpec {
  type: EquipmentType;
  label: string;
  sizeGroup: 20 | 40;
  maxLengthCm: number;
  maxWidthCm: number;
  maxHeightCm: number;
  maxWeightTon: number;
  baseTeu: number;
}

export type EquipmentSpecsMap = Record<EquipmentType, EquipmentSpec>;

export interface BbkCargoItem {
  id: string;
  description?: string;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  weightTon: number;
  quantity: number;
}

export interface BbkDetails {
  frCount: number;
  slotKill: number;
  items?: BbkCargoItem[];
  /** Legacy fallback fields */
  cargoDimensions?: string;
  weightTon?: number;
}

export interface OogDetails {
  id?: string;
  equipmentType: EquipmentType;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  weightTon: number;
  quantity: number;
  classification: OogClassification;
  overFlags: {
    isOL: boolean;
    isOW: boolean;
    isOH: boolean;
    isOverWeight: boolean;
  };
  unitBaseTeu: number;
  unitKillTeu: number;
  baseTeu: number;
  killTeu: number;
  totalTeu: number;
}

export interface FieldChange {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  actor: 'SHIPPER' | 'CARRIER';
  action: 'CREATED' | 'UPDATED' | 'ACKNOWLEDGED';
  changes: FieldChange[];
}

export interface BookingRecord {
  gpcNumber: string;
  cargoType: CargoType;
  forwarderName: string;
  vesselName: string;
  sailingDate: string; // YYYY-MM-DD
  service: string;
  pod?: string;
  bookingNumber: string;
  remarks?: string;
  bbk?: BbkDetails;
  /** Legacy single OOG item (auto-migrated to oogItems when read) */
  oog?: OogDetails;
  /** Multiple OOG items per GPC */
  oogItems?: OogDetails[];
  createdAt: string;
  updatedAt: string;
  lastUpdatedBy: 'SHIPPER' | 'CARRIER';
  hasUnreviewedChanges: boolean;
  changedFields: string[];
  history: HistoryEntry[];
}

export interface IssuedGpc {
  gpcNumber: string;
  forwarderName?: string;
  service?: string;
  vesselName?: string;
  sailingDate?: string;
  pod?: string;
  memo?: string;
  specialNotice?: string;
  specialNoticeUpdatedAt?: string;
  issuedAt: string;
  updatedAt: string;
}

export interface CustomerNotice {
  id: string;
  message: string;
  updatedAt: string;
}
