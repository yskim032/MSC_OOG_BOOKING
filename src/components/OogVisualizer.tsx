import React from 'react';
import type { EquipmentSpec, OogDetails } from '../types';
import { formatClassificationLabel } from '../utils/oogCalculator';

interface OogVisualizerProps {
  spec: EquipmentSpec;
  oog: OogDetails;
}

export const OogVisualizer: React.FC<OogVisualizerProps> = ({ spec, oog }) => {
  const { overFlags, classification, unitBaseTeu, unitKillTeu, baseTeu, killTeu, totalTeu } =
    oog;

  const badgeColors: Record<string, string> = {
    IG: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    OH: 'bg-amber-50 text-amber-700 ring-amber-200',
    OW: 'bg-orange-50 text-orange-700 ring-orange-200',
    FV: 'bg-rose-50 text-rose-700 ring-rose-200',
  };

  // Normalized ratios for SVG blueprint preview
  const widthRatio = Math.min(1.55, Math.max(0.2, oog.widthCm / Math.max(1, spec.maxWidthCm)));
  const heightRatio = Math.min(1.55, Math.max(0.2, oog.heightCm / Math.max(1, spec.maxHeightCm)));
  const lengthRatio = Math.min(1.35, Math.max(0.2, oog.lengthCm / Math.max(1, spec.maxLengthCm)));

  // Front view (Width x Height)
  const boxW = 92;
  const boxH = 82;
  const cargoW = boxW * widthRatio;
  const cargoH = boxH * heightRatio;

  // Side view (Length x Height)
  const sideBoxW = 148;
  const sideBoxH = 82;
  const sideCargoW = sideBoxW * lengthRatio;
  const sideCargoH = sideBoxH * heightRatio;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            실시간 OOG 게이지 & Slot Kill 판정
          </h4>
          <p className="text-xs text-slate-500">
            선사 기준 제원 ({spec.label}: {spec.maxLengthCm} × {spec.maxWidthCm} ×{' '}
            {spec.maxHeightCm} cm / {spec.maxWeightTon}t) 대비 자동 계산
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ring-1 ${badgeColors[classification]}`}
          >
            {formatClassificationLabel(spec.sizeGroup, classification)}
          </span>
        </div>
      </div>

      {/* Blueprint SVG previews */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Front View: W x H */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>정면도 (Width × Height)</span>
            <span className="tabular-nums">
              {oog.widthCm || 0} × {oog.heightCm || 0} cm
            </span>
          </div>
          <svg viewBox="0 0 200 130" className="h-32 w-full">
            {/* Base Container Outline */}
            <rect
              x={100 - boxW / 2}
              y={112 - boxH}
              width={boxW}
              height={boxH}
              fill="#ffffff"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              rx="2"
            />
            {/* Cargo Box */}
            <rect
              x={100 - cargoW / 2}
              y={112 - cargoH}
              width={cargoW}
              height={cargoH}
              fill={
                classification === 'IG'
                  ? 'rgba(16, 185, 129, 0.16)'
                  : classification === 'FV'
                    ? 'rgba(244, 63, 94, 0.18)'
                    : 'rgba(245, 158, 11, 0.2)'
              }
              stroke={
                classification === 'IG'
                  ? '#059669'
                  : classification === 'FV'
                    ? '#e11d48'
                    : '#d97706'
              }
              strokeWidth="2"
              rx="2"
            />
            <text
              x="100"
              y="125"
              textAnchor="middle"
              className="fill-slate-400 text-[9px] font-medium"
            >
              Base W: {spec.maxWidthCm}cm / H: {spec.maxHeightCm}cm
            </text>
          </svg>
        </div>

        {/* Side View: L x H */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>측면도 (Length × Height)</span>
            <span className="tabular-nums">
              {oog.lengthCm || 0} × {oog.heightCm || 0} cm
            </span>
          </div>
          <svg viewBox="0 0 240 130" className="h-32 w-full">
            <rect
              x={120 - sideBoxW / 2}
              y={112 - sideBoxH}
              width={sideBoxW}
              height={sideBoxH}
              fill="#ffffff"
              stroke="#64748b"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              rx="2"
            />
            <rect
              x={120 - sideCargoW / 2}
              y={112 - sideCargoH}
              width={sideCargoW}
              height={sideCargoH}
              fill={
                classification === 'IG'
                  ? 'rgba(16, 185, 129, 0.16)'
                  : classification === 'FV'
                    ? 'rgba(244, 63, 94, 0.18)'
                    : 'rgba(245, 158, 11, 0.2)'
              }
              stroke={
                classification === 'IG'
                  ? '#059669'
                  : classification === 'FV'
                    ? '#e11d48'
                    : '#d97706'
              }
              strokeWidth="2"
              rx="2"
            />
            <text
              x="120"
              y="125"
              textAnchor="middle"
              className="fill-slate-400 text-[9px] font-medium"
            >
              Base L: {spec.maxLengthCm}cm / H: {spec.maxHeightCm}cm
            </text>
          </svg>
        </div>
      </div>

      {/* Exceedance Flags */}
      <div className="mt-4 flex flex-wrap gap-2">
        <span
          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
            overFlags.isOH
              ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          OH (높이 초과): {overFlags.isOH ? `+${oog.heightCm - spec.maxHeightCm} cm` : '정상'}
        </span>
        <span
          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
            overFlags.isOW
              ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          OW (폭 초과): {overFlags.isOW ? `+${oog.widthCm - spec.maxWidthCm} cm` : '정상'}
        </span>
        <span
          className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
            overFlags.isOL
              ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
              : 'bg-slate-100 text-slate-500'
          }`}
        >
          OL (길이 초과): {overFlags.isOL ? `+${oog.lengthCm - spec.maxLengthCm} cm` : '정상'}
        </span>
        {overFlags.isOverWeight && (
          <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
            중량 초과 ({oog.weightTon}t &gt; {spec.maxWeightTon}t)
          </span>
        )}
      </div>

      {/* TEU Summary Bar */}
      <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/80">
        <div>
          <div className="text-[11px] font-medium text-slate-500">BASE TEU</div>
          <div className="text-lg font-bold tabular-nums text-slate-900">
            {baseTeu} <span className="text-xs font-normal text-slate-500">({unitBaseTeu}×{oog.quantity})</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500">SLOT KILL TEU</div>
          <div className="text-lg font-bold tabular-nums text-rose-600">
            +{killTeu} <span className="text-xs font-normal text-slate-500">({unitKillTeu}×{oog.quantity})</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] font-medium text-slate-500">TOTAL TEU</div>
          <div className="text-lg font-bold tabular-nums text-sky-700">{totalTeu} TEU</div>
        </div>
      </div>
    </div>
  );
};
