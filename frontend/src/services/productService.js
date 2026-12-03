import axiosClient from './axiosClient';

export async function getProducts({ include_inactive = false } = {}) {
  const params = include_inactive ? { include_inactive: true } : undefined;
  const response = await axiosClient.get('/products', { params });

  return response.data.data;
}
