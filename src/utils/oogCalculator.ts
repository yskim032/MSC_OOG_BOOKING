import type {
  BookingRecord,
  EquipmentSpec,
  EquipmentSpecsMap,
  EquipmentType,
  FieldChange,
  OogClassification,
  OogDetails,
} from '../types';

export const DEFAULT_EQUIPMENT_SPECS: EquipmentSpecsMap = {
  '20FR/20HF': {
    type: '20FR/20HF',
    label: '20FR / 20HF',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 30,
    baseTeu: 1,
  },
  '40FR/40HF': {
    type: '40FR/40HF',
    label: '40FR / 40HF',
    sizeGroup: 40,
    maxLengthCm: 1200,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 40,
    baseTeu: 2,
  },
  '20OT': {
    type: '20OT',
    label: '20OT (Open Top)',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 28,
    baseTeu: 1,
  },
  '40OT': {
    type: '40OT',
    label: '40OT (Open Top)',
    sizeGroup: 40,
    maxLengthCm: 1203,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 28,
    baseTeu: 2,
  },
};

export const EQUIPMENT_TYPES: EquipmentType[] = [
  '20FR/20HF',
  '40FR/40HF',
  '20OT',
  '40OT',
];

const KILL_TEU_TABLE: Record<20 | 40, Record<OogClassification, number>> = {
  20: {
    IG: 0,
    OH: 1,
    OW: 2,
    FV: 5,
  },
  40: {
    IG: 0,
    OH: 2,
    OW: 4,
    FV: 10,
  },
};

export function calculateOogMetrics(
  equipmentType: EquipmentType,
  lengthCm: number,
  widthCm: number,
  heightCm: number,
  weightTon: number,
  quantity: number,
  specs: EquipmentSpecsMap = DEFAULT_EQUIPMENT_SPECS
): OogDetails {
  const spec: EquipmentSpec = specs[equipmentType] ?? DEFAULT_EQUIPMENT_SPECS[equipmentType];
  const safeQty = Math.max(1, Math.floor(quantity || 1));

  const isOH = heightCm > spec.maxHeightCm;
  const isOW = widthCm > spec.maxWidthCm;
  const isOL = lengthCm > spec.maxLengthCm;
  const isOverWeight = weightTon > spec.maxWeightTon;

  let classification: OogClassification = 'IG';
  if (isOH && (isOW || isOL)) {
    classification = 'FV';
  } else if (isOH) {
    classification = 'OH';
  } else if (isOW || isOL) {
    classification = 'OW';
  }

  const unitBaseTeu = spec.baseTeu;
  const unitKillTeu = KILL_TEU_TABLE[spec.sizeGroup][classification];
  const baseTeu = unitBaseTeu * safeQty;
  const killTeu = unitKillTeu * safeQty;
  const totalTeu = baseTeu + killTeu;

  return {
    equipmentType,
    lengthCm,
    widthCm,
    heightCm,
    weightTon,
    quantity: safeQty,
    classification,
    overFlags: {
      isOL,
      isOW,
      isOH,
      isOverWeight,
    },
    unitBaseTeu,
    unitKillTeu,
    baseTeu,
    killTeu,
    totalTeu,
  };
}

export function formatClassificationLabel(
  sizeGroup: 20 | 40,
  classification: OogClassification
): string {
  if (classification === 'IG') return `${sizeGroup}IG (In-Gauge)`;
  return `${sizeGroup}${classification}`;
}

export function diffBookingRecords(
  prev: BookingRecord,
  next: BookingRecord
): { changedFields: string[]; changes: FieldChange[] } {
  const changedFields: string[] = [];
  const changes: FieldChange[] = [];

  const compare = (field: string, label: string, oldVal: unknown, newVal: unknown) => {
    const o = oldVal === undefined || oldVal === null ? '' : String(oldVal);
    const n = newVal === undefined || newVal === null ? '' : String(newVal);
    if (o !== n) {
      changedFields.push(field);
      changes.push({ field, label, oldValue: o || '-', newValue: n || '-' });
    }
  };

  compare('cargoType', '화물 구분 (Cargo Type)', prev.cargoType, next.cargoType);
  compare('forwarderName', '포워더명 (Forwarder)', prev.forwarderName, next.forwarderName);
  compare('service', '서비스 (Service)', prev.service, next.service);
  compare('vesselName', '선명 (Vessel)', prev.vesselName, next.vesselName);
  compare('sailingDate', '선박 날짜 (ETD)', prev.sailingDate, next.sailingDate);
  compare('bookingNumber', '북킹 넘버 (BKG No.)', prev.bookingNumber, next.bookingNumber);
  compare('remarks', '비고 (Remarks)', prev.remarks ?? '', next.remarks ?? '');

  if (next.cargoType === 'BBK' && next.bbk) {
    compare('bbk.frCount', 'FR 갯수', prev.bbk?.frCount, next.bbk.frCount);
    compare('bbk.cargoDimensions', '화물 제원', prev.bbk?.cargoDimensions, next.bbk.cargoDimensions);
    compare('bbk.weightTon', '중량 (Ton)', prev.bbk?.weightTon, next.bbk.weightTon);
    compare('bbk.slotKill', 'SLOT KILL (TEU)', prev.bbk?.slotKill, next.bbk.slotKill);
  }

  if (next.cargoType === 'OOG' && next.oog) {
    compare('oog.equipmentType', '장비 타입', prev.oog?.equipmentType, next.oog.equipmentType);
    compare('oog.quantity', '수량 (Qty)', prev.oog?.quantity, next.oog.quantity);
    compare('oog.lengthCm', '길이 L (cm)', prev.oog?.lengthCm, next.oog.lengthCm);
    compare('oog.widthCm', '너비 W (cm)', prev.oog?.widthCm, next.oog.widthCm);
    compare('oog.heightCm', '높이 H (cm)', prev.oog?.heightCm, next.oog.heightCm);
    compare('oog.weightTon', '무게 (Ton)', prev.oog?.weightTon, next.oog.weightTon);
    compare('oog.classification', 'OOG 판정', prev.oog?.classification, next.oog.classification);
    compare('oog.killTeu', 'KILL TEU', prev.oog?.killTeu, next.oog.killTeu);
  }

  return { changedFields, changes };
}
