import axiosClient from './axiosClient';
import { sortProductsByDisplayOrder } from '../constants/productColors';

export async function getProducts({ include_inactive = false } = {}) {
  const params = include_inactive ? { include_inactive: true } : undefined;
  const response = await axiosClient.get('/products', { params });

  return sortProductsByDisplayOrder(response.data.data);
}
