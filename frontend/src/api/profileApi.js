import api from './client';

export const profileApi = {
  getProfile: async () => {
    const res = await api.get('/profile');
    return res.data;
  },

  uploadAvatar: async (formData) => {
    const res = await api.post('/profile/avatar', formData);
    return res.data;
  },

  updateProfile: async (formData) => {
    const res = await api.post('/profile/edit', formData);
    return res.data;
  },

  changePassword: async (passwords) => {
    const res = await api.post('/profile/change-password', passwords);
    return res.data;
  },

  sendResetPasswordEmail: async () => {
    const res = await api.post('/profile/send-reset-password-email');
    return res.data;
  },

  scanCccd: async (formData) => {
    const res = await api.post('/profile/scan-cccd', formData);
    return res.data;
  },

  saveCccd: async (payload) => {
    const res = await api.patch('/profile/cccd', payload);
    return res.data;
  }
};

