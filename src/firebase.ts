import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  onValue,
  set,
  update,
  remove,
  get,
  type Unsubscribe,
} from 'firebase/database';
import type {
  BookingRecord,
  CustomerNotice,
  EquipmentSpecsMap,
  HistoryEntry,
  IssuedGpc,
} from './types';
import {
  DEFAULT_EQUIPMENT_SPECS,
  DEFAULT_SERVICES,
  diffBookingRecords,
} from './utils/oogCalculator';

const firebaseConfig = {
  databaseURL: 'https://msc-oog-e48d3-default-rtdb.firebaseio.com',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getDatabase(app);

export function normalizeGpcNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

function normalizeBookingRecord(raw: unknown): BookingRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<BookingRecord>;
  if (!data.gpcNumber) return null;

  const oogItems = Array.isArray(data.oogItems)
    ? data.oogItems
    : data.oog
      ? [data.oog]
      : undefined;

  return {
    gpcNumber: data.gpcNumber,
    cargoType: data.cargoType ?? 'OOG',
    forwarderName: data.forwarderName ?? '',
    vesselName: data.vesselName ?? '',
    sailingDate: data.sailingDate ?? '',
    service: data.service ?? '',
    pod: data.pod ?? '',
    bookingNumber: data.bookingNumber ?? '',
    remarks: data.remarks ?? '',
    bbk: data.bbk,
    oog: data.oog,
    oogItems,
    createdAt: data.createdAt ?? new Date().toISOString(),
    updatedAt: data.updatedAt ?? new Date().toISOString(),
    lastUpdatedBy: data.lastUpdatedBy ?? 'SHIPPER',
    hasUnreviewedChanges: Boolean(data.hasUnreviewedChanges),
    changedFields: Array.isArray(data.changedFields) ? data.changedFields : [],
    history: Array.isArray(data.history)
      ? data.history
      : data.history && typeof data.history === 'object'
        ? Object.values(data.history)
        : [],
  };
}

/**
 * Shipper Portal: Subscribe ONLY to a single GPC booking record.
 */
export function subscribeBookingByGpc(
  gpcNumber: string,
  onData: (booking: BookingRecord | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  const bookingRef = ref(db, `bookings/${cleanGpc}`);
  return onValue(
    bookingRef,
    (snapshot) => {
      onData(snapshot.exists() ? normalizeBookingRecord(snapshot.val()) : null);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

/**
 * Customer Portal: Subscribe to all bookings matching the exact forwarderName
 * (case-insensitive, trimmed) so one customer can see all their GPC bookings.
 */
export function subscribeBookingsByForwarder(
  forwarderName: string,
  onData: (bookings: BookingRecord[]) => void
): Unsubscribe {
  const target = forwarderName.trim().toLowerCase();
  if (!target) {
    onData([]);
    return () => {};
  }
  const bookingsRef = ref(db, 'bookings');
  return onValue(bookingsRef, (snapshot) => {
    if (!snapshot.exists()) {
      onData([]);
      return;
    }
    const rawMap = snapshot.val() as Record<string, unknown>;
    const list: BookingRecord[] = [];
    for (const val of Object.values(rawMap)) {
      const normalized = normalizeBookingRecord(val);
      if (
        normalized &&
        normalized.forwarderName.trim().toLowerCase() === target
      ) {
        list.push(normalized);
      }
    }
    list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    onData(list);
  });
}

/**
 * Carrier Portal: Subscribe to all bookings in real time.
 */
export function subscribeAllBookings(
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const bookingsRef = ref(db, 'bookings');
  return onValue(
    bookingsRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData([]);
        return;
      }
      const rawMap = snapshot.val() as Record<string, unknown>;
      const list: BookingRecord[] = [];
      for (const val of Object.values(rawMap)) {
        const normalized = normalizeBookingRecord(val);
        if (normalized) list.push(normalized);
      }
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

/**
 * Save or update a booking, automatically recording field-level diffs and history.
 */
export async function saveBooking(
  incoming: Omit<
    BookingRecord,
    'createdAt' | 'updatedAt' | 'hasUnreviewedChanges' | 'changedFields' | 'history'
  >,
  actor: 'SHIPPER' | 'CARRIER' = 'SHIPPER'
): Promise<BookingRecord> {
  const cleanGpc = normalizeGpcNumber(incoming.gpcNumber);
  const bookingRef = ref(db, `bookings/${cleanGpc}`);
  const existingSnap = await get(bookingRef);
  const now = new Date().toISOString();

  if (!existingSnap.exists()) {
    const initialHistory: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
      actor,
      action: 'CREATED',
      changes: [
        {
          field: 'gpcNumber',
          label: '신규 등록 (Created)',
          oldValue: '-',
          newValue: `${incoming.cargoType} / ${incoming.forwarderName || cleanGpc}`,
        },
      ],
    };

    const newRecord: BookingRecord = {
      ...incoming,
      gpcNumber: cleanGpc,
      createdAt: now,
      updatedAt: now,
      lastUpdatedBy: actor,
      hasUnreviewedChanges: actor === 'SHIPPER',
      changedFields: actor === 'SHIPPER' ? ['NEW_BOOKING'] : [],
      history: [initialHistory],
    };

    await set(bookingRef, sanitizeForFirebase(newRecord));
    return newRecord;
  }

  const prev = normalizeBookingRecord(existingSnap.val())!;
  const candidate: BookingRecord = {
    ...prev,
    ...incoming,
    gpcNumber: cleanGpc,
    updatedAt: now,
    lastUpdatedBy: actor,
  };

  const { changedFields, changes } = diffBookingRecords(prev, candidate);

  if (changes.length === 0) {
    return prev;
  }

  const newEntry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    actor,
    action: 'UPDATED',
    changes,
  };

  const mergedChangedFields =
    actor === 'SHIPPER'
      ? Array.from(new Set([...(prev.changedFields || []), ...changedFields]))
      : [];

  const updatedRecord: BookingRecord = {
    ...candidate,
    hasUnreviewedChanges: actor === 'SHIPPER' ? true : prev.hasUnreviewedChanges,
    changedFields: mergedChangedFields,
    history: [newEntry, ...(prev.history || [])],
  };

  await set(bookingRef, sanitizeForFirebase(updatedRecord));
  return updatedRecord;
}

export async function acknowledgeBookingChanges(gpcNumber: string): Promise<void> {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  const bookingRef = ref(db, `bookings/${cleanGpc}`);
  const snap = await get(bookingRef);
  if (!snap.exists()) return;
  const prev = normalizeBookingRecord(snap.val())!;
  const now = new Date().toISOString();

  const ackEntry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    actor: 'CARRIER',
    action: 'ACKNOWLEDGED',
    changes: [
      {
        field: 'status',
        label: '선사 확인 완료 (Reviewed)',
        oldValue: '미확인 변경',
        newValue: '확인 완료',
      },
    ],
  };

  await update(bookingRef, {
    hasUnreviewedChanges: false,
    changedFields: [],
    history: [ackEntry, ...(prev.history || [])],
  });
}

export async function deleteBooking(gpcNumber: string): Promise<void> {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  await remove(ref(db, `bookings/${cleanGpc}`));
}

export function subscribeEquipmentSpecs(
  onData: (specs: EquipmentSpecsMap) => void
): Unsubscribe {
  const specsRef = ref(db, 'settings/equipmentSpecs');
  return onValue(specsRef, (snapshot) => {
    if (!snapshot.exists()) {
      onData(DEFAULT_EQUIPMENT_SPECS);
      return;
    }
    const raw = snapshot.val() as Partial<EquipmentSpecsMap>;
    onData({
      '20FR': { ...DEFAULT_EQUIPMENT_SPECS['20FR'], ...raw['20FR'] },
      '20HF': { ...DEFAULT_EQUIPMENT_SPECS['20HF'], ...raw['20HF'] },
      '40FR': { ...DEFAULT_EQUIPMENT_SPECS['40FR'], ...raw['40FR'] },
      '40HF': { ...DEFAULT_EQUIPMENT_SPECS['40HF'], ...raw['40HF'] },
      '20OT': { ...DEFAULT_EQUIPMENT_SPECS['20OT'], ...raw['20OT'] },
      '40OT': { ...DEFAULT_EQUIPMENT_SPECS['40OT'], ...raw['40OT'] },
      '20DV': { ...DEFAULT_EQUIPMENT_SPECS['20DV'], ...raw['20DV'] },
      '40DV': { ...DEFAULT_EQUIPMENT_SPECS['40DV'], ...raw['40DV'] },
      '40HC': { ...DEFAULT_EQUIPMENT_SPECS['40HC'], ...raw['40HC'] },
    });
  });
}

export async function saveEquipmentSpecs(specs: EquipmentSpecsMap): Promise<void> {
  await set(ref(db, 'settings/equipmentSpecs'), sanitizeForFirebase(specs));
}

export function subscribeServices(onData: (services: string[]) => void): Unsubscribe {
  const servicesRef = ref(db, 'settings/services');
  return onValue(servicesRef, (snapshot) => {
    if (!snapshot.exists()) {
      onData(DEFAULT_SERVICES);
      return;
    }
    const raw = snapshot.val();
    if (Array.isArray(raw)) {
      const cleaned = raw
        .map((s) => String(s).trim().toUpperCase())
        .filter(Boolean);
      onData(cleaned.length > 0 ? cleaned : DEFAULT_SERVICES);
    } else {
      onData(DEFAULT_SERVICES);
    }
  });
}

export async function saveServices(services: string[]): Promise<void> {
  const cleaned = Array.from(
    new Set(services.map((s) => s.trim().toUpperCase()).filter(Boolean))
  );
  await set(ref(db, 'settings/services'), cleaned);
}

/**
 * Subscribe to carrier customer notice messages for the shipper portal neon marquee.
 */
export function subscribeCustomerNotices(
  onData: (notices: CustomerNotice[]) => void
): Unsubscribe {
  const noticesRef = ref(db, 'settings/customerNotices');
  return onValue(noticesRef, (snapshot) => {
    if (!snapshot.exists()) {
      onData([]);
      return;
    }
    const raw = snapshot.val();
    const list: CustomerNotice[] = Array.isArray(raw)
      ? raw
      : typeof raw === 'object' && raw !== null
        ? Object.values(raw)
        : [];
    const cleaned = list
      .filter((item): item is CustomerNotice => Boolean(item && typeof item.message === 'string'))
      .map((item) => ({
        id: String(item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
        message: item.message.trim(),
        updatedAt: String(item.updatedAt || ''),
      }))
      .filter((item) => Boolean(item.message));
    onData(cleaned);
  });
}

export async function saveCustomerNotices(notices: CustomerNotice[]): Promise<void> {
  const cleaned = notices
    .map((item) => ({
      id: item.id,
      message: item.message.trim(),
      updatedAt: item.updatedAt || new Date().toISOString(),
    }))
    .filter((item) => Boolean(item.message));
  await set(ref(db, 'settings/customerNotices'), sanitizeForFirebase(cleaned));
}

/**
 * Subscribe to all issued GPC numbers (sorted newest first).
 */
export function subscribeIssuedGpcs(onData: (list: IssuedGpc[]) => void): Unsubscribe {
  const gpcRef = ref(db, 'issuedGpcs');
  return onValue(gpcRef, (snapshot) => {
    if (!snapshot.exists()) {
      onData([]);
      return;
    }
    const rawMap = snapshot.val() as Record<string, IssuedGpc>;
    const list = Object.values(rawMap).filter((item) => Boolean(item?.gpcNumber));
    list.sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    onData(list);
  });
}

/**
 * Check if a GPC number has been officially issued by MSC KOREA.
 */
export async function getIssuedGpc(gpcNumber: string): Promise<IssuedGpc | null> {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  if (!cleanGpc) return null;
  const snap = await get(ref(db, `issuedGpcs/${cleanGpc}`));
  return snap.exists() ? (snap.val() as IssuedGpc) : null;
}

/**
 * Subscribe to a single issued GPC record in real time.
 */
export function subscribeIssuedGpc(
  gpcNumber: string,
  onData: (issued: IssuedGpc | null) => void
): Unsubscribe {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  if (!cleanGpc) {
    onData(null);
    return () => {};
  }
  const gpcRef = ref(db, `issuedGpcs/${cleanGpc}`);
  return onValue(gpcRef, (snapshot) => {
    onData(snapshot.exists() ? (snapshot.val() as IssuedGpc) : null);
  });
}

/**
 * Create or update an issued GPC record.
 */
export async function saveIssuedGpc(
  data: Omit<IssuedGpc, 'issuedAt' | 'updatedAt'> & { issuedAt?: string },
  previousGpcNumber?: string
): Promise<IssuedGpc> {
  const cleanGpc = normalizeGpcNumber(data.gpcNumber);
  const now = new Date().toISOString();
  const existing = await getIssuedGpc(cleanGpc);

  if (previousGpcNumber) {
    const prevClean = normalizeGpcNumber(previousGpcNumber);
    if (prevClean && prevClean !== cleanGpc) {
      await remove(ref(db, `issuedGpcs/${prevClean}`));
    }
  }

  const nextSpecialNotice =
    data.specialNotice !== undefined
      ? data.specialNotice.trim()
      : (existing?.specialNotice ?? '');
  const prevSpecialNotice = existing?.specialNotice ?? '';
  const specialNoticeUpdatedAt = nextSpecialNotice
    ? nextSpecialNotice !== prevSpecialNotice
      ? now
      : data.specialNoticeUpdatedAt || existing?.specialNoticeUpdatedAt || now
    : '';

  const record: IssuedGpc = {
    gpcNumber: cleanGpc,
    forwarderName: data.forwarderName?.trim() ?? '',
    service: data.service?.trim().toUpperCase() ?? '',
    vesselName: data.vesselName?.trim().toUpperCase() ?? '',
    sailingDate: data.sailingDate ?? '',
    pod: data.pod?.trim().toUpperCase() ?? '',
    memo: data.memo?.trim() ?? '',
    specialNotice: nextSpecialNotice,
    specialNoticeUpdatedAt,
    issuedAt: data.issuedAt || existing?.issuedAt || now,
    updatedAt: now,
  };

  await set(ref(db, `issuedGpcs/${cleanGpc}`), sanitizeForFirebase(record));
  return record;
}

export async function deleteIssuedGpc(gpcNumber: string): Promise<void> {
  const cleanGpc = normalizeGpcNumber(gpcNumber);
  if (!cleanGpc) return;
  await remove(ref(db, `issuedGpcs/${cleanGpc}`));
}

function sanitizeForFirebase<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}
