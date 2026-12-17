import { PricingRuleRow } from '../types';
import { utcToWibParts } from './time';

export interface PriceCalculationResult {
  priceIdr: number;
  appliedTier: string;
}

/**
 * Calculates the price for a slot starting at `startTimeUtc` based on active pricing rules
 * and the resource's base price. Highest priority matching rule wins.
 */
export function calculateSlotPrice(
  startTimeUtc: Date,
  basePriceIdr: number,
  rules: PricingRuleRow[]
): PriceCalculationResult {
  const { timeStr, dayOfWeek } = utcToWibParts(startTimeUtc);
  const slotTime = `${timeStr}:00`; // HH:MM:00

  const matching = rules
    .filter((r) => r.is_active)
    .filter((r) => r.days_of_week.includes(dayOfWeek))
    .filter((r) => slotTime >= r.start_time && slotTime < r.end_time)
    .sort((a, b) => b.priority - a.priority);

  if (matching.length > 0) {
    return {
      priceIdr: matching[0].price_idr,
      appliedTier: matching[0].name,
    };
  }

  return {
    priceIdr: basePriceIdr,
    appliedTier: 'Tarif Reguler',
  };
}
