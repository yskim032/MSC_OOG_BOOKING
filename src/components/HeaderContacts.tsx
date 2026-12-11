import React from 'react';

export const HeaderContacts: React.FC = () => {
  return (
    <div className="hidden text-left text-[11px] leading-snug text-slate-600 md:grid md:grid-cols-[auto_auto_auto] md:gap-x-2.5 md:gap-y-0.5">
      <span className="font-semibold text-slate-800">Project Cargo Manager</span>
      <span>김영삼 (Young Sam Kim)</span>
      <a
        href="mailto:youngsam.kim@msc.com"
        className="font-medium text-sky-700 hover:underline"
      >
        youngsam.kim@msc.com
      </a>

      <span className="font-semibold text-slate-800">Project Cargo Sales Executive</span>
      <span>박준이 (Jun I Park)</span>
      <a
        href="mailto:juni.park@msc.com"
        className="font-medium text-sky-700 hover:underline"
      >
        juni.park@msc.com
      </a>
    </div>
  );
};
