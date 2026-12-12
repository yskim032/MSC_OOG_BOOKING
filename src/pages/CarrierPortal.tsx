import React, { useEffect, useMemo, useState } from 'react';
import {
  Ship,
  Settings,
  History,
  CheckCircle2,
  AlertTriangle,
  Search,
  Download,
  Copy,
  Check,
  Calendar,
  Layers,
  List,
  Trash2,
  Save,
  Plus,
  X,
  Megaphone,
  Pencil,
} from 'lucide-react';
import {
  acknowledgeBookingChanges,
  deleteBooking,
  normalizeGpcNumber,
  saveBooking,
  saveCustomerNotices,
  saveEquipmentSpecs,
  saveServices,
  subscribeAllBookings,
  subscribeCustomerNotices,
  subscribeEquipmentSpecs,
  subscribeServices,
} from '../firebase';
import type {
  BookingRecord,
  CustomerNotice,
  EquipmentSpecsMap,
  EquipmentType,
} from '../types';
import {
  DEFAULT_EQUIPMENT_SPECS,
  DEFAULT_SERVICES,
  EQUIPMENT_TYPES,
  formatClassificationLabel,
  getBbkItems,
  getOogItems,
  isDryEquipmentType,
  summarizeOogItems,
} from '../utils/oogCalculator';

const EQUIPMENT_PASTEL_CELL: Record<EquipmentType, string> = {
  '20FR': 'bg-sky-100/80 text-sky-900',
  '20HF': 'bg-cyan-100/80 text-cyan-900',
  '40FR': 'bg-indigo-100/80 text-indigo-900',
  '40HF': 'bg-violet-100/80 text-violet-900',
  '20OT': 'bg-yellow-100/80 text-yellow-900',
  '40OT': 'bg-orange-100/80 text-orange-900',
  '20DV': 'bg-emerald-100/80 text-emerald-900',
  '40DV': 'bg-lime-100/80 text-lime-900',
  '40HC': 'bg-teal-100/80 text-teal-900',
};

const CLASSIFICATION_PASTEL_CELL: Record<string, string> = {
  IG: 'bg-emerald-100/80 text-emerald-900',
  OH: 'bg-amber-100/80 text-amber-900',
  OW: 'bg-orange-100/80 text-orange-900',
  FV: 'bg-rose-100/80 text-rose-900',
  BBK: 'bg-pink-100/80 text-pink-900',
};
import { MscLogo } from '../components/MscLogo';
import { HeaderContacts } from '../components/HeaderContacts';
import { BookingHistoryModal } from '../components/BookingHistoryModal';
import { NoticeMarquee } from '../components/NoticeMarquee';

type TabMode = 'DASHBOARD' | 'SETTINGS';
type ViewMode = 'GROUPED' | 'FLAT';

const SERVICE_COLOR_PALETTE = [
  { badge: 'bg-sky-600 text-white', rowBg: 'bg-sky-50/75' },
  { badge: 'bg-indigo-600 text-white', rowBg: 'bg-indigo-50/75' },
  { badge: 'bg-emerald-600 text-white', rowBg: 'bg-emerald-50/75' },
  { badge: 'bg-amber-600 text-white', rowBg: 'bg-amber-50/75' },
  { badge: 'bg-violet-600 text-white', rowBg: 'bg-violet-50/75' },
  { badge: 'bg-teal-600 text-white', rowBg: 'bg-teal-50/75' },
  { badge: 'bg-orange-600 text-white', rowBg: 'bg-orange-50/75' },
  { badge: 'bg-cyan-700 text-white', rowBg: 'bg-cyan-50/75' },
  { badge: 'bg-fuchsia-600 text-white', rowBg: 'bg-fuchsia-50/75' },
  { badge: 'bg-lime-700 text-white', rowBg: 'bg-lime-50/75' },
];

function getServiceColor(serviceName: string, orderedServices: string[]) {
  const clean = (serviceName || '').trim().toUpperCase();
  const idx = orderedServices.indexOf(clean);
  if (idx >= 0) {
    return SERVICE_COLOR_PALETTE[idx % SERVICE_COLOR_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return SERVICE_COLOR_PALETTE[hash % SERVICE_COLOR_PALETTE.length];
}

interface VesselGroup {
  key: string;
  service: string;
  vesselName: string;
  sailingDate: string;
  bookings: BookingRecord[];
  baseTeu: number;
  killTeu: number;
  totalTeu: number;
  changedCount: number;
}

export const CarrierPortal: React.FC = () => {
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [specs, setSpecs] = useState<EquipmentSpecsMap>(DEFAULT_EQUIPMENT_SPECS);
  const [draftSpecs, setDraftSpecs] = useState<EquipmentSpecsMap>(DEFAULT_EQUIPMENT_SPECS);
  const [serviceList, setServiceList] = useState<string[]>(DEFAULT_SERVICES);
  const [draftServices, setDraftServices] = useState<string[]>(DEFAULT_SERVICES);
  const [newServiceInput, setNewServiceInput] = useState('');
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<TabMode>('DASHBOARD');
  const [viewMode, setViewMode] = useState<ViewMode>('GROUPED');

  // Filters
  const [gpcSearch, setGpcSearch] = useState('');
  const [vesselSearch, setVesselSearch] = useState('');
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [cargoFilter, setCargoFilter] = useState<'ALL' | 'OOG' | 'BBK'>('ALL');
  const [onlyChanged, setOnlyChanged] = useState(false);

  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
  const [editingGroupDate, setEditingGroupDate] = useState<string>('');
  const [savingGroupDate, setSavingGroupDate] = useState(false);

  // Modals & notifications
  const [historyBooking, setHistoryBooking] = useState<BookingRecord | null>(null);
  const [detailPopup, setDetailPopup] = useState<{ title: string; content: string } | null>(
    null
  );
  const [copiedGpc, setCopiedGpc] = useState<string | null>(null);
  const [savingSpecs, setSavingSpecs] = useState(false);
  const [specsSavedMsg, setSpecsSavedMsg] = useState(false);
  const [savingServices, setSavingServices] = useState(false);
  const [servicesSavedMsg, setServicesSavedMsg] = useState(false);

  // Customer Portal Notice Marquee management
  const [customerNotices, setCustomerNotices] = useState<CustomerNotice[]>([]);
  const [newNoticeInput, setNewNoticeInput] = useState('');
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [editingNoticeText, setEditingNoticeText] = useState('');
  const [savingNotices, setSavingNotices] = useState(false);
  const [noticesSavedMsg, setNoticesSavedMsg] = useState(false);

  // Quick pre-issue GPC modal
  const [newGpcModalOpen, setNewGpcModalOpen] = useState(false);
  const [newGpcNumber, setNewGpcNumber] = useState('');
  const [newForwarder, setNewForwarder] = useState('');
  const [newService, setNewService] = useState('');
  const [newVessel, setNewVessel] = useState('');
  const [newDate, setNewDate] = useState('');

  useEffect(() => {
    const unsubBookings = subscribeAllBookings((list) => {
      setBookings(list);
      setLoading(false);
    });
    const unsubSpecs = subscribeEquipmentSpecs((nextSpecs) => {
      setSpecs(nextSpecs);
      setDraftSpecs(nextSpecs);
    });
    const unsubSvcs = subscribeServices((nextSvcs) => {
      setServiceList(nextSvcs);
      setDraftServices(nextSvcs);
    });
    const unsubNotices = subscribeCustomerNotices((nextNotices) => {
      setCustomerNotices(nextNotices);
    });
    return () => {
      unsubBookings();
      unsubSpecs();
      unsubSvcs();
      unsubNotices();
    };
  }, []);

  const servicesInBookings = useMemo(() => {
    const set = new Set<string>(serviceList);
    bookings.forEach((b) => {
      if (b.service) set.add(b.service);
    });
    return Array.from(set).sort();
  }, [bookings, serviceList]);

  const filteredBookings = useMemo(() => {
    const qGpc = gpcSearch.trim().toLowerCase();
    const qVessel = vesselSearch.trim().toLowerCase();
    const qService = serviceSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (serviceFilter !== 'ALL' && b.service !== serviceFilter) return false;
      if (cargoFilter !== 'ALL' && b.cargoType !== cargoFilter) return false;
      if (onlyChanged && !b.hasUnreviewedChanges) return false;
      if (qGpc && !b.gpcNumber.toLowerCase().includes(qGpc)) return false;
      if (qVessel && !b.vesselName.toLowerCase().includes(qVessel)) return false;
      if (qService && !b.service.toLowerCase().includes(qService)) return false;
      return true;
    });
  }, [bookings, gpcSearch, vesselSearch, serviceSearch, serviceFilter, cargoFilter, onlyChanged]);

  const stats = useMemo(() => {
    let changedCount = 0;
    let baseTeu = 0;
    let killTeu = 0;
    filteredBookings.forEach((b) => {
      if (b.hasUnreviewedChanges) changedCount += 1;
      const sum = summarizeOogItems(getOogItems(b));
      baseTeu += sum.baseTeu;
      killTeu += sum.killTeu;
      if (b.bbk && getBbkItems(b).length > 0) {
        killTeu += b.bbk.slotKill || 0;
      }
    });
    return {
      totalBookings: filteredBookings.length,
      changedCount,
      baseTeu,
      killTeu,
      totalTeu: baseTeu + killTeu,
    };
  }, [filteredBookings]);

  const vesselGroups = useMemo<VesselGroup[]>(() => {
    const map = new Map<string, VesselGroup>();
    for (const b of filteredBookings) {
      const svc = (b.service || '미지정 SERVICE').trim().toUpperCase();
      const vsl = (b.vesselName || '미지정 VESSEL').trim().toUpperCase();
      const dt = (b.sailingDate || '').trim();
      const key = `${svc}__${vsl}`;

      if (!map.has(key)) {
        map.set(key, {
          key,
          service: svc,
          vesselName: vsl,
          sailingDate: dt || 'ETD 미정',
          bookings: [],
          baseTeu: 0,
          killTeu: 0,
          totalTeu: 0,
          changedCount: 0,
        });
      }
      const grp = map.get(key)!;
      if (dt && (grp.sailingDate === 'ETD 미정' || dt < grp.sailingDate)) {
        grp.sailingDate = dt;
      }
      grp.bookings.push(b);
      if (b.hasUnreviewedChanges) grp.changedCount += 1;
      const sum = summarizeOogItems(getOogItems(b));
      grp.baseTeu += sum.baseTeu;
      grp.killTeu += sum.killTeu;
      grp.totalTeu += sum.totalTeu;
      if (b.bbk && getBbkItems(b).length > 0) {
        grp.killTeu += b.bbk.slotKill || 0;
        grp.totalTeu += b.bbk.slotKill || 0;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const svcCmp = a.service.localeCompare(b.service);
      if (svcCmp !== 0) return svcCmp;
      if (a.sailingDate !== b.sailingDate) {
        if (a.sailingDate === 'ETD 미정') return 1;
        if (b.sailingDate === 'ETD 미정') return -1;
        return a.sailingDate.localeCompare(b.sailingDate);
      }
      return a.vesselName.localeCompare(b.vesselName);
    });
  }, [filteredBookings]);

  const isFieldChanged = (b: BookingRecord, ...fields: string[]) => {
    if (!b.hasUnreviewedChanges) return false;
    if (b.changedFields.includes('NEW_BOOKING')) return true;
    return fields.some((f) => b.changedFields.includes(f));
  };

  const handleSaveGroupDate = async (grp: VesselGroup) => {
    if (!editingGroupDate) return;
    setSavingGroupDate(true);
    try {
      for (const b of grp.bookings) {
        await saveBooking(
          {
            ...b,
            sailingDate: editingGroupDate,
            lastUpdatedBy: 'CARRIER',
          },
          'CARRIER'
        );
      }
      setEditingGroupKey(null);
    } finally {
      setSavingGroupDate(false);
    }
  };

  const handleCopyGpcNumber = (gpcNumber: string) => {
    navigator.clipboard.writeText(gpcNumber);
    setCopiedGpc(gpcNumber);
    setTimeout(() => setCopiedGpc(null), 2000);
  };

  const handleSaveSpecs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSpecs(true);
    setSpecsSavedMsg(false);
    try {
      await saveEquipmentSpecs(draftSpecs);
      setSpecsSavedMsg(true);
      setTimeout(() => setSpecsSavedMsg(false), 3000);
    } finally {
      setSavingSpecs(false);
    }
  };

  const handleAddDraftService = () => {
    const clean = newServiceInput.trim().toUpperCase();
    if (!clean) return;
    if (!draftServices.includes(clean)) {
      setDraftServices((prev) => [...prev, clean]);
    }
    setNewServiceInput('');
  };

  const handleRemoveDraftService = (svc: string) => {
    setDraftServices((prev) => prev.filter((s) => s !== svc));
  };

  const handleUpdateDraftService = (idx: number, val: string) => {
    setDraftServices((prev) =>
      prev.map((s, i) => (i === idx ? val.toUpperCase() : s))
    );
  };

  const handleSaveServices = async () => {
    setSavingServices(true);
    setServicesSavedMsg(false);
    try {
      await saveServices(draftServices);
      setServicesSavedMsg(true);
      setTimeout(() => setServicesSavedMsg(false), 3000);
    } finally {
      setSavingServices(false);
    }
  };

  const persistCustomerNotices = async (next: CustomerNotice[]) => {
    setSavingNotices(true);
    setNoticesSavedMsg(false);
    try {
      await saveCustomerNotices(next);
      setNoticesSavedMsg(true);
      setTimeout(() => setNoticesSavedMsg(false), 3000);
    } finally {
      setSavingNotices(false);
    }
  };

  const handleAddNotice = async () => {
    const clean = newNoticeInput.trim();
    if (!clean) return;
    const nextItem: CustomerNotice = {
      id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message: clean,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [...customerNotices, nextItem];
    setNewNoticeInput('');
    await persistCustomerNotices(nextList);
  };

  const handleStartEditNotice = (notice: CustomerNotice) => {
    setEditingNoticeId(notice.id);
    setEditingNoticeText(notice.message);
  };

  const handleSaveEditNotice = async (id: string) => {
    const clean = editingNoticeText.trim();
    if (!clean) return;
    const nextList = customerNotices.map((item) =>
      item.id === id
        ? { ...item, message: clean, updatedAt: new Date().toISOString() }
        : item
    );
    setEditingNoticeId(null);
    setEditingNoticeText('');
    await persistCustomerNotices(nextList);
  };

  const handleDeleteNotice = async (id: string) => {
    const nextList = customerNotices.filter((item) => item.id !== id);
    if (editingNoticeId === id) {
      setEditingNoticeId(null);
      setEditingNoticeText('');
    }
    await persistCustomerNotices(nextList);
  };

  const handleSpecChange = (
    eq: EquipmentType,
    field: 'maxLengthCm' | 'maxWidthCm' | 'maxHeightCm' | 'maxWeightTon',
    value: number
  ) => {
    setDraftSpecs((prev) => ({
      ...prev,
      [eq]: {
        ...prev[eq],
        [field]: value,
      },
    }));
  };

  const handleCreateGpcSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeGpcNumber(newGpcNumber);
    if (!clean) return;
    await saveBooking(
      {
        gpcNumber: clean,
        cargoType: 'OOG',
        forwarderName: newForwarder.trim(),
        service: newService.trim().toUpperCase(),
        vesselName: newVessel.trim().toUpperCase(),
        sailingDate: newDate,
        bookingNumber: '',
        remarks: '선사 사전 발급 GPC',
        lastUpdatedBy: 'CARRIER',
      },
      'CARRIER'
    );
    setNewGpcNumber('');
    setNewForwarder('');
    setNewService('');
    setNewVessel('');
    setNewDate('');
    setNewGpcModalOpen(false);
  };

  const handleExportCsv = () => {
    const headers = [
      'Service',
      'POD',
      'Vessel',
      'SailingDate',
      'GPC',
      'BookingNo',
      'Forwarder',
      'Type',
      'Equipment/FR',
      'Qty',
      'Dimensions',
      'Weight(t)',
      'Classification',
      'BaseTEU',
      'KillTEU',
      'TotalTEU',
      'Remarks',
      'UnreviewedChanges',
      'UpdatedAt',
    ];
    const rows: string[] = [];
    filteredBookings.forEach((b) => {
      const items = getOogItems(b);
      const bbkItems = getBbkItems(b);
      const hasBbk = Boolean(b.bbk && bbkItems.length > 0);

      items.forEach((item) => {
        const isDry = isDryEquipmentType(item.equipmentType);
        rows.push(
          [
            b.service,
            b.pod ?? '',
            b.vesselName,
            b.sailingDate,
            b.gpcNumber,
            b.bookingNumber,
            b.forwarderName,
            isDry ? 'DRY' : 'OOG',
            item.equipmentType,
            item.quantity,
            isDry ? '' : `${item.lengthCm}x${item.widthCm}x${item.heightCm} cm`,
            item.weightTon,
            isDry
              ? ''
              : formatClassificationLabel(
                  specs[item.equipmentType]?.sizeGroup ?? 40,
                  item.classification
                ),
            item.baseTeu,
            item.killTeu,
            item.totalTeu,
            b.remarks ?? '',
            b.hasUnreviewedChanges ? 'CHANGED' : 'OK',
            b.updatedAt,
          ]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        );
      });

      if (hasBbk && b.bbk) {
        const exportBbk =
          bbkItems.length > 0
            ? bbkItems
            : [
                {
                  id: 'bbk-empty',
                  description: '-',
                  lengthCm: 0,
                  widthCm: 0,
                  heightCm: 0,
                  weightTon: 0,
                  quantity: 1,
                },
              ];
        exportBbk.forEach((bItem, bIdx) => {
          const dims =
            bItem.lengthCm || bItem.widthCm || bItem.heightCm
              ? `${bItem.lengthCm}x${bItem.widthCm}x${bItem.heightCm} cm`
              : bItem.description || '-';
          rows.push(
            [
              b.service,
              b.pod ?? '',
              b.vesselName,
              b.sailingDate,
              b.gpcNumber,
              b.bookingNumber,
              b.forwarderName,
              'BBK',
              `FR ${b.bbk?.frCount ?? 0}`,
              bItem.quantity,
              bItem.description && (bItem.lengthCm || bItem.widthCm || bItem.heightCm)
                ? `${bItem.description} (${dims})`
                : dims,
              bItem.weightTon,
              'BBK',
              0,
              bIdx === 0 ? b.bbk?.slotKill ?? 0 : 0,
              bIdx === 0 ? b.bbk?.slotKill ?? 0 : 0,
              b.remarks ?? '',
              b.hasUnreviewedChanges ? 'CHANGED' : 'OK',
              b.updatedAt,
            ]
              .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
              .join(',')
          );
        });
      }
    });

    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MSC_KOREA_BBK_OOG_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  /**
   * Excel-style crisp table rows (combined OOG + BBK items per GPC)
   */
  const renderExcelRows = (b: BookingRecord) => {
    const cellRed = (changed: boolean) =>
      changed ? 'bg-rose-100 text-rose-800 font-bold' : '';

    const oogList = getOogItems(b);
    const bbkList = getBbkItems(b);
    const hasBbk = Boolean(b.bbk && bbkList.length > 0);
    const bbkDisplayList = hasBbk ? bbkList : [];

    const rowCount = Math.max(1, oogList.length + bbkDisplayList.length);

    const renderCommonTail = (isFirstRow: boolean) => (
      <>
        {isFirstRow && (
          <>
            <td
              rowSpan={rowCount}
              className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle whitespace-nowrap text-slate-600 ${cellRed(
                isFieldChanged(b, 'remarks')
              )}`}
            >
              <button
                type="button"
                onClick={() => {
                  if (b.remarks) {
                    setDetailPopup({
                      title: `[${b.gpcNumber}] 비고 (Remarks)`,
                      content: b.remarks,
                    });
                  }
                }}
                title={b.remarks || ''}
                className={`block w-full truncate text-left ${
                  b.remarks ? 'cursor-pointer hover:text-sky-700 hover:underline' : 'cursor-default'
                }`}
              >
                {b.remarks || '-'}
              </button>
            </td>
            <td
              rowSpan={rowCount}
              className="border-r border-b border-slate-300 px-2.5 py-2 align-middle whitespace-nowrap tabular-nums text-[11px] text-slate-600"
            >
              {new Date(b.updatedAt).toLocaleString('ko-KR', {
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              })}
            </td>
            <td
              rowSpan={rowCount}
              className="border-b border-slate-300 px-2.5 py-2 text-right align-middle whitespace-nowrap"
            >
              <div className="inline-flex items-center gap-1">
                {b.hasUnreviewedChanges && (
                  <button
                    type="button"
                    onClick={() => acknowledgeBookingChanges(b.gpcNumber)}
                    className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                  >
                    확인완료
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setHistoryBooking(b)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <History className="h-3 w-3 text-sky-600" />
                  이력({b.history?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`[${b.gpcNumber}] 북킹을 삭제하시겠습니까?`)) {
                      deleteBooking(b.gpcNumber);
                    }
                  }}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="삭제"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </td>
          </>
        )}
      </>
    );

    const renderCommonHead = (isFirstRow: boolean) => {
      if (!isFirstRow) return null;
      return (
        <>
          <td
            rowSpan={rowCount}
            className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle whitespace-nowrap ${
              b.hasUnreviewedChanges ? 'bg-rose-50' : ''
            }`}
          >
            <div className="flex items-center gap-1.5">
              {b.hasUnreviewedChanges && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-rose-600" />
              )}
              <span className="font-mono text-lg font-extrabold tracking-tight text-slate-900">
                {b.gpcNumber}
              </span>
              <button
                type="button"
                onClick={() => handleCopyGpcNumber(b.gpcNumber)}
                className="ml-1 text-[10px] font-medium text-sky-600 hover:underline"
                title="GPC 넘버 복사"
              >
                {copiedGpc === b.gpcNumber ? (
                  <Check className="inline h-3 w-3" />
                ) : (
                  <Copy className="inline h-3 w-3" />
                )}
              </button>
            </div>
          </td>
          {viewMode === 'FLAT' && (
            <>
              <td
                rowSpan={rowCount}
                className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-semibold whitespace-nowrap ${cellRed(
                  isFieldChanged(b, 'service')
                )}`}
              >
                {b.service ? (
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                      getServiceColor(b.service, servicesInBookings).badge
                    }`}
                  >
                    {b.service}
                  </span>
                ) : (
                  '-'
                )}
              </td>
              <td
                rowSpan={rowCount}
                className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle whitespace-nowrap ${cellRed(
                  isFieldChanged(b, 'vesselName')
                )}`}
              >
                {b.vesselName || '-'}
              </td>
              <td
                rowSpan={rowCount}
                className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle tabular-nums whitespace-nowrap ${cellRed(
                  isFieldChanged(b, 'sailingDate')
                )}`}
              >
                {b.sailingDate || '-'}
              </td>
            </>
          )}
          <td
            rowSpan={rowCount}
            className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-medium whitespace-nowrap ${cellRed(
              isFieldChanged(b, 'pod')
            )}`}
          >
            <div className="truncate">{b.pod || '-'}</div>
          </td>
          <td
            rowSpan={rowCount}
            className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-medium whitespace-nowrap ${cellRed(
              isFieldChanged(b, 'forwarderName')
            )}`}
          >
            <div className="truncate">{b.forwarderName || '-'}</div>
          </td>
          <td
            rowSpan={rowCount}
            className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-mono whitespace-nowrap ${cellRed(
              isFieldChanged(b, 'bookingNumber')
            )}`}
          >
            <div className="truncate">{b.bookingNumber || '-'}</div>
          </td>
        </>
      );
    };

    const renderedRows: React.ReactNode[] = [];
    let globalRowIdx = 0;

    // 1. OOG Rows
    oogList.forEach((item, idx) => {
      const isFirst = globalRowIdx === 0;
      globalRowIdx += 1;
      const isDry = isDryEquipmentType(item.equipmentType);
      const oogChanged = isFieldChanged(
        b,
        'oogItems',
        'oog.equipmentType',
        'oog.lengthCm',
        'oog.widthCm',
        'oog.heightCm',
        'oog.classification',
        'oog.killTeu'
      );
      renderedRows.push(
        <tr
          key={`${b.gpcNumber}-oog-${item.id ?? idx}`}
          className={`text-xs hover:bg-sky-50/40 ${
            b.hasUnreviewedChanges ? 'bg-rose-50/20' : 'bg-white'
          }`}
        >
          {renderCommonHead(isFirst)}
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 font-bold whitespace-nowrap ${
              isDry ? 'text-emerald-700' : 'text-sky-700'
            }`}
          >
            {isDry ? 'DRY' : 'OOG'}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 font-semibold whitespace-nowrap ${
              oogChanged
                ? cellRed(true)
                : EQUIPMENT_PASTEL_CELL[item.equipmentType] ?? ''
            }`}
          >
            {item.equipmentType}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 text-right tabular-nums ${cellRed(
              oogChanged
            )}`}
          >
            {item.quantity}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 tabular-nums whitespace-nowrap ${cellRed(
              oogChanged
            )}`}
          >
            {isDry ? '' : `${item.lengthCm} × ${item.widthCm} × ${item.heightCm}`}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 text-right tabular-nums ${cellRed(
              oogChanged
            )}`}
          >
            {item.weightTon}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 font-bold whitespace-nowrap ${
              oogChanged
                ? cellRed(true)
                : isDry
                  ? ''
                  : CLASSIFICATION_PASTEL_CELL[item.classification] ?? ''
            }`}
          >
            {isDry
              ? ''
              : formatClassificationLabel(
                  specs[item.equipmentType]?.sizeGroup ?? 40,
                  item.classification
                )}
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right tabular-nums">
            {item.baseTeu}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 text-right font-semibold tabular-nums text-rose-600 ${cellRed(
              oogChanged
            )}`}
          >
            +{item.killTeu}
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right font-bold tabular-nums text-sky-700">
            {item.totalTeu}
          </td>
          {renderCommonTail(isFirst)}
        </tr>
      );
    });

    // 2. BBK Rows (with FR Count & SLOT KILL as header/merged cells)
    bbkDisplayList.forEach((bItem, bIdx) => {
      const isFirst = globalRowIdx === 0;
      globalRowIdx += 1;
      const bbkItemsChanged = isFieldChanged(b, 'bbk.items', 'bbk.cargoDimensions', 'bbk.weightTon');
      const bbkHeaderChanged = isFieldChanged(b, 'bbk.frCount', 'bbk.slotKill');
      const dimsText =
        bItem.lengthCm || bItem.widthCm || bItem.heightCm
          ? `${bItem.lengthCm} × ${bItem.widthCm} × ${bItem.heightCm}`
          : bItem.description || '-';

      renderedRows.push(
        <tr
          key={`${b.gpcNumber}-bbk-${bItem.id ?? bIdx}`}
          className={`text-xs hover:bg-sky-50/40 ${
            b.hasUnreviewedChanges ? 'bg-rose-50/20' : 'bg-white'
          }`}
        >
          {renderCommonHead(isFirst)}
          {bIdx === 0 && (
            <>
              <td
                rowSpan={bbkDisplayList.length}
                className="border-r border-b border-slate-300 px-2.5 py-2 align-middle font-bold whitespace-nowrap text-amber-700"
              >
                BBK
              </td>
              <td
                rowSpan={bbkDisplayList.length}
                className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-semibold whitespace-nowrap ${
                  bbkHeaderChanged
                    ? cellRed(true)
                    : 'bg-pink-100/80 text-pink-900'
                }`}
              >
                FR {b.bbk?.frCount ?? 0}
              </td>
            </>
          )}
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 text-right tabular-nums ${cellRed(
              bbkItemsChanged
            )}`}
          >
            {bItem.quantity}
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 whitespace-nowrap ${cellRed(
              bbkItemsChanged
            )}`}
          >
            <button
              type="button"
              onClick={() => {
                const full =
                  bItem.description && (bItem.lengthCm || bItem.widthCm || bItem.heightCm)
                    ? `${bItem.description} (${dimsText})`
                    : dimsText;
                if (full && full !== '-') {
                  setDetailPopup({
                    title: `[${b.gpcNumber}] BBK 화물 제원`,
                    content: full,
                  });
                }
              }}
              title={
                bItem.description && (bItem.lengthCm || bItem.widthCm || bItem.heightCm)
                  ? `${bItem.description} (${dimsText})`
                  : dimsText
              }
              className="block w-full truncate text-left tabular-nums hover:text-sky-700"
            >
              {bItem.description && (bItem.lengthCm || bItem.widthCm || bItem.heightCm)
                ? `${bItem.description} (${dimsText})`
                : dimsText}
            </button>
          </td>
          <td
            className={`border-r border-b border-slate-300 px-2.5 py-2 text-right tabular-nums ${cellRed(
              bbkItemsChanged
            )}`}
          >
            {bItem.weightTon}
          </td>
          {bIdx === 0 && (
            <>
              <td
                rowSpan={bbkDisplayList.length}
                className={`border-r border-b border-slate-300 px-2.5 py-2 align-middle font-bold whitespace-nowrap ${CLASSIFICATION_PASTEL_CELL.BBK}`}
              >
                BBK
              </td>
              <td
                rowSpan={bbkDisplayList.length}
                className="border-r border-b border-slate-300 px-2.5 py-2 text-right align-middle tabular-nums"
              >
                0
              </td>
              <td
                rowSpan={bbkDisplayList.length}
                className={`border-r border-b border-slate-300 px-2.5 py-2 text-right align-middle font-semibold tabular-nums text-rose-600 ${cellRed(
                  bbkHeaderChanged
                )}`}
              >
                +{b.bbk?.slotKill ?? 0}
              </td>
              <td
                rowSpan={bbkDisplayList.length}
                className="border-r border-b border-slate-300 px-2.5 py-2 text-right align-middle font-bold tabular-nums text-sky-700"
              >
                {b.bbk?.slotKill ?? 0}
              </td>
            </>
          )}
          {renderCommonTail(isFirst)}
        </tr>
      );
    });

    // 3. Fallback if pre-issued empty GPC
    if (renderedRows.length === 0) {
      renderedRows.push(
        <tr key={b.gpcNumber} className="bg-white text-xs">
          {renderCommonHead(true)}
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-slate-400">
            {b.cargoType}
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-slate-400">-</td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right text-slate-400">
            0
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-slate-400">
            미입력
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right text-slate-400">
            0
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-slate-400">-</td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right text-slate-400">
            0
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right text-slate-400">
            0
          </td>
          <td className="border-r border-b border-slate-300 px-2.5 py-2 text-right text-slate-400">
            0
          </td>
          {renderCommonTail(true)}
        </tr>
      );
    }

    return renderedRows;
  };

  const renderColGroup = (showVesselCols: boolean) =>
    showVesselCols ? (
      <colgroup>
        <col style={{ width: '6.5%' }} />
        <col style={{ width: '5%' }} />
        <col style={{ width: '8%' }} />
        <col style={{ width: '6%' }} />
        <col style={{ width: '5.5%' }} />
        <col style={{ width: '6%' }} />
        <col style={{ width: '5.5%' }} />
        <col style={{ width: '3%' }} />
        <col style={{ width: '4%' }} />
        <col style={{ width: '2.5%' }} />
        <col style={{ width: '11%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '3%' }} />
        <col style={{ width: '3%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '7.5%' }} />
        <col style={{ width: '6%' }} />
        <col style={{ width: '7%' }} />
      </colgroup>
    ) : (
      <colgroup>
        <col style={{ width: '7.5%' }} />
        <col style={{ width: '6.5%' }} />
        <col style={{ width: '7%' }} />
        <col style={{ width: '6.5%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '4.5%' }} />
        <col style={{ width: '3%' }} />
        <col style={{ width: '13%' }} />
        <col style={{ width: '4%' }} />
        <col style={{ width: '4%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '3.5%' }} />
        <col style={{ width: '4%' }} />
        <col style={{ width: '10.5%' }} />
        <col style={{ width: '7%' }} />
        <col style={{ width: '12%' }} />
      </colgroup>
    );

  const renderTableHeader = (showVesselCols: boolean) => (
    <thead>
      <tr className="border-b border-slate-300 bg-slate-100 text-center text-[11px] font-bold whitespace-nowrap text-slate-700">
        <th className="border-r border-slate-300 px-2.5 py-2">GPC No.</th>
        {showVesselCols && (
          <>
            <th className="border-r border-slate-300 px-2.5 py-2">서비스</th>
            <th className="border-r border-slate-300 px-2.5 py-2">선명</th>
            <th className="border-r border-slate-300 px-2.5 py-2">ETD</th>
          </>
        )}
        <th className="border-r border-slate-300 px-2.5 py-2">POD</th>
        <th className="border-r border-slate-300 px-2.5 py-2">포워더</th>
        <th className="border-r border-slate-300 px-2.5 py-2">BKG No.</th>
        <th className="border-r border-slate-300 px-2.5 py-2">구분</th>
        <th className="border-r border-slate-300 px-2.5 py-2">장비 / FR</th>
        <th className="border-r border-slate-300 px-2.5 py-2">수량</th>
        <th className="border-r border-slate-300 px-2.5 py-2">L×W×H (cm)</th>
        <th className="border-r border-slate-300 px-2.5 py-2">중량(t)</th>
        <th className="border-r border-slate-300 px-2.5 py-2">타입</th>
        <th className="border-r border-slate-300 px-2.5 py-2">Base</th>
        <th className="border-r border-slate-300 px-2.5 py-2">Kill</th>
        <th className="border-r border-slate-300 px-2.5 py-2">Total</th>
        <th className="border-r border-slate-300 px-2.5 py-2">비고 (Remarks)</th>
        <th className="border-r border-slate-300 px-2.5 py-2">최종 수정</th>
        <th className="px-2.5 py-2">관리</th>
      </tr>
    </thead>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1920px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <MscLogo
            subtitle="BBK · OOG Carrier Control Tower (Trade & CS)"
            badge="선사 전용 통합 관제"
          />

          <div className="flex flex-wrap items-center gap-4">
            <HeaderContacts />
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200/80">
                <button
                  type="button"
                  onClick={() => setActiveTab('DASHBOARD')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    activeTab === 'DASHBOARD'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Ship className="h-3.5 w-3.5 text-sky-600" />
                  선적 현황
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('SETTINGS')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    activeTab === 'SETTINGS'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5 text-amber-600" />
                  공지 · 장비 · 서비스 설정
                </button>
              </div>

              <a
                href="gpc-admin.html"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                GPC 발급 관리
              </a>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1920px] px-4 py-6 sm:px-6">
        {activeTab === 'DASHBOARD' ? (
          <div className="space-y-5">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">총 북킹 건수</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                  {stats.totalBookings}
                </div>
              </div>

              <div
                onClick={() => setOnlyChanged((v) => !v)}
                className={`cursor-pointer rounded-xl border p-3.5 shadow-2xs transition ${
                  stats.changedCount > 0
                    ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
                  <span>미확인 변경 건</span>
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="mt-1 text-xl font-bold tabular-nums text-rose-600">
                  {stats.changedCount}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">BASE TEU</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                  {stats.baseTeu}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">SLOT KILL TEU</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-rose-600">
                  +{stats.killTeu}
                </div>
              </div>

              <div className="col-span-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 shadow-2xs lg:col-span-1">
                <div className="text-xs font-semibold text-sky-800">TOTAL TEU</div>
                <div className="mt-1 text-xl font-bold tabular-nums text-sky-700">
                  {stats.totalTeu}
                </div>
              </div>
            </div>

            {/* Filter & View Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[140px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={gpcSearch}
                    onChange={(e) => setGpcSearch(e.target.value)}
                    placeholder="GPC 번호 검색..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pr-3 pl-8 text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  />
                </div>

                <div className="relative min-w-[150px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={vesselSearch}
                    onChange={(e) => setVesselSearch(e.target.value)}
                    placeholder="선박명 검색..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pr-3 pl-8 text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  />
                </div>

                <div className="relative min-w-[140px]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    placeholder="서비스명 검색..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50/60 py-1.5 pr-3 pl-8 text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  />
                </div>

                <select
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value="ALL">전체 서비스</option>
                  {servicesInBookings.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <select
                  value={cargoFilter}
                  onChange={(e) =>
                    setCargoFilter(e.target.value as 'ALL' | 'OOG' | 'BBK')
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value="ALL">OOG + BBK</option>
                  <option value="OOG">OOG만</option>
                  <option value="BBK">BBK만</option>
                </select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyChanged}
                    onChange={(e) => setOnlyChanged(e.target.checked)}
                    className="accent-rose-600"
                  />
                  변경 건만 보기
                </label>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('GROUPED')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                      viewMode === 'GROUPED'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    서비스/선박별
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('FLAT')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                      viewMode === 'FLAT'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    전체 엑셀 표
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  엑셀(CSV) 다운로드
                </button>
              </div>
            </div>

            {/* Excel-style Data Area */}
            {loading ? (
              <div className="rounded-xl border border-slate-300 bg-white p-16 text-center text-sm text-slate-400">
                실시간 데이터를 불러오는 중입니다...
              </div>
            ) : filteredBookings.length === 0 ? (
              <div className="rounded-xl border border-slate-300 bg-white p-16 text-center text-sm text-slate-400">
                조건에 해당하는 북킹 데이터가 없습니다.
              </div>
            ) : viewMode === 'GROUPED' ? (
              <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs">
                <div className="w-full overflow-x-hidden">
                  <table className="w-full table-fixed border-collapse text-left">
                    {renderColGroup(false)}
                    {renderTableHeader(false)}
                    <tbody>
                      {vesselGroups.map((grp) => {
                        const svcColor = getServiceColor(grp.service, servicesInBookings);
                        return (
                          <React.Fragment key={grp.key}>
                            <tr className={`border-y border-slate-300 ${svcColor.rowBg}`}>
                              <td colSpan={16} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span
                                      className={`rounded px-2.5 py-0.5 text-xs font-bold shadow-2xs ${svcColor.badge}`}
                                    >
                                      {grp.service}
                                    </span>
                                  <span className="text-sm font-bold text-slate-900">
                                    {grp.vesselName}
                                  </span>
                                  {editingGroupKey === grp.key ? (
                                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2 py-1 ring-1 ring-sky-400">
                                      <input
                                        type="date"
                                        value={editingGroupDate}
                                        onChange={(e) => setEditingGroupDate(e.target.value)}
                                        className="text-xs font-semibold text-slate-800 outline-none"
                                      />
                                      <button
                                        type="button"
                                        disabled={savingGroupDate}
                                        onClick={() => handleSaveGroupDate(grp)}
                                        className="rounded bg-sky-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-sky-700 disabled:opacity-60"
                                      >
                                        {savingGroupDate ? '...' : '저장'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingGroupKey(null)}
                                        className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
                                      >
                                        취소
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingGroupKey(grp.key);
                                        setEditingGroupDate(
                                          grp.sailingDate === 'ETD 미정' ? '' : grp.sailingDate
                                        );
                                      }}
                                      title="선사 권한으로 선박 날짜(ETD) 수정"
                                      className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-sky-50 hover:text-sky-700 hover:ring-sky-300"
                                    >
                                      <Calendar className="h-3 w-3 text-sky-600" />
                                      {grp.sailingDate}
                                      <span className="ml-0.5 text-[10px] font-normal text-sky-600">
                                        (수정)
                                      </span>
                                    </button>
                                  )}
                                  {grp.changedCount > 0 && (
                                    <span className="rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                                      변경 {grp.changedCount}건
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-4 text-xs">
                                  <span className="text-slate-600">
                                    건수 <strong>{grp.bookings.length}</strong>
                                  </span>
                                  <span className="text-slate-600">
                                    Base <strong className="tabular-nums">{grp.baseTeu}</strong>
                                  </span>
                                  <span className="text-slate-600">
                                    Kill{' '}
                                    <strong className="tabular-nums text-rose-600">
                                      +{grp.killTeu}
                                    </strong>
                                  </span>
                                  <span className="font-bold tabular-nums text-sky-800">
                                    Total {grp.totalTeu} TEU
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {grp.bookings.map(renderExcelRows)}
                        </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs">
                <div className="w-full overflow-x-hidden">
                  <table className="w-full table-fixed border-collapse text-left">
                    {renderColGroup(true)}
                    {renderTableHeader(true)}
                    <tbody>{filteredBookings.map(renderExcelRows)}</tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Settings Tab: Customer Notice Marquee + Service List + Equipment Base Dimensions */
          <div className="mx-auto max-w-4xl space-y-6">
            {/* 0. Customer Notice Marquee Management */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Megaphone className="h-4 w-4 text-sky-600" />
                    고객사 포털 상단 공지 관리 (네온 전광판)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    여기에 등록된 공지 메시지는 고객사 포털 최상단 제목 바로 아래에 왼쪽에서 오른쪽으로 네온사인처럼 실시간 표시됩니다.
                  </p>
                </div>
                {noticesSavedMsg && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    공지 저장 및 실시간 반영 완료
                  </span>
                )}
              </div>

              {customerNotices.length > 0 && (
                <div className="mb-4">
                  <div className="mb-1.5 text-[11px] font-semibold text-slate-500">
                    실시간 미리보기 (마우스를 올리면 일시 정지됩니다)
                  </div>
                  <NoticeMarquee notices={customerNotices} className="rounded-xl" />
                </div>
              )}

              <div className="mb-4 flex gap-2">
                <input
                  type="text"
                  value={newNoticeInput}
                  onChange={(e) => setNewNoticeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNotice();
                    }
                  }}
                  placeholder="고객사 포털에 표시할 공지 메시지를 입력하세요 (예: 금주 LION 노선 OOG 서류 마감은 목요일 17:00입니다.)"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={handleAddNotice}
                  disabled={savingNotices || !newNoticeInput.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  공지 추가
                </button>
              </div>

              {customerNotices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                  등록된 고객 공지가 없습니다. 위 입력창에서 공지를 추가하면 고객사 포털 상단에 즉시 표시됩니다.
                </div>
              ) : (
                <div className="space-y-2">
                  {customerNotices.map((notice, idx) => {
                    const isEditing = editingNoticeId === notice.id;
                    return (
                      <div
                        key={notice.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={editingNoticeText}
                              onChange={(e) => setEditingNoticeText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveEditNotice(notice.id);
                                } else if (e.key === 'Escape') {
                                  setEditingNoticeId(null);
                                  setEditingNoticeText('');
                                }
                              }}
                              className="flex-1 rounded-lg border border-sky-400 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none ring-2 ring-sky-100"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEditNotice(notice.id)}
                              disabled={savingNotices || !editingNoticeText.trim()}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              저장
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoticeId(null);
                                setEditingNoticeText('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              <X className="h-3.5 w-3.5" />
                              취소
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-700">
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <span className="block text-sm font-medium text-slate-800 break-all">
                                  {notice.message}
                                </span>
                                {notice.updatedAt && (
                                  <span className="mt-0.5 block text-[11px] tabular-nums text-slate-400">
                                    작성일:{' '}
                                    {new Date(notice.updatedAt).toLocaleDateString('ko-KR', {
                                      year: 'numeric',
                                      month: '2-digit',
                                      day: '2-digit',
                                    })}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditNotice(notice)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-sky-50 hover:text-sky-700"
                                title="편집"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                편집
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteNotice(notice.id)}
                                disabled={savingNotices}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                title="삭제"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                삭제
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 1. Service List Management */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    서비스명 목록 설정 (Service List)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    여기에 등록된 서비스 목록이 화주(포워더) 포털의 서비스 드롭다운 선택지로 제공됩니다.
                  </p>
                </div>
                {servicesSavedMsg && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    서비스 목록 저장 완료
                  </span>
                )}
              </div>

              <div className="mb-4 flex gap-2">
                <input
                  type="text"
                  value={newServiceInput}
                  onChange={(e) => setNewServiceInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftService();
                    }
                  }}
                  placeholder="새 서비스명 입력 (예: DRAGON)"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm uppercase outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={handleAddDraftService}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  서비스 추가
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {draftServices.map((svc, idx) => (
                  <div
                    key={`${svc}-${idx}`}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1.5"
                  >
                    <input
                      type="text"
                      value={svc}
                      onChange={(e) => handleUpdateDraftService(idx, e.target.value)}
                      className="w-full rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 uppercase outline-none ring-1 ring-slate-200 focus:ring-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDraftService(svc)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="삭제"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveServices}
                  disabled={savingServices}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingServices ? '저장 중...' : '서비스 목록 저장'}
                </button>
              </div>
            </section>

            {/* 2. Equipment Base Dimensions */}
            <form
              onSubmit={handleSaveSpecs}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    장비별 기본 사이즈(In-Gauge 한계) 설정
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    여기서 설정한 기준 사이즈는 Firebase에 저장되며, 화주 포털에서 OOG(OH / OW / FV) 자동 판정 기준으로 즉시 사용됩니다.
                  </p>
                </div>
                {specsSavedMsg && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    저장 및 화주 포털 동기화 완료
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {EQUIPMENT_TYPES.map((eq) => {
                  const item = draftSpecs[eq];
                  return (
                    <div
                      key={eq}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5"
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {item.label}
                        </span>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          Base {item.baseTeu} TEU
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            최대 길이 L (cm)
                          </label>
                          <input
                            type="number"
                            value={item.maxLengthCm}
                            onChange={(e) =>
                              handleSpecChange(eq, 'maxLengthCm', Number(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            최대 너비 W (cm)
                          </label>
                          <input
                            type="number"
                            value={item.maxWidthCm}
                            onChange={(e) =>
                              handleSpecChange(eq, 'maxWidthCm', Number(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            최대 높이 H (cm)
                          </label>
                          <input
                            type="number"
                            value={item.maxHeightCm}
                            onChange={(e) =>
                              handleSpecChange(eq, 'maxHeightCm', Number(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            최대 중량 (Ton)
                          </label>
                          <input
                            type="number"
                            step="0.1"
                            value={item.maxWeightTon}
                            onChange={(e) =>
                              handleSpecChange(eq, 'maxWeightTon', Number(e.target.value))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex justify-end">
                <button
                  type="submit"
                  disabled={savingSpecs}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingSpecs ? '저장 중...' : '기본 제원 설정 저장'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Pre-issue GPC Modal */}
      {newGpcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateGpcSlot}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                신규 GPC 넘버 사전 발급
              </h3>
              <button
                type="button"
                onClick={() => setNewGpcModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  GPC 넘버 *
                </label>
                <input
                  type="text"
                  required
                  value={newGpcNumber}
                  onChange={(e) => setNewGpcNumber(e.target.value.toUpperCase())}
                  placeholder="예: GPCKR123"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  포워더명
                </label>
                <input
                  type="text"
                  value={newForwarder}
                  onChange={(e) => setNewForwarder(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    서비스
                  </label>
                  <select
                    value={newService}
                    onChange={(e) => setNewService(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
                  >
                    <option value="">선택</option>
                    {serviceList.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    선박 날짜 (ETD)
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  선명
                </label>
                <input
                  type="text"
                  value={newVessel}
                  onChange={(e) => setNewVessel(e.target.value.toUpperCase())}
                  placeholder="예: MSC GULSUN 425W"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-sky-500"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewGpcModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                발급 및 저장
              </button>
            </div>
          </form>
        </div>
      )}

      <BookingHistoryModal
        booking={historyBooking}
        onClose={() => setHistoryBooking(null)}
      />

      {detailPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          onClick={() => setDetailPopup(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">{detailPopup.title}</h3>
              <button
                type="button"
                onClick={() => setDetailPopup(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
              {detailPopup.content}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
