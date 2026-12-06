import axios from 'axios';

// Always use the same-origin Vite proxy in local development, regardless of
// older VITE_API_URL values left over from previous project ZIP versions.
// Production may set VITE_API_URL to the deployed API's URL if needed.
const baseURL = import.meta.env?.DEV ? '/api' : (import.meta.env?.VITE_API_URL || '/api');
const api = axios.create({ baseURL, timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fitnesso_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
