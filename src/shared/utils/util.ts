import axios from 'axios';

export async function postToLogistics(
  path: string,
  payload?: any,
  file?: boolean,
): Promise<any> {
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
    console.error(
      'Axios Logistics Error:',
      error?.response?.data || error.message,
    );
    throw new Error(
      `Logistics API Error: ${error?.response?.data?.message || 'Request failed'}`,
    );
  }
}
