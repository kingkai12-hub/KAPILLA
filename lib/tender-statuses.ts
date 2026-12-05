/**
 * Tender status constants. Kept in their own module (no `next/headers`, no DB)
 * so client components can import them without pulling in the server data layer.
 */

export const TENDER_STATUSES = [
  { key: 'SUBMITTED', label: 'Submitted' },
  { key: 'SHORTLISTED', label: 'Shortlisted' },
  { key: 'WON', label: 'Won' },
  { key: 'LOST', label: 'Lost' },
  { key: 'CANCELLED', label: 'Cancelled' },
] as const;

export type TenderStatus = (typeof TENDER_STATUSES)[number]['key'];

export function isTenderStatus(value: string): value is TenderStatus {
  return TENDER_STATUSES.some((status) => status.key === value);
}

export function tenderStatusLabel(value: string): string {
  return TENDER_STATUSES.find((status) => status.key === value)?.label ?? value;
}
