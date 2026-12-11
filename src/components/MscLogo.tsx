import React from 'react';
import { Anchor } from 'lucide-react';

interface MscLogoProps {
  subtitle: string;
  badge?: string;
}

export const MscLogo: React.FC<MscLogoProps> = ({ subtitle, badge }) => {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-700 text-amber-400 shadow-sm ring-1 ring-slate-900/10">
        <Anchor className="h-5 w-5" />
      </div>
      <div>
        <div className="flex items-center gap-2">
          <span className="text-base font-bold tracking-tight text-slate-900">
            MSC KOREA
          </span>
          {badge && (
            <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-sky-700 ring-1 ring-sky-200">
              {badge}
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
};
