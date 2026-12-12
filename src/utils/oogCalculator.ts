import type {
  BbkCargoItem,
  BookingRecord,
  EquipmentSpec,
  EquipmentSpecsMap,
  EquipmentType,
  FieldChange,
  OogClassification,
  OogDetails,
} from '../types';

export const DEFAULT_SERVICES: string[] = [
  'LION',
  'DRAGON',
  'SWAN',
  'ALBATROSS',
  'ORIGAMI',
  'PERTIWI',
  'KAGUYA',
  'SEAGULL',
  'NEW ORIZURU',
];

export const DEFAULT_EQUIPMENT_SPECS: EquipmentSpecsMap = {
  '20FR': {
    type: '20FR',
    label: '20FR (20ft Flat Rack)',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 30,
    baseTeu: 1,
  },
  '20HF': {
    type: '20HF',
    label: '20HF (20ft Half Height / High Flat)',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 30,
    baseTeu: 1,
  },
  '40FR': {
    type: '40FR',
    label: '40FR (40ft Flat Rack)',
    sizeGroup: 40,
    maxLengthCm: 1200,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 40,
    baseTeu: 2,
  },
  '40HF': {
    type: '40HF',
    label: '40HF (40ft High Flat)',
    sizeGroup: 40,
    maxLengthCm: 1200,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 40,
    baseTeu: 2,
  },
  '20OT': {
    type: '20OT',
    label: '20OT (20ft Open Top)',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 28,
    baseTeu: 1,
  },
  '40OT': {
    type: '40OT',
    label: '40OT (40ft Open Top)',
    sizeGroup: 40,
    maxLengthCm: 1203,
    maxWidthCm: 235,
    maxHeightCm: 235,
    maxWeightTon: 28,
    baseTeu: 2,
  },
  '20DV': {
    type: '20DV',
    label: '20DV (20ft Dry Van)',
    sizeGroup: 20,
    maxLengthCm: 590,
    maxWidthCm: 235,
    maxHeightCm: 239,
    maxWeightTon: 28,
    baseTeu: 1,
  },
  '40DV': {
    type: '40DV',
    label: '40DV (40ft Dry Van)',
    sizeGroup: 40,
    maxLengthCm: 1203,
    maxWidthCm: 235,
    maxHeightCm: 239,
    maxWeightTon: 28,
    baseTeu: 2,
  },
  '40HC': {
    type: '40HC',
    label: '40HC (40ft High Cube)',
    sizeGroup: 40,
    maxLengthCm: 1203,
    maxWidthCm: 235,
    maxHeightCm: 269,
    maxWeightTon: 28,
    baseTeu: 2,
  },
};

export const EQUIPMENT_TYPES: EquipmentType[] = [
  '20FR',
  '20HF',
  '40FR',
  '40HF',
  '20OT',
  '40OT',
  '20DV',
  '40DV',
  '40HC',
];

const NO_KILL_EQUIPMENT_TYPES: ReadonlySet<EquipmentType> = new Set([
  '20DV',
  '40DV',
  '40HC',
]);

export function isDryEquipmentType(equipmentType: EquipmentType | string): boolean {
  return NO_KILL_EQUIPMENT_TYPES.has(equipmentType as EquipmentType);
}

export function normalizeEquipmentType(raw: string): EquipmentType {
  if (raw === '20FR/20HF') return '20FR';
  if (raw === '40FR/40HF') return '40FR';
  if ((EQUIPMENT_TYPES as string[]).includes(raw)) return raw as EquipmentType;
  return '40FR';
}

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
  specs: EquipmentSpecsMap = DEFAULT_EQUIPMENT_SPECS,
  id?: string
): OogDetails {
  const normalizedType = normalizeEquipmentType(equipmentType);
  const spec: EquipmentSpec =
    specs[normalizedType] ?? DEFAULT_EQUIPMENT_SPECS[normalizedType];
  const safeQty = Math.max(1, Math.floor(quantity || 1));

  const isOH = heightCm > spec.maxHeightCm;
  const isOW = widthCm > spec.maxWidthCm;
  const isOL = lengthCm > spec.maxLengthCm;
  const isOverWeight = weightTon > spec.maxWeightTon;

  const isNoKill = NO_KILL_EQUIPMENT_TYPES.has(normalizedType);

  let classification: OogClassification = 'IG';
  if (!isNoKill) {
    if (isOH && (isOW || isOL)) {
      classification = 'FV';
    } else if (isOH) {
      classification = 'OH';
    } else if (isOW || isOL) {
      classification = 'OW';
    }
  }

  const unitBaseTeu = spec.baseTeu;
  const unitKillTeu = isNoKill ? 0 : KILL_TEU_TABLE[spec.sizeGroup][classification];
  const baseTeu = unitBaseTeu * safeQty;
  const killTeu = unitKillTeu * safeQty;
  const totalTeu = baseTeu + killTeu;

  return {
    id: id ?? `oog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    equipmentType: normalizedType,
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
  if (classification === 'IG') return `${sizeGroup}IG`;
  return `${sizeGroup}${classification}`;
}

export function getOogItems(record: BookingRecord): OogDetails[] {
  const rawList =
    record.oogItems && record.oogItems.length > 0
      ? record.oogItems
      : record.oog
        ? [record.oog]
        : [];
  return rawList.map((item) => ({
    ...item,
    equipmentType: normalizeEquipmentType(item.equipmentType),
  }));
}

export function summarizeOogItems(items: OogDetails[]): {
  baseTeu: number;
  killTeu: number;
  totalTeu: number;
} {
  return items.reduce(
    (acc, item) => ({
      baseTeu: acc.baseTeu + (item.baseTeu || 0),
      killTeu: acc.killTeu + (item.killTeu || 0),
      totalTeu: acc.totalTeu + (item.totalTeu || 0),
    }),
    { baseTeu: 0, killTeu: 0, totalTeu: 0 }
  );
}

function summarizeOogListText(items: OogDetails[]): string {
  if (!items || items.length === 0) return '-';
  return items
    .map(
      (i) =>
        `${i.equipmentType}x${i.quantity}(${i.lengthCm}x${i.widthCm}x${i.heightCm}cm,${i.weightTon}t,${i.classification})`
    )
    .join(' / ');
}

export function getBbkItems(record: BookingRecord): BbkCargoItem[] {
  if (!record.bbk) return [];
  if (record.bbk.items && record.bbk.items.length > 0) return record.bbk.items;
  if (record.bbk.cargoDimensions || record.bbk.weightTon) {
    return [
      {
        id: 'legacy-bbk',
        description: record.bbk.cargoDimensions || '-',
        lengthCm: 0,
        widthCm: 0,
        heightCm: 0,
        weightTon: record.bbk.weightTon ?? 0,
        quantity: 1,
      },
    ];
  }
  return [];
}

function summarizeBbkListText(items: BbkCargoItem[]): string {
  if (!items || items.length === 0) return '-';
  return items
    .map((i) => {
      const dims =
        i.lengthCm || i.widthCm || i.heightCm
          ? `${i.lengthCm}x${i.widthCm}x${i.heightCm}cm`
          : i.description || '-';
      return `${i.description ? i.description + ':' : ''}${dims},${i.weightTon}t,x${i.quantity}`;
    })
    .join(' / ');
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
  compare('pod', 'POD (양하항)', prev.pod ?? '', next.pod ?? '');
  compare('vesselName', '선명 (Vessel)', prev.vesselName, next.vesselName);
  compare('sailingDate', '선박 날짜 (ETD)', prev.sailingDate, next.sailingDate);
  compare('bookingNumber', '북킹 넘버 (BKG No.)', prev.bookingNumber, next.bookingNumber);
  compare('remarks', '비고 (Remarks)', prev.remarks ?? '', next.remarks ?? '');

  if (next.bbk || prev.bbk) {
    compare('bbk.frCount', 'BBK FR 갯수', prev.bbk?.frCount, next.bbk?.frCount);
    compare('bbk.slotKill', 'BBK SLOT KILL (TEU)', prev.bbk?.slotKill, next.bbk?.slotKill);
    const prevBbkText = summarizeBbkListText(getBbkItems(prev));
    const nextBbkText = summarizeBbkListText(getBbkItems(next));
    if (prevBbkText !== nextBbkText) {
      changedFields.push('bbk.items');
      changes.push({
        field: 'bbk.items',
        label: 'BBK 화물 제원',
        oldValue: prevBbkText,
        newValue: nextBbkText,
      });
    }
  }

  const prevItems = getOogItems(prev);
  const nextItems = getOogItems(next);
  const prevSummary = summarizeOogListText(prevItems);
  const nextSummary = summarizeOogListText(nextItems);
  if (prevSummary !== nextSummary) {
    changedFields.push('oogItems');
    changes.push({
      field: 'oogItems',
      label: 'OOG 장비 및 제원',
      oldValue: prevSummary,
      newValue: nextSummary,
    });
  }
  const prevTeu = summarizeOogItems(prevItems);
  const nextTeu = summarizeOogItems(nextItems);
  if (prevTeu.killTeu !== nextTeu.killTeu) {
    changedFields.push('oog.killTeu');
  }
  if (prevTeu.baseTeu !== nextTeu.baseTeu) {
    changedFields.push('oog.baseTeu');
  }

  return { changedFields, changes };
}
