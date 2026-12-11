import React from 'react';
import { X, Clock, ArrowRight, CheckCircle2, FileEdit, PlusCircle } from 'lucide-react';
import type { BookingRecord } from '../types';

interface BookingHistoryModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
}

export const BookingHistoryModal: React.FC<BookingHistoryModalProps> = ({
  booking,
  onClose,
}) => {
  if (!booking) return null;

  const formatTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-bold tracking-wide text-white">
                {booking.gpcNumber}
              </span>
              <span className="text-sm font-semibold text-slate-900">
                변경 이력 (Change History)
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {booking.forwarderName} · {booking.service} / {booking.vesselName} ({booking.sailingDate || 'ETD 미정'})
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {!booking.history || booking.history.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              기록된 변경 이력이 없습니다.
            </div>
          ) : (
            <div className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-3.5 before:w-px before:bg-slate-200">
              {booking.history.map((entry) => {
                const isAck = entry.action === 'ACKNOWLEDGED';
                const isCreated = entry.action === 'CREATED';

                return (
                  <div key={entry.id} className="relative pl-10">
                    <div
                      className={`absolute top-1 left-0 flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white ${
                        isAck
                          ? 'bg-emerald-100 text-emerald-700'
                          : isCreated
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {isAck ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : isCreated ? (
                        <PlusCircle className="h-4 w-4" />
                      ) : (
                        <FileEdit className="h-4 w-4" />
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              entry.actor === 'SHIPPER'
                                ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                                : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200'
                            }`}
                          >
                            {entry.actor === 'SHIPPER' ? '화주 (Shipper)' : '선사 (MSC)'}
                          </span>
                          <span className="text-xs font-semibold text-slate-800">
                            {isCreated
                              ? '최초 등록'
                              : isAck
                                ? '선사 변경 확인 완료'
                                : '정보 수정'}
                          </span>
                        </div>
                        <span className="flex items-center gap-1 text-[11px] tabular-nums text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatTime(entry.timestamp)}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {entry.changes.map((c, idx) => (
                          <div
                            key={`${entry.id}-${idx}`}
                            className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                          >
                            <span className="font-semibold text-slate-700">{c.label}:</span>
                            <span className="text-slate-400 line-through">{c.oldValue}</span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="font-semibold text-rose-600">{c.newValue}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
