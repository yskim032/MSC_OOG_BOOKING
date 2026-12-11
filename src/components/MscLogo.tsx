import React from 'react';

interface MscLogoProps {
  subtitle: string;
  badge?: string;
}

export const MscLogo: React.FC<MscLogoProps> = ({ subtitle, badge }) => {
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="text-lg font-extrabold tracking-tight text-slate-900">
          MSC KOREA
        </span>
        {badge && (
          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-sky-700 ring-1 ring-sky-200">
            {badge}
          </span>
        )}
      </div>
      <p className="text-xs font-medium text-slate-500">{subtitle}</p>
    </div>
  );
};
