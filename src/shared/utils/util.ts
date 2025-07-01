import axios from 'axios';

export function generateDateList(from: Date, to: Date): string[] {
    const list: string[] = [];
    const current = new Date(from);
    while (current <= to) {
        list.push(current.toISOString().split('T')[0]);
        current.setDate(current.getDate() + 1);
    }
    return list;
}

export function generateDateRange(from: Date, to: Date, mode: 'day' | 'month' | 'year'): string[] {
    const dates: string[] = [];
    const cur = new Date(from);
    const endDate = new Date(to);

    while (cur <= endDate) {
        let formatted = '';
        if (mode === 'day') {
            formatted = cur.toISOString().split('T')[0];
            cur.setDate(cur.getDate() + 1);
        } else if (mode === 'month') {
            formatted = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
            cur.setMonth(cur.getMonth() + 1);
        } else if (mode === 'year') {
            formatted = `${cur.getFullYear()}`;
            cur.setFullYear(cur.getFullYear() + 1);
        }
        dates.push(formatted);
    }
    return dates;
};

export async function postToLogistics(path: string, payload?: any): Promise<any> {
  try {
    const url = `${process.env.LOGISTICS_BASE_URL}${path}`;
    const response = await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  } catch (error: any) {
    console.error('Axios Logistics Error:', error?.response?.data || error.message);
    throw new Error(
      `Logistics API Error: ${error?.response?.data?.message || 'Request failed'}`
    );
  }
}
