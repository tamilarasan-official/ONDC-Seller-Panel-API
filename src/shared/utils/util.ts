export function generateDateList(from: Date, to: Date): string[] {
    const list: string[] = [];
    const current = new Date(from);
    while (current <= to) {
        list.push(current.toISOString().split('T')[0]);
        current.setDate(current.getDate() + 1);
    }
    return list;
}

export function generateDateRange(
  start: Date,
  end: Date,
  groupBy: 'day' | 'month' | 'year'
): string[] {
  const dates: string[] = [];
  const current = new Date(start);

  while (current <= end) {
    // Format as 'YYYY-MM-DD'
    const isoDate = current.toISOString().split('T')[0];
    dates.push(isoDate);

    if (groupBy === 'day') {
      current.setDate(current.getDate() + 1);
    } else if (groupBy === 'month') {
      current.setMonth(current.getMonth() + 1);
    } else if (groupBy === 'year') {
      current.setFullYear(current.getFullYear() + 1);
    }
  }

  return dates;
}
