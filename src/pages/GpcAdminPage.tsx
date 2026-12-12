import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Copy,
  Check,
  Search,
  Save,
  ArrowLeft,
  RefreshCw,
  Megaphone,
  X,
} from 'lucide-react';
import {
  deleteIssuedGpc,
  normalizeGpcNumber,
  saveIssuedGpc,
  subscribeAllBookings,
  subscribeIssuedGpcs,
  subscribeServices,
} from '../firebase';
import type { BookingRecord, IssuedGpc } from '../types';
import { DEFAULT_SERVICES } from '../utils/oogCalculator';
import { MscLogo } from '../components/MscLogo';
import { HeaderContacts } from '../components/HeaderContacts';

export const GpcAdminPage: React.FC = () => {
  const [issuedList, setIssuedList] = useState<IssuedGpc[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [serviceList, setServiceList] = useState<string[]>(DEFAULT_SERVICES);

  // Form state
  const [editingGpc, setEditingGpc] = useState<string | null>(null);
  const [gpcNumber, setGpcNumber] = useState('');
  const [forwarderName, setForwarderName] = useState('');
  const [service, setService] = useState('');
  const [vesselName, setVesselName] = useState('');
  const [sailingDate, setSailingDate] = useState('');
  const [pod, setPod] = useState('');
  const [memo, setMemo] = useState('');
  const [specialNotice, setSpecialNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedGpc, setCopiedGpc] = useState<string | null>(null);

  // Inline GPC special notice edit state in table
  const [inlineNoticeGpc, setInlineNoticeGpc] = useState<string | null>(null);
  const [inlineNoticeText, setInlineNoticeText] = useState('');
  const [savingInlineNotice, setSavingInlineNotice] = useState(false);

  // Search state
  const [searchGpc, setSearchGpc] = useState('');
  const [searchVessel, setSearchVessel] = useState('');
  const [searchService, setSearchService] = useState('ALL');

  useEffect(() => {
    const unsubGpc = subscribeIssuedGpcs(setIssuedList);
    const unsubBkg = subscribeAllBookings(setBookings);
    const unsubSvc = subscribeServices(setServiceList);
    return () => {
      unsubGpc();
      unsubBkg();
      unsubSvc();
    };
  }, []);

  const filteredList = useMemo(() => {
    const qGpc = searchGpc.trim().toLowerCase();
    const qVessel = searchVessel.trim().toLowerCase();
    return issuedList.filter((item) => {
      if (qGpc && !item.gpcNumber.toLowerCase().includes(qGpc)) return false;
      if (qVessel && !(item.vesselName ?? '').toLowerCase().includes(qVessel)) return false;
      if (searchService !== 'ALL' && item.service !== searchService) return false;
      return true;
    });
  }, [issuedList, searchGpc, searchVessel, searchService]);

  const resetForm = () => {
    setEditingGpc(null);
    setGpcNumber('');
    setForwarderName('');
    setService('');
    setVesselName('');
    setSailingDate('');
    setPod('');
    setMemo('');
    setSpecialNotice('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeGpcNumber(gpcNumber);
    if (!clean) return;
    setSaving(true);
    try {
      const existingItem = editingGpc
        ? issuedList.find((x) => x.gpcNumber === editingGpc)
        : undefined;
      await saveIssuedGpc(
        {
          gpcNumber: clean,
          forwarderName,
          service,
          vesselName,
          sailingDate,
          pod,
          memo,
          specialNotice,
          specialNoticeUpdatedAt: existingItem?.specialNoticeUpdatedAt,
          issuedAt: existingItem?.issuedAt,
        },
        editingGpc ?? undefined
      );
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: IssuedGpc) => {
    setEditingGpc(item.gpcNumber);
    setGpcNumber(item.gpcNumber);
    setForwarderName(item.forwarderName ?? '');
    setService(item.service ?? '');
    setVesselName(item.vesselName ?? '');
    setSailingDate(item.sailingDate ?? '');
    setPod(item.pod ?? '');
    setMemo(item.memo ?? '');
    setSpecialNotice(item.specialNotice ?? '');
  };

  const handleSaveInlineNotice = async (item: IssuedGpc, nextText: string) => {
    setSavingInlineNotice(true);
    try {
      await saveIssuedGpc({
        gpcNumber: item.gpcNumber,
        forwarderName: item.forwarderName,
        service: item.service,
        vesselName: item.vesselName,
        sailingDate: item.sailingDate,
        pod: item.pod,
        memo: item.memo,
        specialNotice: nextText,
        specialNoticeUpdatedAt: item.specialNoticeUpdatedAt,
        issuedAt: item.issuedAt,
      });
      setInlineNoticeGpc(null);
      setInlineNoticeText('');
    } finally {
      setSavingInlineNotice(false);
    }
  };

  const handleDelete = async (gpc: string) => {
    if (!window.confirm(`[${gpc}] 발급된 GPC 넘버를 삭제하시겠습니까?\n삭제 시 고객사 포털에서 해당 GPC 로그인이 차단됩니다.`)) {
      return;
    }
    await deleteIssuedGpc(gpc);
    if (editingGpc === gpc) resetForm();
  };

  const handleCopyCustomerLink = (gpc: string) => {
    const baseUrl = window.location.href.replace(/gpc-admin\.html.*$/, 'index.html');
    const url = `${baseUrl}?gpc=${encodeURIComponent(gpc)}`;
    navigator.clipboard.writeText(url);
    setCopiedGpc(gpc);
    setTimeout(() => setCopiedGpc(null), 2000);
  };

  const handleSyncExistingBookings = async () => {
    const issuedSet = new Set(issuedList.map((i) => i.gpcNumber));
    const missing = bookings.filter((b) => !issuedSet.has(b.gpcNumber));
    for (const b of missing) {
      await saveIssuedGpc({
        gpcNumber: b.gpcNumber,
        forwarderName: b.forwarderName,
        service: b.service,
        vesselName: b.vesselName,
        sailingDate: b.sailingDate,
        pod: b.pod ?? '',
        memo: '기존 북킹 자동 동기화',
        issuedAt: b.createdAt,
      });
    }
  };

  const missingCount = useMemo(() => {
    const issuedSet = new Set(issuedList.map((i) => i.gpcNumber));
    return bookings.filter((b) => !issuedSet.has(b.gpcNumber)).length;
  }, [issuedList, bookings]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <MscLogo
            subtitle="GPC Number Issuance & Registry"
            badge="GPC 발급 관리"
          />
          <div className="flex flex-wrap items-center gap-4">
            <HeaderContacts />
            <a
              href="carrier.html"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              선사 관제 포털로 돌아가기
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
        {/* Add / Edit GPC Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h1 className="text-base font-bold text-slate-900">
                {editingGpc ? `[${editingGpc}] GPC 정보 수정` : '신규 GPC 넘버 발급'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                여기에 등록된 GPC 넘버만 고객사 포털 로그인 시 유효한 번호로 승인됩니다.
              </p>
            </div>
            {missingCount > 0 && (
              <button
                type="button"
                onClick={handleSyncExistingBookings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                기존 북킹 GPC {missingCount}건 일괄 등록
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                GPC 넘버 *
              </label>
              <input
                type="text"
                required
                value={gpcNumber}
                onChange={(e) => setGpcNumber(e.target.value.toUpperCase())}
                placeholder="예: GPCKR123"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold uppercase outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                포워더명 (선택)
              </label>
              <input
                type="text"
                value={forwarderName}
                onChange={(e) => setForwarderName(e.target.value)}
                placeholder="사전 지정 시 입력"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                서비스 (선택)
              </label>
              <select
                value={service}
                onChange={(e) => setService(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500"
              >
                <option value="">서비스 선택</option>
                {serviceList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                선명 (선택)
              </label>
              <input
                type="text"
                value={vesselName}
                onChange={(e) => setVesselName(e.target.value.toUpperCase())}
                placeholder="예: MSC GULSUN 425W"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                선박 날짜 / ETD (선택)
              </label>
              <input
                type="date"
                value={sailingDate}
                onChange={(e) => setSailingDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                POD (양하항 / 선택)
              </label>
              <input
                type="text"
                value={pod}
                onChange={(e) => setPod(e.target.value.toUpperCase())}
                placeholder="예: ROTTERDAM"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-sky-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                메모 (선택)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="발급 메모"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <Megaphone className="h-3.5 w-3.5" />
                GPC 전용 공지 (고객사 포털 파란색 전광판 / 선택)
              </label>
              <input
                type="text"
                value={specialNotice}
                onChange={(e) => setSpecialNotice(e.target.value)}
                placeholder="이 GPC로 접속한 고객에게만 상단 파란색 전광판으로 표시할 특수 공지를 입력하세요"
                className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            {editingGpc && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                수정 취소
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60"
            >
              {editingGpc ? (
                <>
                  <Save className="h-3.5 w-3.5" /> 수정 저장
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> GPC 발급 등록
                </>
              )}
            </button>
          </div>
        </form>

        {/* Search & Issued GPC Table */}
        <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-slate-100 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              발급된 GPC 넘버 전체 내역 ({filteredList.length}건)
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchGpc}
                  onChange={(e) => setSearchGpc(e.target.value)}
                  placeholder="GPC 번호 검색..."
                  className="rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-sky-500"
                />
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchVessel}
                  onChange={(e) => setSearchVessel(e.target.value)}
                  placeholder="선박명 검색..."
                  className="rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-sky-500"
                />
              </div>
              <select
                value={searchService}
                onChange={(e) => setSearchService(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="ALL">전체 서비스</option>
                {serviceList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-50 text-center text-[11px] font-bold whitespace-nowrap text-slate-700">
                  <th className="border-r border-slate-300 px-3 py-2.5">발급일시</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">GPC No.</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">포워더</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">서비스</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">선명</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">ETD</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">POD</th>
                  <th className="border-r border-slate-300 px-3 py-2.5">메모</th>
                  <th className="border-r border-slate-300 px-3 py-2.5 text-blue-700">
                    GPC 전용 공지 (파란 전광판)
                  </th>
                  <th className="border-r border-slate-300 px-3 py-2.5">고객사 링크</th>
                  <th className="px-3 py-2.5">수정 / 삭제</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                      발급된 GPC 넘버가 없습니다. 위 입력창에서 새 GPC 넘버를 발급해 주세요.
                    </td>
                  </tr>
                ) : (
                  filteredList.map((item) => (
                    <tr
                      key={item.gpcNumber}
                      className={`border-b border-slate-200 whitespace-nowrap hover:bg-sky-50/40 ${
                        editingGpc === item.gpcNumber ? 'bg-amber-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="border-r border-slate-200 px-3 py-2 tabular-nums text-slate-500">
                        {new Date(item.issuedAt).toLocaleString('ko-KR', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 font-mono text-2xl font-extrabold tracking-tight text-slate-900">
                        {item.gpcNumber}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2">
                        {item.forwarderName || '-'}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 font-semibold">
                        {item.service || '-'}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2">
                        {item.vesselName || '-'}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                        {item.sailingDate || '-'}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2">
                        {item.pod || '-'}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 text-slate-600">
                        {item.memo || '-'}
                      </td>
                      <td className="min-w-[260px] border-r border-slate-200 px-3 py-2">
                        {inlineNoticeGpc === item.gpcNumber ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={inlineNoticeText}
                              onChange={(e) => setInlineNoticeText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveInlineNotice(item, inlineNoticeText);
                                } else if (e.key === 'Escape') {
                                  setInlineNoticeGpc(null);
                                  setInlineNoticeText('');
                                }
                              }}
                              placeholder="GPC 전용 메시지 입력..."
                              className="w-full min-w-[180px] rounded border border-blue-400 bg-white px-2 py-1 text-xs text-slate-900 outline-none ring-2 ring-blue-100"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveInlineNotice(item, inlineNoticeText)}
                              disabled={savingInlineNotice}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded bg-blue-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" /> 저장
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineNoticeGpc(null);
                                setInlineNoticeText('');
                              }}
                              className="inline-flex shrink-0 items-center rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100"
                              title="취소"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : item.specialNotice ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="max-w-[260px] truncate font-medium text-blue-700" title={item.specialNotice}>
                                {item.specialNotice}
                              </div>
                              {item.specialNoticeUpdatedAt && (
                                <div className="text-[10px] tabular-nums text-slate-400">
                                  {new Date(item.specialNoticeUpdatedAt).toLocaleDateString('ko-KR', {
                                    year: 'numeric',
                                    month: '2-digit',
                                    day: '2-digit',
                                  })}
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setInlineNoticeGpc(item.gpcNumber);
                                  setInlineNoticeText(item.specialNotice ?? '');
                                }}
                                className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                                title="전용 공지 편집"
                              >
                                편집
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveInlineNotice(item, '')}
                                disabled={savingInlineNotice}
                                className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                                title="전용 공지 삭제"
                              >
                                삭제
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setInlineNoticeGpc(item.gpcNumber);
                              setInlineNoticeText('');
                            }}
                            className="inline-flex items-center gap-1 rounded border border-dashed border-blue-300 bg-blue-50/40 px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            <Plus className="h-3 w-3" /> 전용 공지 입력
                          </button>
                        )}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleCopyCustomerLink(item.gpcNumber)}
                          className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                        >
                          {copiedGpc === item.gpcNumber ? (
                            <>
                              <Check className="h-3 w-3" /> 복사됨
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> 링크 복사
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" /> 수정
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.gpcNumber)}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3 w-3" /> 삭제
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
};
