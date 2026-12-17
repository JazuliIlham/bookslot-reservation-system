export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWibDate(isoString: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(isoString));
}

export function formatWibTime(isoString: string): string {
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(isoString)) + ' WIB'
  );
}

export function getTodayWibDateStr(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

export function getNext14DaysWib(): { dateStr: string; label: string; dayName: string; isToday: boolean }[] {
  const todayStr = getTodayWibDateStr();
  const base = new Date(`${todayStr}T00:00:00Z`);
  const days = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const dayName = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'UTC' }).format(d);
    const label = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
    days.push({
      dateStr,
      dayName: i === 0 ? 'Hari Ini' : dayName,
      label,
      isToday: i === 0,
    });
  }
  return days;
}
