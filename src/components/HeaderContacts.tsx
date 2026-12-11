import React from 'react';

export const HeaderContacts: React.FC = () => {
  return (
    <div className="hidden text-right text-[11px] leading-snug text-slate-600 md:block">
      <div>
        <span className="font-semibold text-slate-800">Project Cargo Manager</span>{' '}
        김영삼 (Young Sam Kim){' '}
        <a
          href="mailto:youngsam.kim@msc.com"
          className="font-medium text-sky-700 hover:underline"
        >
          youngsam.kim@msc.com
        </a>
      </div>
      <div>
        <span className="font-semibold text-slate-800">Project Cargo Sales Executive</span>{' '}
        박준이 (Jun I Park){' '}
        <a
          href="mailto:juni.park@msc.com"
          className="font-medium text-sky-700 hover:underline"
        >
          juni.park@msc.com
        </a>
      </div>
    </div>
  );
};
