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
} from 'lucide-react';
import {
  acknowledgeBookingChanges,
  deleteBooking,
  normalizeGpcNumber,
  saveBooking,
  saveEquipmentSpecs,
  subscribeAllBookings,
  subscribeEquipmentSpecs,
} from '../firebase';
import type {
  BookingRecord,
  EquipmentSpecsMap,
  EquipmentType,
} from '../types';
import {
  DEFAULT_EQUIPMENT_SPECS,
  EQUIPMENT_TYPES,
  formatClassificationLabel,
} from '../utils/oogCalculator';
import { MscLogo } from '../components/MscLogo';
import { BookingHistoryModal } from '../components/BookingHistoryModal';

type TabMode = 'DASHBOARD' | 'SETTINGS';
type ViewMode = 'GROUPED' | 'FLAT';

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
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<TabMode>('DASHBOARD');
  const [viewMode, setViewMode] = useState<ViewMode>('GROUPED');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [cargoFilter, setCargoFilter] = useState<'ALL' | 'OOG' | 'BBK'>('ALL');
  const [onlyChanged, setOnlyChanged] = useState(false);

  // Modals & notifications
  const [historyBooking, setHistoryBooking] = useState<BookingRecord | null>(null);
  const [copiedGpc, setCopiedGpc] = useState<string | null>(null);
  const [savingSpecs, setSavingSpecs] = useState(false);
  const [specsSavedMsg, setSpecsSavedMsg] = useState(false);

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
    return () => {
      unsubBookings();
      unsubSpecs();
    };
  }, []);

  const services = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => {
      if (b.service) set.add(b.service);
    });
    return Array.from(set).sort();
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (serviceFilter !== 'ALL' && b.service !== serviceFilter) return false;
      if (cargoFilter !== 'ALL' && b.cargoType !== cargoFilter) return false;
      if (onlyChanged && !b.hasUnreviewedChanges) return false;
      if (q) {
        const hay = [
          b.gpcNumber,
          b.forwarderName,
          b.bookingNumber,
          b.vesselName,
          b.service,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, searchQuery, serviceFilter, cargoFilter, onlyChanged]);

  const stats = useMemo(() => {
    let changedCount = 0;
    let baseTeu = 0;
    let killTeu = 0;
    filteredBookings.forEach((b) => {
      if (b.hasUnreviewedChanges) changedCount += 1;
      if (b.cargoType === 'OOG' && b.oog) {
        baseTeu += b.oog.baseTeu;
        killTeu += b.oog.killTeu;
      } else if (b.cargoType === 'BBK' && b.bbk) {
        killTeu += b.bbk.slotKill;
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
      const svc = b.service || '미지정 SERVICE';
      const vsl = b.vesselName || '미지정 VESSEL';
      const dt = b.sailingDate || 'ETD 미정';
      const key = `${svc}__${vsl}__${dt}`;

      if (!map.has(key)) {
        map.set(key, {
          key,
          service: svc,
          vesselName: vsl,
          sailingDate: dt,
          bookings: [],
          baseTeu: 0,
          killTeu: 0,
          totalTeu: 0,
          changedCount: 0,
        });
      }
      const grp = map.get(key)!;
      grp.bookings.push(b);
      if (b.hasUnreviewedChanges) grp.changedCount += 1;
      if (b.cargoType === 'OOG' && b.oog) {
        grp.baseTeu += b.oog.baseTeu;
        grp.killTeu += b.oog.killTeu;
        grp.totalTeu += b.oog.totalTeu;
      } else if (b.cargoType === 'BBK' && b.bbk) {
        grp.killTeu += b.bbk.slotKill;
        grp.totalTeu += b.bbk.slotKill;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.service !== b.service) return a.service.localeCompare(b.service);
      if (a.sailingDate !== b.sailingDate) return a.sailingDate.localeCompare(b.sailingDate);
      return a.vesselName.localeCompare(b.vesselName);
    });
  }, [filteredBookings]);

  const isFieldChanged = (b: BookingRecord, ...fields: string[]) => {
    if (!b.hasUnreviewedChanges) return false;
    if (b.changedFields.includes('NEW_BOOKING')) return true;
    return fields.some((f) => b.changedFields.includes(f));
  };

  const handleCopyShipperLink = (gpcNumber: string) => {
    const baseUrl = window.location.href.replace(/carrier\.html.*$/, 'index.html');
    const url = `${baseUrl}?gpc=${encodeURIComponent(gpcNumber)}`;
    navigator.clipboard.writeText(url);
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
      'Vessel',
      'SailingDate',
      'GPC',
      'BookingNo',
      'Forwarder',
      'Type',
      'Equipment/FR',
      'Dimensions',
      'Weight(t)',
      'Classification',
      'BaseTEU',
      'KillTEU',
      'TotalTEU',
      'UnreviewedChanges',
      'UpdatedAt',
    ];
    const rows = filteredBookings.map((b) => {
      const equip =
        b.cargoType === 'OOG'
          ? `${b.oog?.equipmentType ?? ''} x${b.oog?.quantity ?? 1}`
          : `FR x${b.bbk?.frCount ?? 0}`;
      const dims =
        b.cargoType === 'OOG'
          ? `${b.oog?.lengthCm ?? 0}x${b.oog?.widthCm ?? 0}x${b.oog?.heightCm ?? 0} cm`
          : b.bbk?.cargoDimensions ?? '';
      const weight = b.cargoType === 'OOG' ? b.oog?.weightTon ?? 0 : b.bbk?.weightTon ?? 0;
      const cls =
        b.cargoType === 'OOG' && b.oog
          ? formatClassificationLabel(
              specs[b.oog.equipmentType]?.sizeGroup ?? 40,
              b.oog.classification
            )
          : 'BBK';
      const baseTeu = b.cargoType === 'OOG' ? b.oog?.baseTeu ?? 0 : 0;
      const killTeu =
        b.cargoType === 'OOG' ? b.oog?.killTeu ?? 0 : b.bbk?.slotKill ?? 0;
      const totalTeu = baseTeu + killTeu;

      return [
        b.service,
        b.vesselName,
        b.sailingDate,
        b.gpcNumber,
        b.bookingNumber,
        b.forwarderName,
        b.cargoType,
        equip,
        dims,
        weight,
        cls,
        baseTeu,
        killTeu,
        totalTeu,
        b.hasUnreviewedChanges ? 'CHANGED' : 'OK',
        b.updatedAt,
      ]
        .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
        .join(',');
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

  const renderBookingRow = (b: BookingRecord) => {
    const isNew = b.changedFields.includes('NEW_BOOKING');
    const cellHighlight = (changed: boolean) =>
      changed
        ? 'bg-rose-50 text-rose-700 font-bold ring-1 ring-inset ring-rose-300 rounded-md px-1.5 py-0.5'
        : '';

    return (
      <tr
        key={b.gpcNumber}
        className={`border-b border-slate-100 text-xs transition hover:bg-slate-50/80 ${
          b.hasUnreviewedChanges ? 'bg-rose-50/30' : 'bg-white'
        }`}
      >
        {/* Status & GPC */}
        <td className="px-4 py-3 whitespace-nowrap">
          <div className="flex items-center gap-2">
            {b.hasUnreviewedChanges && (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500 ring-4 ring-rose-100"
                title="화주 변경사항 미확인"
              />
            )}
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-slate-900">
                  {b.gpcNumber}
                </span>
                {isNew && b.hasUnreviewedChanges && (
                  <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    NEW
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleCopyShipperLink(b.gpcNumber)}
                className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-sky-600 hover:text-sky-800"
              >
                {copiedGpc === b.gpcNumber ? (
                  <>
                    <Check className="h-2.5 w-2.5" /> 복사됨
                  </>
                ) : (
                  <>
                    <Copy className="h-2.5 w-2.5" /> 화주 링크
                  </>
                )}
              </button>
            </div>
          </div>
        </td>

        {/* Forwarder & BKG */}
        <td className="px-4 py-3">
          <div className={cellHighlight(isFieldChanged(b, 'forwarderName'))}>
            <span className="font-semibold text-slate-900">
              {b.forwarderName || '-'}
            </span>
          </div>
          <div
            className={`mt-0.5 font-mono text-[11px] text-slate-500 ${cellHighlight(
              isFieldChanged(b, 'bookingNumber')
            )}`}
          >
            {b.bookingNumber || 'BKG 미입력'}
          </div>
        </td>

        {/* Service / Vessel / Date (shown clearly in flat mode too) */}
        {viewMode === 'FLAT' && (
          <td className="px-4 py-3 whitespace-nowrap">
            <div className={cellHighlight(isFieldChanged(b, 'service'))}>
              <span className="font-semibold text-slate-800">{b.service || '-'}</span>
            </div>
            <div
              className={`mt-0.5 text-[11px] text-slate-500 ${cellHighlight(
                isFieldChanged(b, 'vesselName', 'sailingDate')
              )}`}
            >
              {b.vesselName || '-'} · {b.sailingDate || 'ETD 미정'}
            </div>
          </td>
        )}

        {/* Cargo Type */}
        <td className="px-4 py-3 whitespace-nowrap">
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${
              b.cargoType === 'OOG'
                ? 'bg-sky-50 text-sky-700 ring-sky-200'
                : 'bg-amber-50 text-amber-700 ring-amber-200'
            } ${isFieldChanged(b, 'cargoType') ? 'ring-2 ring-rose-500' : ''}`}
          >
            {b.cargoType}
          </span>
        </td>

        {/* Equipment / FR */}
        <td className="px-4 py-3 whitespace-nowrap">
          {b.cargoType === 'OOG' && b.oog ? (
            <div
              className={cellHighlight(
                isFieldChanged(b, 'oog.equipmentType', 'oog.quantity')
              )}
            >
              <span className="font-semibold text-slate-800">
                {b.oog.equipmentType}
              </span>
              <span className="ml-1 text-slate-500">× {b.oog.quantity}</span>
            </div>
          ) : (
            <div className={cellHighlight(isFieldChanged(b, 'bbk.frCount'))}>
              <span className="font-semibold text-slate-800">
                FR {b.bbk?.frCount ?? 0}대
              </span>
            </div>
          )}
        </td>

        {/* Dimensions & Weight */}
        <td className="px-4 py-3">
          {b.cargoType === 'OOG' && b.oog ? (
            <div
              className={`tabular-nums ${cellHighlight(
                isFieldChanged(
                  b,
                  'oog.lengthCm',
                  'oog.widthCm',
                  'oog.heightCm',
                  'oog.weightTon'
                )
              )}`}
            >
              <span>
                {b.oog.lengthCm} × {b.oog.widthCm} × {b.oog.heightCm} cm
              </span>
              <span className="ml-2 text-slate-500">({b.oog.weightTon}t)</span>
            </div>
          ) : (
            <div
              className={cellHighlight(
                isFieldChanged(b, 'bbk.cargoDimensions', 'bbk.weightTon')
              )}
            >
              <span>{b.bbk?.cargoDimensions || '-'}</span>
              {b.bbk?.weightTon ? (
                <span className="ml-1.5 text-slate-500">({b.bbk.weightTon}t)</span>
              ) : null}
            </div>
          )}
        </td>

        {/* Classification & Kill TEU */}
        <td className="px-4 py-3 whitespace-nowrap">
          {b.cargoType === 'OOG' && b.oog ? (
            <div
              className={`flex items-center gap-2 ${cellHighlight(
                isFieldChanged(b, 'oog.classification', 'oog.killTeu')
              )}`}
            >
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  b.oog.classification === 'FV'
                    ? 'bg-rose-100 text-rose-800'
                    : b.oog.classification === 'IG'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {formatClassificationLabel(
                  specs[b.oog.equipmentType]?.sizeGroup ?? 40,
                  b.oog.classification
                )}
              </span>
              <span className="tabular-nums font-semibold text-rose-600">
                Kill +{b.oog.killTeu}
              </span>
              <span className="tabular-nums text-slate-400">
                (총 {b.oog.totalTeu} TEU)
              </span>
            </div>
          ) : (
            <div className={cellHighlight(isFieldChanged(b, 'bbk.slotKill'))}>
              <span className="tabular-nums font-semibold text-rose-600">
                Kill +{b.bbk?.slotKill ?? 0} TEU
              </span>
            </div>
          )}
        </td>

        {/* Updated At */}
        <td className="px-4 py-3 whitespace-nowrap text-[11px] tabular-nums text-slate-500">
          {new Date(b.updatedAt).toLocaleString('ko-KR', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })}
        </td>

        {/* Actions */}
        <td className="px-4 py-3 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            {b.hasUnreviewedChanges && (
              <button
                type="button"
                onClick={() => acknowledgeBookingChanges(b.gpcNumber)}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-rose-700"
                title="변경사항 확인 완료 처리"
              >
                <CheckCircle2 className="h-3 w-3" />
                확인완료
              </button>
            )}
            <button
              type="button"
              onClick={() => setHistoryBooking(b)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <History className="h-3 w-3 text-sky-600" />
              이력 ({b.history?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`[${b.gpcNumber}] 북킹을 삭제하시겠습니까?`)) {
                  deleteBooking(b.gpcNumber);
                }
              }}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              title="삭제"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <MscLogo
            subtitle="BBK · OOG Carrier Control Tower (Trade & CS)"
            badge="선사 전용 통합 관제"
          />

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
                선적 현황 (서비스/선박별)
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
                장비 기본 사이즈 설정
              </button>
            </div>

            <button
              type="button"
              onClick={() => setNewGpcModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              GPC 사전 발급
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'DASHBOARD' ? (
          <div className="space-y-6">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">총 북킹 건수</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {stats.totalBookings}
                </div>
              </div>

              <div
                onClick={() => setOnlyChanged((v) => !v)}
                className={`cursor-pointer rounded-2xl border p-4 shadow-2xs transition ${
                  stats.changedCount > 0
                    ? 'border-rose-200 bg-rose-50/70 hover:bg-rose-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
                  <span>미확인 변경 건</span>
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-rose-600">
                  {stats.changedCount}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">BASE TEU</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {stats.baseTeu}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="text-xs font-medium text-slate-500">SLOT KILL TEU</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-rose-600">
                  +{stats.killTeu}
                </div>
              </div>

              <div className="col-span-2 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 shadow-2xs lg:col-span-1">
                <div className="text-xs font-semibold text-sky-800">TOTAL TEU</div>
                <div className="mt-1 text-2xl font-bold tabular-nums text-sky-700">
                  {stats.totalTeu}
                </div>
              </div>
            </div>

            {/* Filter & View Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex flex-1 flex-wrap items-center gap-3">
                <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="GPC, 포워더, 선명, BKG 검색..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pr-3 pl-9 text-xs text-slate-900 outline-none transition focus:border-sky-500 focus:bg-white"
                  />
                </div>

                <select
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value="ALL">전체 서비스 (All Services)</option>
                  {services.map((s) => (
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
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
                >
                  <option value="ALL">전체 화물 (OOG + BBK)</option>
                  <option value="OOG">OOG만 보기</option>
                  <option value="BBK">BBK만 보기</option>
                </select>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyChanged}
                    onChange={(e) => setOnlyChanged(e.target.checked)}
                    className="accent-rose-600"
                  />
                  변경된 건만 보기
                </label>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('GROUPED')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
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
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      viewMode === 'FLAT'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    전체 목록
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  CSV 내보내기
                </button>
              </div>
            </div>

            {/* Main Data Area */}
            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center text-sm text-slate-400">
                실시간 데이터를 불러오는 중입니다...
              </div>
            ) : filteredBookings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center text-sm text-slate-400">
                조건에 해당하는 북킹 데이터가 없습니다.
              </div>
            ) : viewMode === 'GROUPED' ? (
              <div className="space-y-5">
                {vesselGroups.map((grp) => (
                  <div
                    key={grp.key}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                  >
                    {/* Group Header: Service / Vessel / Sailing Date */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-400">
                          {grp.service}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {grp.vesselName}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                          <Calendar className="h-3.5 w-3.5 text-sky-600" />
                          {grp.sailingDate}
                        </span>
                        {grp.changedCount > 0 && (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            변경 {grp.changedCount}건
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-slate-500">
                          건수 <strong className="text-slate-900">{grp.bookings.length}</strong>
                        </span>
                        <span className="text-slate-500">
                          Base <strong className="tabular-nums text-slate-900">{grp.baseTeu}</strong>
                        </span>
                        <span className="text-slate-500">
                          Kill{' '}
                          <strong className="tabular-nums text-rose-600">+{grp.killTeu}</strong>
                        </span>
                        <span className="rounded-lg bg-sky-100/80 px-2.5 py-1 font-bold tabular-nums text-sky-800">
                          Total {grp.totalTeu} TEU
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-white text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            <th className="px-4 py-2.5">GPC No.</th>
                            <th className="px-4 py-2.5">포워더 / BKG</th>
                            <th className="px-4 py-2.5">구분</th>
                            <th className="px-4 py-2.5">장비 / FR</th>
                            <th className="px-4 py-2.5">화물 제원 / 중량</th>
                            <th className="px-4 py-2.5">판정 / Slot Kill</th>
                            <th className="px-4 py-2.5">최종 수정</th>
                            <th className="px-4 py-2.5 text-right">관리</th>
                          </tr>
                        </thead>
                        <tbody>{grp.bookings.map(renderBookingRow)}</tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-3">GPC No.</th>
                        <th className="px-4 py-3">포워더 / BKG</th>
                        <th className="px-4 py-3">서비스 / 선명 / ETD</th>
                        <th className="px-4 py-3">구분</th>
                        <th className="px-4 py-3">장비 / FR</th>
                        <th className="px-4 py-3">화물 제원 / 중량</th>
                        <th className="px-4 py-3">판정 / Slot Kill</th>
                        <th className="px-4 py-3">최종 수정</th>
                        <th className="px-4 py-3 text-right">관리</th>
                      </tr>
                    </thead>
                    <tbody>{filteredBookings.map(renderBookingRow)}</tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Equipment Base Dimensions Settings Tab */
          <form onSubmit={handleSaveSpecs} className="mx-auto max-w-4xl space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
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
            </div>
          </form>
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
                  placeholder="예: GPSKRB123"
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
                  placeholder="예: LX 판토스"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    서비스
                  </label>
                  <input
                    type="text"
                    value={newService}
                    onChange={(e) => setNewService(e.target.value.toUpperCase())}
                    placeholder="예: LION"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-sky-500"
                  />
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
    </div>
  );
};
