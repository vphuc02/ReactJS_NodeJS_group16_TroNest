import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL !== undefined
    ? import.meta.env.VITE_API_URL
    : (import.meta.env.DEV ? 'http://localhost:3000' : ''),
  withCredentials: true,
  headers: {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  }
});

let memoryToken = null;

export const setAuthToken = (token) => {
  memoryToken = token;
};

const getCookieValue = (name) => {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
};

// Request interceptor: Gắn JWT token trong bộ nhớ, CSRF token và xử lý FormData
api.interceptors.request.use(
  (config) => {
    if (memoryToken) {
      config.headers.Authorization = `Bearer ${memoryToken}`;
    }

    if (config.data instanceof FormData) {
      if (typeof config.headers.delete === 'function') {
        config.headers.delete('Content-Type');
      } else {
        delete config.headers['Content-Type'];
      }
    }

    const method = (config.method || 'get').toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const csrfToken = getCookieValue('csrf_token');
      if (csrfToken && !config.headers['x-csrf-token']) {
        config.headers['x-csrf-token'] = csrfToken;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Bắt mã lỗi 401 (hết hạn phiên)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      memoryToken = null;
      localStorage.removeItem('token');
      // Nếu hết phiên và không ở trang login, có thể dọn user cũ
      if (!window.location.pathname.includes('/login')) {
        localStorage.removeItem('user');
      }
    }
    return Promise.reject(error);
  }
);

export default api;

