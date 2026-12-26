import React from 'react';

type Choice = 'allow' | 'deny' | 'unset';

export default function ConsentChoice({ kind, value, onChoose }: {
  kind: 'analytics' | 'advertising';
  value: Choice;
  onChoose: (value: 'allow' | 'deny') => void;
}) {
  const label = kind === 'analytics' ? 'Analytics' : 'Advertising';
  const buttonClass = (selected: boolean) =>
    'rounded-lg border border-[#947238] px-3 py-2 text-xs font-semibold ' +
    (selected ? 'bg-[#68491c] text-white' : 'bg-white text-[#68491c]');
  return (
    <>
      <div role="group" aria-label={label + ' preference'} className="mt-2 flex flex-wrap gap-2">
        <button type="button" aria-pressed={value === 'allow'} onClick={() => onChoose('allow')} className={buttonClass(value === 'allow')}>
          {value === 'allow' ? '✓ ' : ''}Allow {kind}
        </button>
        <button type="button" aria-pressed={value === 'deny'} onClick={() => onChoose('deny')} className={buttonClass(value === 'deny')}>
          {value === 'deny' ? '✓ ' : ''}Decline {kind}
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-1 text-xs font-medium text-[#62594a]">
        {label}: {value === 'allow' ? 'Allowed' : value === 'deny' ? 'Declined' : 'Not selected'}
      </p>
    </>
  );
}
