import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Save,
  History,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Plus,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  getIssuedGpc,
  normalizeGpcNumber,
  saveBooking,
  subscribeBookingByGpc,
  subscribeBookingsByForwarder,
  subscribeCustomerNotices,
  subscribeEquipmentSpecs,
  subscribeIssuedGpc,
  subscribeServices,
} from '../firebase';
import type {
  BbkCargoItem,
  BookingRecord,
  CargoType,
  CustomerNotice,
  EquipmentSpecsMap,
  EquipmentType,
  IssuedGpc,
  OogDetails,
} from '../types';
import {
  calculateOogMetrics,
  DEFAULT_EQUIPMENT_SPECS,
  DEFAULT_SERVICES,
  EQUIPMENT_TYPES,
  formatClassificationLabel,
  getBbkItems,
  getOogItems,
  isDryEquipmentType,
  summarizeOogItems,
} from '../utils/oogCalculator';
import { MscLogo } from '../components/MscLogo';
import { HeaderContacts } from '../components/HeaderContacts';
import { OogVisualizer } from '../components/OogVisualizer';
import { BookingHistoryModal } from '../components/BookingHistoryModal';
import { NoticeMarquee } from '../components/NoticeMarquee';

export const ShipperPortal: React.FC = () => {
  const [gpcInput, setGpcInput] = useState('');
  const [activeGpc, setActiveGpc] = useState<string | null>(null);
  const [issuedMeta, setIssuedMeta] = useState<IssuedGpc | null>(null);
  const [checkingGpc, setCheckingGpc] = useState(false);
  const [existingBooking, setExistingBooking] = useState<BookingRecord | null>(null);
  const [loadingBooking, setLoadingBooking] = useState(false);
  const [specs, setSpecs] = useState<EquipmentSpecsMap>(DEFAULT_EQUIPMENT_SPECS);
  const [serviceList, setServiceList] = useState<string[]>(DEFAULT_SERVICES);
  const [customerNotices, setCustomerNotices] = useState<CustomerNotice[]>([]);

  // Common form state (forwarderName starts completely empty!)
  const [cargoType, setCargoType] = useState<CargoType>('OOG');
  const [forwarderName, setForwarderName] = useState('');
  const [service, setService] = useState('');
  const [pod, setPod] = useState('');
  const [vesselName, setVesselName] = useState('');
  const [sailingDate, setSailingDate] = useState('');
  const [bookingNumber, setBookingNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  // BBK header + multi-cargo state (starts empty)
  const [frCount, setFrCount] = useState<number>(0);
  const [slotKill, setSlotKill] = useState<number>(0);
  const [bbkItems, setBbkItems] = useState<BbkCargoItem[]>([]);
  const [editingBbkId, setEditingBbkId] = useState<string | null>(null);
  const [bbkDesc, setBbkDesc] = useState('');
  const [bbkLengthCm, setBbkLengthCm] = useState<number>(0);
  const [bbkWidthCm, setBbkWidthCm] = useState<number>(0);
  const [bbkHeightCm, setBbkHeightCm] = useState<number>(0);
  const [bbkWeightTon, setBbkWeightTon] = useState<number>(0);
  const [bbkQty, setBbkQty] = useState<number>(1);

  // Multi-OOG state (starts empty)
  const [oogItems, setOogItems] = useState<OogDetails[]>([]);
  const [editingOogId, setEditingOogId] = useState<string | null>(null);
  const [equipmentType, setEquipmentType] = useState<EquipmentType>('40FR');
  const [forwarderBookings, setForwarderBookings] = useState<BookingRecord[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [lengthCm, setLengthCm] = useState<number>(0);
  const [widthCm, setWidthCm] = useState<number>(0);
  const [heightCm, setHeightCm] = useState<number>(0);
  const [oogWeightTon, setOogWeightTon] = useState<number>(0);

  // UI feedback
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Subscribe to Carrier Equipment Base Specs, Services & Customer Notices from Firebase
  useEffect(() => {
    const unsubSpecs = subscribeEquipmentSpecs((nextSpecs) => setSpecs(nextSpecs));
    const unsubSvcs = subscribeServices((nextSvcs) => setServiceList(nextSvcs));
    const unsubNotices = subscribeCustomerNotices((nextNotices) =>
      setCustomerNotices(nextNotices)
    );
    return () => {
      unsubSpecs();
      unsubSvcs();
      unsubNotices();
    };
  }, []);

  // Subscribe to the active GPC's issued metadata (for real-time GPC special notice updates)
  useEffect(() => {
    if (!activeGpc) return;
    const unsubIssued = subscribeIssuedGpc(activeGpc, (issued) => {
      if (issued) setIssuedMeta(issued);
    });
    return () => unsubIssued();
  }, [activeGpc]);

  // Support ?gpc=GPCKR123 deep-link (validated against issuedGpcs)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gpcParam = params.get('gpc');
    if (gpcParam) {
      const clean = normalizeGpcNumber(gpcParam);
      if (clean) {
        setGpcInput(clean);
        getIssuedGpc(clean).then((issued) => {
          if (issued) {
            setIssuedMeta(issued);
            setActiveGpc(clean);
          } else {
            setErrorMsg(
              `[${clean}] 등록되지 않은 GPC 넘버입니다. MSC KOREA에서 발급받은 유효한 GPC 넘버를 입력해 주세요.`
            );
          }
        });
      }
    }
  }, []);

  // Subscribe ONLY to the active GPC booking
  useEffect(() => {
    if (!activeGpc) {
      setExistingBooking(null);
      return;
    }
    setLoadingBooking(true);
    setErrorMsg(null);
    const unsub = subscribeBookingByGpc(
      activeGpc,
      (record) => {
        setExistingBooking(record);
        setLoadingBooking(false);
        if (record) {
          setCargoType('OOG');
          setForwarderName(record.forwarderName ?? '');
          setService(record.service ?? '');
          setPod(record.pod ?? '');
          setVesselName(record.vesselName ?? '');
          setSailingDate(record.sailingDate ?? '');
          setBookingNumber(record.bookingNumber ?? '');
          setRemarks(record.remarks ?? '');
          if (record.bbk) {
            setFrCount(record.bbk.frCount ?? 0);
            setSlotKill(record.bbk.slotKill ?? 0);
            setBbkItems(getBbkItems(record));
          } else {
            setFrCount(0);
            setSlotKill(0);
            setBbkItems([]);
          }
          setBbkDesc('');
          setBbkLengthCm(0);
          setBbkWidthCm(0);
          setBbkHeightCm(0);
          setBbkWeightTon(0);
          setBbkQty(1);

          setOogItems(getOogItems(record));
          setLengthCm(0);
          setWidthCm(0);
          setHeightCm(0);
          setOogWeightTon(0);
          setQuantity(1);
        } else {
          // New GPC: start on OOG tab with empty values
          setCargoType('OOG');
          setForwarderName(issuedMeta?.forwarderName ?? '');
          setService(issuedMeta?.service ?? '');
          setPod(issuedMeta?.pod ?? '');
          setVesselName(issuedMeta?.vesselName ?? '');
          setSailingDate(issuedMeta?.sailingDate ?? '');
          setBookingNumber('');
          setRemarks('');
          setOogItems([]);
          setEditingOogId(null);
          setLengthCm(0);
          setWidthCm(0);
          setHeightCm(0);
          setOogWeightTon(0);
          setQuantity(1);
          setFrCount(0);
          setSlotKill(0);
          setBbkItems([]);
          setEditingBbkId(null);
          setBbkDesc('');
          setBbkLengthCm(0);
          setBbkWidthCm(0);
          setBbkHeightCm(0);
          setBbkWeightTon(0);
          setBbkQty(1);
        }
      },
      (err) => {
        setLoadingBooking(false);
        setErrorMsg(`데이터베이스 연결 오류: ${err.message}`);
      }
    );
    return () => unsub();
  }, [activeGpc]);

  // Subscribe to all bookings matching the same forwarderName (across all GPCs)
  useEffect(() => {
    if (!activeGpc || !forwarderName.trim()) {
      setForwarderBookings([]);
      return;
    }
    const unsub = subscribeBookingsByForwarder(forwarderName, (list) => {
      setForwarderBookings(list);
    });
    return () => unsub();
  }, [activeGpc, forwarderName]);

  const oogPreview = useMemo(() => {
    return calculateOogMetrics(
      equipmentType,
      Number(lengthCm) || 0,
      Number(widthCm) || 0,
      Number(heightCm) || 0,
      Number(oogWeightTon) || 0,
      Number(quantity) || 1,
      specs,
      editingOogId ?? undefined
    );
  }, [equipmentType, lengthCm, widthCm, heightCm, oogWeightTon, quantity, specs, editingOogId]);

  const isDrySelected = isDryEquipmentType(equipmentType);

  const oogTotals = useMemo(() => summarizeOogItems(oogItems), [oogItems]);

  const serviceOptions = useMemo(() => {
    if (service && !serviceList.includes(service)) {
      return [service, ...serviceList];
    }
    return serviceList;
  }, [service, serviceList]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeGpcNumber(gpcInput);
    if (!clean) {
      setErrorMsg('이메일로 안내받으신 GPC 넘버를 입력해 주세요. (예: GPCKR123)');
      return;
    }
    setCheckingGpc(true);
    setErrorMsg(null);
    setSaveSuccess(null);
    try {
      const issued = await getIssuedGpc(clean);
      if (!issued) {
        setErrorMsg(
          `[${clean}] 등록되지 않은 GPC 넘버입니다. MSC KOREA에서 발급받은 유효한 GPC 넘버만 접속할 수 있습니다.`
        );
        return;
      }
      setIssuedMeta(issued);
      setActiveGpc(clean);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'GPC 확인 중 오류가 발생했습니다.');
    } finally {
      setCheckingGpc(false);
    }
  };

  const handleResetGpc = () => {
    setActiveGpc(null);
    setExistingBooking(null);
    setSaveSuccess(null);
    setErrorMsg(null);
    setEditingOogId(null);
  };

  const handleAddOrUpdateOogItem = () => {
    const computed = calculateOogMetrics(
      equipmentType,
      Number(lengthCm) || 0,
      Number(widthCm) || 0,
      Number(heightCm) || 0,
      Number(oogWeightTon) || 0,
      Number(quantity) || 1,
      specs,
      editingOogId ?? undefined
    );

    if (editingOogId) {
      setOogItems((prev) =>
        prev.map((item) => (item.id === editingOogId ? computed : item))
      );
      setEditingOogId(null);
    } else {
      setOogItems((prev) => [...prev, computed]);
    }
  };

  const handleEditOogItem = (item: OogDetails) => {
    setEditingOogId(item.id ?? null);
    setEquipmentType(item.equipmentType);
    setQuantity(item.quantity);
    setLengthCm(item.lengthCm);
    setWidthCm(item.widthCm);
    setHeightCm(item.heightCm);
    setOogWeightTon(item.weightTon);
  };

  const handleDeleteOogItem = (id?: string) => {
    if (!id) return;
    setOogItems((prev) => prev.filter((item) => item.id !== id));
    if (editingOogId === id) {
      setEditingOogId(null);
    }
  };

  const handleAddOrUpdateBbkItem = () => {
    const item: BbkCargoItem = {
      id: editingBbkId ?? `bbk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      description: bbkDesc.trim(),
      lengthCm: Number(bbkLengthCm) || 0,
      widthCm: Number(bbkWidthCm) || 0,
      heightCm: Number(bbkHeightCm) || 0,
      weightTon: Number(bbkWeightTon) || 0,
      quantity: Math.max(1, Number(bbkQty) || 1),
    };
    if (editingBbkId) {
      setBbkItems((prev) => prev.map((x) => (x.id === editingBbkId ? item : x)));
      setEditingBbkId(null);
    } else {
      setBbkItems((prev) => [...prev, item]);
    }
  };

  const handleEditBbkItem = (item: BbkCargoItem) => {
    setEditingBbkId(item.id);
    setBbkDesc(item.description ?? '');
    setBbkLengthCm(item.lengthCm);
    setBbkWidthCm(item.widthCm);
    setBbkHeightCm(item.heightCm);
    setBbkWeightTon(item.weightTon);
    setBbkQty(item.quantity);
  };

  const handleDeleteBbkItem = (id: string) => {
    setBbkItems((prev) => prev.filter((x) => x.id !== id));
    if (editingBbkId === id) {
      setEditingBbkId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGpc) return;
    if (!forwarderName.trim() || !vesselName.trim() || !service.trim()) {
      setErrorMsg('포워더명, 서비스, 선명은 필수 입력 항목입니다.');
      return;
    }

    // Auto-include current active tab's item ONLY if user actually entered dimensions/weight
    let finalOogItems = oogItems;
    if (
      cargoType === 'OOG' &&
      finalOogItems.length === 0 &&
      (lengthCm > 0 || widthCm > 0 || heightCm > 0 || oogWeightTon > 0)
    ) {
      finalOogItems = [oogPreview];
      setOogItems(finalOogItems);
    }

    let finalBbkItems = bbkItems;
    if (
      cargoType === 'BBK' &&
      finalBbkItems.length === 0 &&
      (bbkLengthCm > 0 || bbkWidthCm > 0 || bbkHeightCm > 0 || bbkWeightTon > 0 || bbkDesc.trim())
    ) {
      finalBbkItems = [
        {
          id: `bbk-${Date.now()}`,
          description: bbkDesc.trim(),
          lengthCm: Number(bbkLengthCm) || 0,
          widthCm: Number(bbkWidthCm) || 0,
          heightCm: Number(bbkHeightCm) || 0,
          weightTon: Number(bbkWeightTon) || 0,
          quantity: Math.max(1, Number(bbkQty) || 1),
        },
      ];
      setBbkItems(finalBbkItems);
    }

    const hasBbkData = finalBbkItems.length > 0;

    setSaving(true);
    setErrorMsg(null);
    setSaveSuccess(null);

    try {
      await saveBooking(
        {
          gpcNumber: activeGpc,
          cargoType,
          forwarderName: forwarderName.trim(),
          service: service.trim().toUpperCase(),
          pod: pod.trim().toUpperCase(),
          vesselName: vesselName.trim().toUpperCase(),
          sailingDate,
          bookingNumber: bookingNumber.trim().toUpperCase(),
          remarks: remarks.trim(),
          lastUpdatedBy: 'SHIPPER',
          oog: undefined,
          oogItems: finalOogItems.length > 0 ? finalOogItems : undefined,
          bbk: hasBbkData
            ? {
                frCount: Number(frCount) || 0,
                slotKill: Number(slotKill) || 0,
                items: finalBbkItems,
              }
            : undefined,
        },
        'SHIPPER'
      );

      setSaveSuccess(
        `[${activeGpc}] 북킹 정보가 성공적으로 저장되었습니다. 아래 저장 내역에서 확인하실 수 있습니다.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const bottomBookings = useMemo(() => {
    if (forwarderBookings.length > 0) return forwarderBookings;
    return existingBooking ? [existingBooking] : [];
  }, [forwarderBookings, existingBooking]);

  const welcomeCustomerName =
    issuedMeta?.forwarderName?.trim() || forwarderName.trim();

  return (
    <div className="min-h-screen bg-maritime-grid text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <MscLogo
            subtitle="BBK · OOG Customer Booking Portal"
            badge="고객사 전용 포털"
          />

          <div className="flex items-center gap-4">
            <HeaderContacts />
            {activeGpc && (
              <div className="flex items-center gap-2">
                {existingBooking && (
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5 text-sky-600" />
                    변경 이력 ({existingBooking.history?.length ?? 0})
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetGpc}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  다른 GPC
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <NoticeMarquee notices={customerNotices} />

      {activeGpc && issuedMeta?.specialNotice?.trim() && (
        <NoticeMarquee
          notices={[
            {
              id: `gpc-${activeGpc}`,
              message: issuedMeta.specialNotice.trim(),
              updatedAt: issuedMeta.specialNoticeUpdatedAt || issuedMeta.updatedAt || '',
            },
          ]}
          variant="blue"
          speedPxPerSec={105}
          badgeLabel={`${activeGpc} NOTICE`}
        />
      )}

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        {!activeGpc ? (
          /* Step 1: GPC Number Access Gate */
          <div className="mx-auto mt-8 max-w-xl">
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                GPC 넘버로 북킹 정보 입력 및 조회
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                MSC KOREA로부터 이메일로 발급받으신 고유 시퀀스 번호(예:{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  GPCKR123
                </code>
                )를 입력하시면 해당 건의 화물 제원, 모선, OOG/BBK 정보를 입력 및 수정하실 수 있습니다.
              </p>

              <form onSubmit={handleLookup} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    GPC Number
                  </label>
                  <input
                    type="text"
                    value={gpcInput}
                    onChange={(e) => setGpcInput(e.target.value.toUpperCase())}
                    placeholder="예: GPCKR123"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-4 py-3.5 font-mono text-base font-semibold tracking-wider text-slate-900 uppercase transition outline-none focus:border-sky-500 focus:bg-white focus:ring-4 focus:ring-sky-500/10"
                    autoFocus
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={checkingGpc}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:opacity-60"
                >
                  <Search className="h-4 w-4" />
                  {checkingGpc ? 'GPC 확인 중...' : '북킹 포털 접속하기'}
                </button>
              </form>

              <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-200/60">
                보안 안내: 입력하신 GPC 번호에 해당하는 북킹 정보만 조회 및 수정 가능하며, 타 화주의 정보는 접근할 수 없습니다.
              </div>
            </div>
          </div>
        ) : (
          /* Step 2: Booking Entry & Edit Workspace */
          <div className="space-y-6">
            {/* Vibrant Light-Mode Welcome Banner when Forwarder Name is set */}
            {welcomeCustomerName && (
              <div className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-r from-sky-50 via-white to-amber-50/90 px-7 py-6 shadow-md shadow-sky-100/60">
                {/* Decorative light-mode maritime graphic */}
                <div className="pointer-events-none absolute -top-10 -right-10 h-44 w-44 rounded-full bg-gradient-to-br from-sky-200/40 to-amber-200/40 blur-2xl" />
                <div className="pointer-events-none absolute right-6 bottom-0 opacity-20">
                  <svg width="180" height="72" viewBox="0 0 180 72" fill="none">
                    <path
                      d="M0 54C30 34 60 34 90 54C120 74 150 74 180 54V72H0V54Z"
                      fill="url(#mscWave)"
                    />
                    <path
                      d="M0 36C35 16 70 16 105 36C140 56 160 52 180 38V72H0V36Z"
                      fill="url(#mscWave2)"
                      opacity="0.55"
                    />
                    <defs>
                      <linearGradient id="mscWave" x1="0" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#0284C7" />
                        <stop offset="1" stopColor="#D97706" />
                      </linearGradient>
                      <linearGradient id="mscWave2" x1="0" y1="0" x2="180" y2="0" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#38BDF8" />
                        <stop offset="1" stopColor="#F59E0B" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>

                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="mb-1.5 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold tracking-wide text-sky-700 shadow-2xs ring-1 ring-sky-200">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      MSC KOREA PROJECT CARGO PORTAL
                    </div>
                    <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                      <span className="bg-gradient-to-r from-sky-700 via-indigo-700 to-amber-600 bg-clip-text text-transparent">
                        {welcomeCustomerName}
                      </span>
                      님, 환영합니다!
                    </h2>
                    <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                      MSC KOREA 고객사 전용 BBK · OOG 북킹 시스템에 접속하셨습니다. 아래에서 화물 제원 및 선적 일정을 간편하게 입력·수정하실 수 있습니다.
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 rounded-2xl bg-white/85 px-5 py-3 text-right shadow-2xs ring-1 ring-slate-200/80 backdrop-blur-xs">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Active GPC Code
                    </span>
                    <span className="font-mono text-3xl font-black tracking-tight text-sky-900">
                      {activeGpc}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Status Banner (no dark-navy GPC square icon) */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-lg bg-sky-100 px-3 py-1 font-mono text-sm font-extrabold text-sky-800">
                      GPC
                    </span>
                    <h2 className="font-mono text-4xl font-black tracking-tight text-slate-900">
                      {activeGpc}
                    </h2>
                    {loadingBooking ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                        불러오는 중...
                      </span>
                    ) : existingBooking ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        등록된 북킹 (수정 가능)
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        신규 입력 대기
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {existingBooking
                      ? `최종 수정: ${new Date(existingBooking.updatedAt).toLocaleString('ko-KR')}`
                      : '아래 항목을 입력 후 저장하시면 MSC KOREA 시스템에 즉시 반영됩니다.'}
                  </p>
                </div>

                {/* Cargo Type Switcher */}
                <div className="inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setCargoType('OOG')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                      cargoType === 'OOG'
                        ? 'bg-white text-sky-700 shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    OOG (Out of Gauge)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCargoType('BBK')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                      cargoType === 'BBK'
                        ? 'bg-white text-amber-700 shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    BBK (Breakbulk)
                  </button>
                </div>
              </div>

              {saveSuccess && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-medium text-emerald-800 shadow-2xs">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  {saveSuccess}
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm font-medium text-rose-800 shadow-2xs">
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
                  {errorMsg}
                </div>
              )}

              {/* Common Booking & Vessel Info */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-5 border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    기본 북킹 및 모선 정보 (General & Vessel Info)
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      포워더명 (Forwarder Name) *
                    </label>
                    <input
                      type="text"
                      required
                      value={forwarderName}
                      onChange={(e) => setForwarderName(e.target.value)}
                      placeholder="포워더명을 입력하세요"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      북킹 넘버 (Booking No. / 선택)
                    </label>
                    <input
                      type="text"
                      value={bookingNumber}
                      onChange={(e) => setBookingNumber(e.target.value.toUpperCase())}
                      placeholder="미확정 시 빈칸 가능"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 uppercase outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      서비스 (Service) *
                    </label>
                    <select
                      required
                      value={service}
                      onChange={(e) => setService(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    >
                      <option value="">서비스 선택</option>
                      {serviceOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      선명 (Vessel Name) *
                    </label>
                    <input
                      type="text"
                      required
                      value={vesselName}
                      onChange={(e) => setVesselName(e.target.value.toUpperCase())}
                      placeholder="예: MSC GULSUN 425W"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 uppercase outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      선박 날짜 / ETD (Sailing Date)
                    </label>
                    <input
                      type="date"
                      value={sailingDate}
                      onChange={(e) => setSailingDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      POD (양하항)
                    </label>
                    <input
                      type="text"
                      value={pod}
                      onChange={(e) => setPod(e.target.value.toUpperCase())}
                      placeholder="예: ROTTERDAM / NLRTM"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 uppercase outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      비고 (Remarks)
                    </label>
                    <input
                      type="text"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="특이사항 또는 요청사항"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>
                </div>
              </section>

              {/* Cargo Specific Section */}
              {cargoType === 'BBK' ? (
                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        BBK (Breakbulk) — FR 헤더 및 적재 화물 입력
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        여러 대의 FR 위에 1개 이상의 벌크 화물이 적재되는 경우 FR 갯수·SLOT KILL을 먼저 입력한 뒤 아래에 화물을 여러 건 추가해 주세요.
                      </p>
                    </div>
                    <span className="rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                      단위 안내: 치수는 cm, 중량은 Ton 단위로 입력
                    </span>
                  </div>

                  {/* BBK Header: FR Count & SLOT KILL */}
                  <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        FR 갯수 (Flat Rack Count) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={frCount}
                        onChange={(e) => setFrCount(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        SLOT KILL (TEU) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={slotKill}
                        onChange={(e) => setSlotKill(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold tabular-nums text-rose-600 outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {/* BBK Cargo Item Entry */}
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-800">
                        적재 화물 제원 추가 (단위: L/W/H cm · 중량 Ton)
                      </h4>
                      {editingBbkId && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                          선택 화물 수정 중
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          화물명/품목 (선택)
                        </label>
                        <input
                          type="text"
                          value={bbkDesc}
                          onChange={(e) => setBbkDesc(e.target.value)}
                          placeholder="예: Transformer"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          길이 L (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bbkLengthCm}
                          onChange={(e) => setBbkLengthCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          너비 W (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bbkWidthCm}
                          onChange={(e) => setBbkWidthCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          높이 H (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bbkHeightCm}
                          onChange={(e) => setBbkHeightCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          중량 (Ton)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          value={bbkWeightTon}
                          onChange={(e) => setBbkWeightTon(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          수량 (Qty)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={bbkQty}
                          onChange={(e) => setBbkQty(Math.max(1, Number(e.target.value)))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      {editingBbkId && (
                        <button
                          type="button"
                          onClick={() => setEditingBbkId(null)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          수정 취소
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleAddOrUpdateBbkItem}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-amber-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {editingBbkId ? '화물 수정 반영' : 'BBK 화물 목록에 추가'}
                      </button>
                    </div>
                  </div>

                  {/* BBK Added Cargo List */}
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700">
                      입력된 BBK 적재 화물 목록 ({bbkItems.length}건) — FR {frCount}대 / SLOT KILL {slotKill} TEU
                    </div>
                    {bbkItems.length === 0 ? (
                      <div className="px-4 py-5 text-center text-xs text-slate-400">
                        추가된 BBK 화물이 없습니다. 위에서 제원(cm, Ton)을 입력 후 &quot;BBK 화물 목록에 추가&quot;를 눌러주세요.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-center text-[11px] font-semibold text-slate-600">
                              <th className="border-r border-slate-200 px-3 py-2">#</th>
                              <th className="border-r border-slate-200 px-3 py-2">화물명/품목</th>
                              <th className="border-r border-slate-200 px-3 py-2">L × W × H (cm)</th>
                              <th className="border-r border-slate-200 px-3 py-2">중량 (Ton)</th>
                              <th className="border-r border-slate-200 px-3 py-2">수량</th>
                              <th className="px-3 py-2">수정 / 삭제</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bbkItems.map((item, idx) => (
                              <tr key={item.id} className="border-b border-slate-200 bg-white">
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-medium">
                                  {item.description || '-'}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums whitespace-nowrap">
                                  {item.lengthCm} × {item.widthCm} × {item.heightCm} cm
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {item.weightTon} t
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {item.quantity}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleEditBbkItem(item)}
                                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      <Pencil className="h-3 w-3" /> 수정
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBbkItem(item.id)}
                                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                    >
                                      <Trash2 className="h-3 w-3" /> 삭제
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-6">
                      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            OOG 장비 및 화물 제원 입력
                          </h3>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            화물 치수(L/W/H)는 <strong>cm 단위</strong>, 무게는 <strong>Ton 단위</strong>로 입력해 주세요.
                          </p>
                        </div>
                        {editingOogId && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                            선택 항목 수정 중
                          </span>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                              장비 선택 (Equipment) *
                            </label>
                            <select
                              value={equipmentType}
                              onChange={(e) => {
                                const nextType = e.target.value as EquipmentType;
                                setEquipmentType(nextType);
                                if (isDryEquipmentType(nextType)) {
                                  setLengthCm(0);
                                  setWidthCm(0);
                                  setHeightCm(0);
                                }
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                            >
                              {EQUIPMENT_TYPES.map((eq) => (
                                <option key={eq} value={eq}>
                                  {eq}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                              수량 (Qty)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={quantity}
                              onChange={(e) =>
                                setQuantity(Math.max(1, Number(e.target.value)))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div>
                            <label
                              className={`mb-1.5 block text-xs font-semibold ${
                                isDrySelected ? 'text-slate-400' : 'text-slate-700'
                              }`}
                            >
                              길이 L (cm)
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={isDrySelected}
                              value={lengthCm}
                              onChange={(e) => setLengthCm(Number(e.target.value))}
                              className={`w-full rounded-xl border px-3 py-2.5 text-sm tabular-nums outline-none transition ${
                                isDrySelected
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                                  : 'border-slate-300 bg-white text-slate-900 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10'
                              }`}
                            />
                          </div>
                          <div>
                            <label
                              className={`mb-1.5 block text-xs font-semibold ${
                                isDrySelected ? 'text-slate-400' : 'text-slate-700'
                              }`}
                            >
                              너비 W (cm)
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={isDrySelected}
                              value={widthCm}
                              onChange={(e) => setWidthCm(Number(e.target.value))}
                              className={`w-full rounded-xl border px-3 py-2.5 text-sm tabular-nums outline-none transition ${
                                isDrySelected
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                                  : 'border-slate-300 bg-white text-slate-900 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10'
                              }`}
                            />
                          </div>
                          <div>
                            <label
                              className={`mb-1.5 block text-xs font-semibold ${
                                isDrySelected ? 'text-slate-400' : 'text-slate-700'
                              }`}
                            >
                              높이 H (cm)
                            </label>
                            <input
                              type="number"
                              min={0}
                              disabled={isDrySelected}
                              value={heightCm}
                              onChange={(e) => setHeightCm(Number(e.target.value))}
                              className={`w-full rounded-xl border px-3 py-2.5 text-sm tabular-nums outline-none transition ${
                                isDrySelected
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                                  : 'border-slate-300 bg-white text-slate-900 focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10'
                              }`}
                            />
                          </div>
                          <div>
                            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                              무게 (Ton)
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={oogWeightTon}
                              onChange={(e) => setOogWeightTon(Number(e.target.value))}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-slate-500">
                            여러 장비 타입이 있는 경우 추가 버튼을 눌러 목록에 담아주세요.
                          </span>
                          <div className="flex items-center gap-2">
                            {editingOogId && (
                              <button
                                type="button"
                                onClick={() => setEditingOogId(null)}
                                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                수정 취소
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleAddOrUpdateOogItem}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-sky-700"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {editingOogId ? '장비 수정 반영' : '장비 목록에 추가'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>

                    <div className="lg:col-span-6">
                      <OogVisualizer spec={specs[equipmentType]} oog={oogPreview} />
                    </div>
                  </div>

                  {/* Multi-OOG Equipment List */}
                  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
                      <h4 className="text-xs font-bold text-slate-800">
                        입력된 OOG 장비 목록 ({oogItems.length}건)
                      </h4>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-slate-500">
                          합계 Base: <strong className="tabular-nums text-slate-900">{oogTotals.baseTeu}</strong>
                        </span>
                        <span className="text-slate-500">
                          합계 Kill: <strong className="tabular-nums text-rose-600">+{oogTotals.killTeu}</strong>
                        </span>
                        <span className="font-bold tabular-nums text-sky-700">
                          총 {oogTotals.totalTeu} TEU
                        </span>
                      </div>
                    </div>

                    {oogItems.length === 0 ? (
                      <div className="px-5 py-6 text-center text-xs text-slate-400">
                        아직 목록에 추가된 장비가 없습니다. 위에서 제원을 입력 후 &quot;장비 목록에 추가&quot;를 누르거나 바로 저장하시면 현재 입력 값이 저장됩니다.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-center text-[11px] font-semibold text-slate-600">
                              <th className="border-r border-slate-200 px-3 py-2">#</th>
                              <th className="border-r border-slate-200 px-3 py-2">POD</th>
                              <th className="border-r border-slate-200 px-3 py-2">장비 타입</th>
                              <th className="border-r border-slate-200 px-3 py-2">수량</th>
                              <th className="border-r border-slate-200 px-3 py-2">L × W × H (cm)</th>
                              <th className="border-r border-slate-200 px-3 py-2">중량(t)</th>
                              <th className="border-r border-slate-200 px-3 py-2">타입</th>
                              <th className="border-r border-slate-200 px-3 py-2">Base TEU</th>
                              <th className="border-r border-slate-200 px-3 py-2">Kill TEU</th>
                              <th className="border-r border-slate-200 px-3 py-2">Total TEU</th>
                              <th className="px-3 py-2">수정 / 삭제</th>
                            </tr>
                          </thead>
                          <tbody>
                            {oogItems.map((item, idx) => (
                              <tr
                                key={item.id ?? idx}
                                className={`border-b border-slate-200 ${
                                  editingOogId === item.id ? 'bg-sky-50/70' : 'bg-white'
                                }`}
                              >
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums text-slate-500">
                                  {idx + 1}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-medium text-slate-700">
                                  {pod || '-'}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900">
                                  {item.equipmentType}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {item.quantity}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                                  {isDryEquipmentType(item.equipmentType)
                                    ? ''
                                    : `${item.lengthCm} × ${item.widthCm} × ${item.heightCm}`}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {item.weightTon}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-bold text-slate-800">
                                  {isDryEquipmentType(item.equipmentType)
                                    ? ''
                                    : formatClassificationLabel(
                                        specs[item.equipmentType]?.sizeGroup ?? 40,
                                        item.classification
                                      )}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {item.baseTeu}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right font-semibold tabular-nums text-rose-600">
                                  +{item.killTeu}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right font-bold tabular-nums text-sky-700">
                                  {item.totalTeu}
                                </td>
                                <td className="px-3 py-2 text-center">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleEditOogItem(item)}
                                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                      <Pencil className="h-3 w-3" /> 수정
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteOogItem(item.id)}
                                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                    >
                                      <Trash2 className="h-3 w-3" /> 삭제
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* Submit Bar */}
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving
                    ? '저장 중...'
                    : existingBooking
                      ? '전체 변경사항 저장하기'
                      : '북킹 정보 등록하기'}
                </button>
              </div>
            </form>

            {/* Bottom Table: All Saved Bookings for this Forwarder across all GPCs */}
            {bottomBookings.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 bg-slate-100 px-5 py-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {forwarderName.trim()
                        ? `[${forwarderName.trim()}] 전체 북킹 저장 내역 (${bottomBookings.length}건)`
                        : `[${existingBooking?.gpcNumber}] 저장된 북킹 내역`}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      동일한 포워더명으로 등록된 모든 GPC 건이 함께 표시됩니다. GPC 번호를 클릭하면 해당 건을 바로 수정할 수 있습니다.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-50 text-center text-[11px] font-bold whitespace-nowrap text-slate-700">
                        <th className="border-r border-slate-300 px-3 py-2">GPC No.</th>
                        <th className="border-r border-slate-300 px-3 py-2">포워더</th>
                        <th className="border-r border-slate-300 px-3 py-2">BKG No.</th>
                        <th className="border-r border-slate-300 px-3 py-2">서비스</th>
                        <th className="border-r border-slate-300 px-3 py-2">POD</th>
                        <th className="border-r border-slate-300 px-3 py-2">선명</th>
                        <th className="border-r border-slate-300 px-3 py-2">ETD</th>
                        <th className="border-r border-slate-300 px-3 py-2">구분</th>
                        <th className="border-r border-slate-300 px-3 py-2">장비 / FR</th>
                        <th className="border-r border-slate-300 px-3 py-2">수량</th>
                        <th className="border-r border-slate-300 px-3 py-2">제원 (cm)</th>
                        <th className="border-r border-slate-300 px-3 py-2">중량(t)</th>
                        <th className="border-r border-slate-300 px-3 py-2">타입</th>
                        <th className="border-r border-slate-300 px-3 py-2">Kill TEU</th>
                        <th className="border-r border-slate-300 px-3 py-2">Total TEU</th>
                        <th className="px-3 py-2">비고 (Remarks)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bottomBookings.map((rec) => {
                        const isCurrent = rec.gpcNumber === activeGpc;
                        const recOogRows = getOogItems(rec);
                        const recBbkRows = getBbkItems(rec);
                        const hasBbkHeader = Boolean(rec.bbk && recBbkRows.length > 0);
                        const rowBg = isCurrent
                          ? 'bg-sky-50/60'
                          : 'bg-white hover:bg-slate-50';

                        const rows: React.ReactNode[] = [];

                        recOogRows.forEach((item, i) => {
                          rows.push(
                            <tr
                              key={`${rec.gpcNumber}-oog-${item.id ?? i}`}
                              className={`border-b border-slate-200 whitespace-nowrap ${rowBg}`}
                            >
                              <td className="border-r border-slate-200 px-3 py-2 font-mono font-bold">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setGpcInput(rec.gpcNumber);
                                    setActiveGpc(rec.gpcNumber);
                                    setSaveSuccess(null);
                                  }}
                                  className={`font-mono text-2xl font-extrabold tracking-tight hover:underline ${
                                    isCurrent ? 'text-sky-700' : 'text-slate-900'
                                  }`}
                                >
                                  {rec.gpcNumber}
                                </button>
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2">
                                {rec.forwarderName}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 font-mono">
                                {rec.bookingNumber || '-'}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 font-semibold">
                                {rec.service}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 font-medium">
                                {rec.pod || '-'}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2">
                                {rec.vesselName}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                                {rec.sailingDate || '-'}
                              </td>
                              <td
                                className={`border-r border-slate-200 px-3 py-2 font-semibold ${
                                  isDryEquipmentType(item.equipmentType)
                                    ? 'text-emerald-700'
                                    : 'text-sky-700'
                                }`}
                              >
                                {isDryEquipmentType(item.equipmentType) ? 'DRY' : 'OOG'}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 font-semibold">
                                {item.equipmentType}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                {item.quantity}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                                {isDryEquipmentType(item.equipmentType)
                                  ? ''
                                  : `${item.lengthCm} × ${item.widthCm} × ${item.heightCm}`}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                {item.weightTon}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 font-bold">
                                {isDryEquipmentType(item.equipmentType)
                                  ? ''
                                  : formatClassificationLabel(
                                      specs[item.equipmentType]?.sizeGroup ?? 40,
                                      item.classification
                                    )}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 text-right font-semibold tabular-nums text-rose-600">
                                +{item.killTeu}
                              </td>
                              <td className="border-r border-slate-200 px-3 py-2 text-right font-bold tabular-nums text-sky-700">
                                {item.totalTeu}
                              </td>
                              <td className="px-3 py-2 text-slate-600">
                                {rec.remarks || '-'}
                              </td>
                            </tr>
                          );
                        });

                        if (hasBbkHeader && rec.bbk) {
                          const bbkDisplayRows =
                            recBbkRows.length > 0
                              ? recBbkRows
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
                          bbkDisplayRows.forEach((bItem, bIdx) => {
                            const dimsText =
                              bItem.lengthCm || bItem.widthCm || bItem.heightCm
                                ? `${bItem.lengthCm} × ${bItem.widthCm} × ${bItem.heightCm}`
                                : bItem.description || '-';
                            rows.push(
                              <tr
                                key={`${rec.gpcNumber}-bbk-${bItem.id ?? bIdx}`}
                                className={`border-b border-slate-200 whitespace-nowrap ${rowBg}`}
                              >
                                <td className="border-r border-slate-200 px-3 py-2 font-mono font-bold">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setGpcInput(rec.gpcNumber);
                                      setActiveGpc(rec.gpcNumber);
                                      setSaveSuccess(null);
                                    }}
                                    className={`font-mono text-2xl font-extrabold tracking-tight hover:underline ${
                                      isCurrent ? 'text-sky-700' : 'text-slate-900'
                                    }`}
                                  >
                                    {rec.gpcNumber}
                                  </button>
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2">
                                  {rec.forwarderName}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-mono">
                                  {rec.bookingNumber || '-'}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-semibold">
                                  {rec.service}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-medium">
                                  {rec.pod || '-'}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2">
                                  {rec.vesselName}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                                  {rec.sailingDate || '-'}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-semibold text-amber-700">
                                  BBK
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-semibold">
                                  FR {rec.bbk?.frCount ?? 0}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {bItem.quantity}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                                  {bItem.description && (bItem.lengthCm || bItem.widthCm || bItem.heightCm)
                                    ? `${bItem.description} (${dimsText})`
                                    : dimsText}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums">
                                  {bItem.weightTon}
                                </td>
                                <td className="border-r border-slate-200 px-3 py-2 font-bold">
                                  BBK
                                </td>
                                {bIdx === 0 && (
                                  <>
                                    <td
                                      rowSpan={bbkDisplayRows.length}
                                      className="border-r border-slate-200 px-3 py-2 text-right align-middle font-semibold tabular-nums text-rose-600"
                                    >
                                      +{rec.bbk?.slotKill ?? 0}
                                    </td>
                                    <td
                                      rowSpan={bbkDisplayRows.length}
                                      className="border-r border-slate-200 px-3 py-2 text-right align-middle font-bold tabular-nums text-sky-700"
                                    >
                                      {rec.bbk?.slotKill ?? 0}
                                    </td>
                                  </>
                                )}
                                <td className="px-3 py-2 text-slate-600">
                                  {rec.remarks || '-'}
                                </td>
                              </tr>
                            );
                          });
                        }

                        return rows;
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {historyOpen && existingBooking && (
        <BookingHistoryModal
          booking={existingBooking}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </div>
  );
};
