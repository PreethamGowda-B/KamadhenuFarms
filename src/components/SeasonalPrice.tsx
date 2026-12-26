'use client';

import { useEffect, useState } from 'react';
import { FESTIVE_SEASON, isFestiveSeasonActive } from '@/lib/festive-season';

export function SeasonalPrice({ price }: { price: number }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const sync = () => setActive(isFestiveSeasonActive());
    sync();
    window.addEventListener('khf:season-change', sync);
    return () => window.removeEventListener('khf:season-change', sync);
  }, []);
  const original = '₹' + price.toLocaleString('en-IN');
  if (!active || price <= 0) return original;
  const saving = Math.round(price * FESTIVE_SEASON.percent / 100);
  return (
    <span className="holiday-price">
      <del>{original}</del>{' '}₹{(price - saving).toLocaleString('en-IN')}
      <small>Save ₹{saving.toLocaleString('en-IN')}</small>
    </span>
  );
}
