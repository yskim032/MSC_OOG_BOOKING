import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Package,
  Ship,
  Save,
  History,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Box,
  Layers,
} from 'lucide-react';
import {
  normalizeGpcNumber,
  saveBooking,
  subscribeBookingByGpc,
  subscribeEquipmentSpecs,
} from '../firebase';
import type {
  BookingRecord,
  CargoType,
  EquipmentSpecsMap,
  EquipmentType,
} from '../types';
import {
  calculateOogMetrics,
  DEFAULT_EQUIPMENT_SPECS,
  EQUIPMENT_TYPES,
} from '../utils/oogCalculator';
import { MscLogo } from '../components/MscLogo';
import { OogVisualizer } from '../components/OogVisualizer';
import { BookingHistoryModal } from '../components/BookingHistoryModal';

const SERVICE_SUGGESTIONS = [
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

export const ShipperPortal: React.FC = () => {
  const [gpcInput, setGpcInput] = useState('');
  const [activeGpc, setActiveGpc] = useState<string | null>(null);
  const [existingBooking, setExistingBooking] = useState<BookingRecord | null>(null);
  const [loadingBooking, setLoadingBooking] = useState(false);
  const [specs, setSpecs] = useState<EquipmentSpecsMap>(DEFAULT_EQUIPMENT_SPECS);

  // Form state
  const [cargoType, setCargoType] = useState<CargoType>('OOG');
  const [forwarderName, setForwarderName] = useState('');
  const [service, setService] = useState('');
  const [vesselName, setVesselName] = useState('');
  const [sailingDate, setSailingDate] = useState('');
  const [bookingNumber, setBookingNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  // BBK state
  const [frCount, setFrCount] = useState<number>(1);
  const [cargoDimensions, setCargoDimensions] = useState('');
  const [bbkWeightTon, setBbkWeightTon] = useState<number>(0);
  const [slotKill, setSlotKill] = useState<number>(0);

  // OOG state
  const [equipmentType, setEquipmentType] = useState<EquipmentType>('40FR/40HF');
  const [quantity, setQuantity] = useState<number>(1);
  const [lengthCm, setLengthCm] = useState<number>(600);
  const [widthCm, setWidthCm] = useState<number>(250);
  const [heightCm, setHeightCm] = useState<number>(260);
  const [oogWeightTon, setOogWeightTon] = useState<number>(15);

  // UI feedback
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Subscribe to Carrier Equipment Base Specs from Firebase
  useEffect(() => {
    const unsub = subscribeEquipmentSpecs((nextSpecs) => {
      setSpecs(nextSpecs);
    });
    return () => unsub();
  }, []);

  // Support ?gpc=GPSKRB123 deep-link from email
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gpcParam = params.get('gpc');
    if (gpcParam) {
      const clean = normalizeGpcNumber(gpcParam);
      if (clean) {
        setGpcInput(clean);
        setActiveGpc(clean);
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
          setCargoType(record.cargoType);
          setForwarderName(record.forwarderName);
          setService(record.service);
          setVesselName(record.vesselName);
          setSailingDate(record.sailingDate);
          setBookingNumber(record.bookingNumber);
          setRemarks(record.remarks ?? '');
          if (record.bbk) {
            setFrCount(record.bbk.frCount);
            setCargoDimensions(record.bbk.cargoDimensions);
            setBbkWeightTon(record.bbk.weightTon ?? 0);
            setSlotKill(record.bbk.slotKill);
          }
          if (record.oog) {
            setEquipmentType(record.oog.equipmentType);
            setQuantity(record.oog.quantity ?? 1);
            setLengthCm(record.oog.lengthCm);
            setWidthCm(record.oog.widthCm);
            setHeightCm(record.oog.heightCm);
            setOogWeightTon(record.oog.weightTon);
          }
        }
      },
      (err) => {
        setLoadingBooking(false);
        setErrorMsg(`데이터베이스 연결 오류: ${err.message}`);
      }
    );
    return () => unsub();
  }, [activeGpc]);

  const oogPreview = useMemo(() => {
    return calculateOogMetrics(
      equipmentType,
      Number(lengthCm) || 0,
      Number(widthCm) || 0,
      Number(heightCm) || 0,
      Number(oogWeightTon) || 0,
      Number(quantity) || 1,
      specs
    );
  }, [equipmentType, lengthCm, widthCm, heightCm, oogWeightTon, quantity, specs]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeGpcNumber(gpcInput);
    if (!clean) {
      setErrorMsg('이메일로 안내받으신 GPC 넘버를 입력해 주세요. (예: GPSKRB123)');
      return;
    }
    setErrorMsg(null);
    setSaveSuccess(null);
    setActiveGpc(clean);
  };

  const handleResetGpc = () => {
    setActiveGpc(null);
    setExistingBooking(null);
    setSaveSuccess(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGpc) return;
    if (!forwarderName.trim() || !vesselName.trim() || !service.trim() || !bookingNumber.trim()) {
      setErrorMsg('포워더명, 서비스, 선명, 북킹 넘버는 필수 입력 항목입니다.');
      return;
    }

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
          vesselName: vesselName.trim().toUpperCase(),
          sailingDate,
          bookingNumber: bookingNumber.trim().toUpperCase(),
          remarks: remarks.trim(),
          lastUpdatedBy: 'SHIPPER',
          ...(cargoType === 'BBK'
            ? {
                bbk: {
                  frCount: Number(frCount) || 0,
                  cargoDimensions: cargoDimensions.trim(),
                  weightTon: Number(bbkWeightTon) || 0,
                  slotKill: Number(slotKill) || 0,
                },
              }
            : {
                oog: oogPreview,
              }),
        },
        'SHIPPER'
      );

      setSaveSuccess(
        `[${activeGpc}] 북킹 정보가 성공적으로 저장되었습니다. MSC 담당자에게 실시간 반영됩니다.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-maritime-grid text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <MscLogo
            subtitle="BBK · OOG Shipper Booking Portal"
            badge="화주 전용 포털"
          />
          {activeGpc && (
            <div className="flex items-center gap-2">
              <span className="hidden rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 sm:inline-block">
                GPC: <span className="text-slate-900">{activeGpc}</span>
              </span>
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
                다른 GPC 조회
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {!activeGpc ? (
          /* Step 1: GPC Number Access Gate */
          <div className="mx-auto mt-8 max-w-xl">
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50">
              <div className="mb-6 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-200">
                <Search className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                GPC 넘버로 북킹 정보 입력 및 조회
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                MSC KOREA로부터 이메일로 발급받으신 고유 시퀀스 번호(예:{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  GPSKRB123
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
                    placeholder="예: GPSKRB123"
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
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
                >
                  <Search className="h-4 w-4" />
                  북킹 포털 접속하기
                </button>
              </form>

              <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-200/60">
                보안 안내: 입력하신 GPC 번호에 해당하는 북킹 정보만 조회 및 수정 가능하며, 타 화주의 정보는 접근할 수 없습니다.
              </div>
            </div>
          </div>
        ) : (
          /* Step 2: Booking Entry & Edit Workspace */
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Status Banner */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 font-mono text-xs font-bold text-amber-400">
                  GPC
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{activeGpc}</h2>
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
                  <p className="text-xs text-slate-500">
                    {existingBooking
                      ? `최종 수정: ${new Date(existingBooking.updatedAt).toLocaleString('ko-KR')}`
                      : '아래 항목을 입력 후 저장하시면 MSC KOREA 시스템에 즉시 반영됩니다.'}
                  </p>
                </div>
              </div>

              {/* Cargo Type Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200/80">
                <button
                  type="button"
                  onClick={() => setCargoType('OOG')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                    cargoType === 'OOG'
                      ? 'bg-white text-sky-700 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" />
                  OOG (Out of Gauge)
                </button>
                <button
                  type="button"
                  onClick={() => setCargoType('BBK')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                    cargoType === 'BBK'
                      ? 'bg-white text-amber-700 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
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
              <div className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-3">
                <Ship className="h-4 w-4 text-sky-600" />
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
                    placeholder="예: LX 판토스 / 현대글로비스"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    북킹 넘버 (Booking No.) *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingNumber}
                    onChange={(e) => setBookingNumber(e.target.value.toUpperCase())}
                    placeholder="예: EBKG12345678"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 uppercase outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    서비스 (Service) *
                  </label>
                  <input
                    type="text"
                    required
                    list="msc-services"
                    value={service}
                    onChange={(e) => setService(e.target.value.toUpperCase())}
                    placeholder="예: LION, DRAGON, SWAN"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 uppercase outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                  />
                  <datalist id="msc-services">
                    {SERVICE_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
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
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Package className="h-4 w-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    BBK (Breakbulk) 상세 정보
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      FR 갯수 (Flat Rack Count)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={frCount}
                      onChange={(e) => setFrCount(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      화물 제원 (Cargo Dimensions / Spec)
                    </label>
                    <input
                      type="text"
                      value={cargoDimensions}
                      onChange={(e) => setCargoDimensions(e.target.value)}
                      placeholder="예: 1,450 × 380 × 320 cm (Transformer 1pc)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      중량 (Ton)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={bbkWeightTon}
                      onChange={(e) => setBbkWeightTon(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      SLOT KILL (TEU)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={slotKill}
                      onChange={(e) => setSlotKill(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums text-rose-600 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                    />
                  </div>
                </div>
              </section>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-6">
                  <div className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Box className="h-4 w-4 text-sky-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      OOG 장비 및 화물 제원 입력
                    </h3>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          장비 선택 (Equipment) *
                        </label>
                        <select
                          value={equipmentType}
                          onChange={(e) => setEquipmentType(e.target.value as EquipmentType)}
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
                          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          길이 L (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={lengthCm}
                          onChange={(e) => setLengthCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          너비 W (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={widthCm}
                          onChange={(e) => setWidthCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                          높이 H (cm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={heightCm}
                          onChange={(e) => setHeightCm(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 outline-none transition focus:border-sky-500 focus:ring-3 focus:ring-sky-500/10"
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

                    <div className="rounded-xl bg-sky-50/70 p-3.5 text-xs leading-relaxed text-sky-900 ring-1 ring-sky-200/70">
                      <span className="font-semibold">자동 판정 기준:</span> 20ft (Base 1 TEU) 기준 OH +1 / OW +2 / FV +5 TEU, 40ft (Base 2 TEU) 기준 OH +2 / OW +4 / FV +10 TEU가 자동 적용됩니다.
                    </div>
                  </div>
                </section>

                <div className="lg:col-span-6">
                  <OogVisualizer spec={specs[equipmentType]} oog={oogPreview} />
                </div>
              </div>
            )}

            {/* Submit Bar */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? '저장 중...'
                  : existingBooking
                    ? '수정 내용 저장하기'
                    : '북킹 정보 등록하기'}
              </button>
            </div>
          </form>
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
