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

export async function postToLogistics(path: string, payload?: any, file?: boolean): Promise<any> {
  try {
    const url = `${process.env.LOGISTICS_BASE_URL}${path}`;
    const axiosConfig: any = {
      headers: {
      'Content-Type': 'application/json',
      },
    };
    if (file) {
      axiosConfig.responseType = 'arraybuffer';
    }
    const response = await axios.post(url, payload, axiosConfig);
    return response.data;
  } catch (error: any) {
    console.error('Axios Logistics Error:', error?.response?.data || error.message);
    throw new Error(
      `Logistics API Error: ${error?.response?.data?.message || 'Request failed'}`
    );
  }
}