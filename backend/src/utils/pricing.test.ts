import { describe, it, expect } from 'vitest';
import { calculateSlotPrice } from './pricing';
import { wibToUtc } from './time';
import { PricingRuleRow } from '../types';

const rules: PricingRuleRow[] = [
  {
    id: '1',
    resource_id: 'r1',
    name: 'Tarif Malam Weekday',
    days_of_week: [1, 2, 3, 4, 5],
    start_time: '18:00:00',
    end_time: '23:00:00',
    price_idr: 220000,
    priority: 10,
    is_active: true,
  },
  {
    id: '2',
    resource_id: 'r1',
    name: 'Tarif Akhir Pekan',
    days_of_week: [0, 6],
    start_time: '08:00:00',
    end_time: '23:00:00',
    price_idr: 250000,
    priority: 20,
    is_active: true,
  },
];

describe('calculateSlotPrice', () => {
  it('returns base price when no rule matches', () => {
    // 2026-12-18 is Friday (day 5), 16:00 WIB
    const result = calculateSlotPrice(wibToUtc('2026-12-18', '16:00'), 150000, rules);
    expect(result).toEqual({ priceIdr: 150000, appliedTier: 'Tarif Reguler' });
  });

  it('returns Tarif Malam Weekday on Friday 19:00 WIB', () => {
    const result = calculateSlotPrice(wibToUtc('2026-12-18', '19:00'), 150000, rules);
    expect(result).toEqual({ priceIdr: 220000, appliedTier: 'Tarif Malam Weekday' });
  });

  it('returns Tarif Akhir Pekan on Saturday 19:00 WIB', () => {
    // 2026-12-19 is Saturday (day 6)
    const result = calculateSlotPrice(wibToUtc('2026-12-19', '19:00'), 150000, rules);
    expect(result).toEqual({ priceIdr: 250000, appliedTier: 'Tarif Akhir Pekan' });
  });
});
