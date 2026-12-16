import api from './client';

export const reviewApi = {
  getPublicReviews: async (params = {}) => {
    const res = await api.get('/reviews', { params });
    return res.data;
  },

  getMyReview: async () => {
    const res = await api.get('/reviews/me');
    return res.data;
  },

  saveMyReview: async (payload) => {
    const res = await api.post('/reviews', payload);
    return res.data;
  },

  deleteMyReview: async () => {
    const res = await api.delete('/reviews/me');
    return res.data;
  }
};

