import axiosClient from './axiosClient';

export async function loginUser({ email, password }) {
  const response = await axiosClient.post('/auth/login', {
    email: email.trim(),
    password,
  });

  return response.data.data;
}

export async function getCurrentUser() {
  const response = await axiosClient.get('/auth/me');

  return response.data.data;
}
