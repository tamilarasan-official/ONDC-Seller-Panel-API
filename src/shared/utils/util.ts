import axios from 'axios';

export function generateDateRange(
  start: Date,
  end: Date,
  groupBy: 'day' | 'week' | 'month' | 'year'
): string[] {
  const dates: string[] = [];

  while (start <= end) {
    const isoDate = start.toISOString().split('T')[0];
    dates.push(isoDate);

    if (groupBy === 'day') {
      start.setDate(start.getDate() + 1);
    } else if (groupBy === 'week') {
      start.setDate(start.getDate() + 7);
    }  else if (groupBy === 'month') {
      start.setMonth(start.getMonth() + 1);
    } else if (groupBy === 'year') {
      start.setFullYear(start.getFullYear() + 1);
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