import api from './client';

export const adminApi = {
  getDashboard: async () => {
    const res = await api.get('/admin/dashboard');
    return res.data;
  },

  getRooms: async (params = {}) => {
    const res = await api.get('/admin/rooms', { params });
    return res.data;
  },

  getRoomDetail: async (id) => {
    const res = await api.get(`/admin/rooms/detail/${id}`);
    return res.data;
  },

  approveRoom: async (id) => {
    const res = await api.post(`/admin/rooms/approve/${id}`);
    return res.data;
  },

  rejectRoom: async (id, reason) => {
    const res = await api.post(`/admin/rooms/reject/${id}`, { reason });
    return res.data;
  },

  deleteRoom: async (id) => {
    const res = await api.delete(`/admin/rooms/delete/${id}`);
    return res.data;
  },

  getUsers: async (params = {}) => {
    const res = await api.get('/admin/users', { params });
    return res.data;
  },

  toggleUserBlock: async (id, isBlocked) => {
    const res = await api.patch(`/admin/users/status/${id}`, { isBlocked });
    return res.data;
  },

  getLandlords: async (params = {}) => {
    const res = await api.get('/admin/landlords', { params });
    return res.data;
  },

  approveLandlord: async (id) => {
    const res = await api.post(`/admin/landlords/approve/${id}`);
    return res.data;
  },

  rejectLandlord: async (id, reason) => {
    const res = await api.post(`/admin/landlords/reject/${id}`, { reason });
    return res.data;
  },

  getLandlordVerification: async (id) => {
    const res = await api.get(`/admin/landlords/${id}/verification`);
    return res.data;
  },

  reEvaluateLandlord: async (id) => {
    const res = await api.post(`/admin/landlords/${id}/re-evaluate`);
    return res.data;
  },

  approvePropertyProof: async (landlordId, proofId, note = '') => {
    const res = await api.post(`/admin/landlords/${landlordId}/property-proofs/${proofId}/approve`, { note });
    return res.data;
  },

  rejectPropertyProof: async (landlordId, proofId, reason) => {
    const res = await api.post(`/admin/landlords/${landlordId}/property-proofs/${proofId}/reject`, { reason });
    return res.data;
  },

  getAdminPrivateFileUrl: (landlordId, fileKey) => {
    if (!landlordId || !fileKey) return '';
    const base = api.defaults.baseURL || '';
    return `${base}/admin/landlords/${landlordId}/verification/files/${encodeURIComponent(fileKey)}`;
  },

  getCategories: async (params = {}) => {
    const res = await api.get('/admin/categories', { params });
    return res.data;
  },

  createCategory: async (data) => {
    const res = await api.post('/admin/categories/create', data);
    return res.data;
  },

  deleteCategory: async (id) => {
    const res = await api.delete(`/admin/categories/delete/${id}`);
    return res.data;
  },

  // Quản lý & duyệt bài tìm bạn ghép trọ
  getRoommates: async (params = {}) => {
    const res = await api.get('/admin/roommates', { params });
    return res.data;
  },

  getRoommateDetail: async (id) => {
    const res = await api.get(`/admin/roommates/detail/${id}`);
    return res.data;
  },

  approveRoommate: async (id) => {
    const res = await api.post(`/admin/roommates/approve/${id}`);
    return res.data;
  },

  rejectRoommate: async (id, reason) => {
    const res = await api.post(`/admin/roommates/reject/${id}`, { reason });
    return res.data;
  },

  deleteRoommate: async (id) => {
    const res = await api.delete(`/admin/roommates/delete/${id}`);
    return res.data;
  },

  getReviews: async (params = {}) => {
    const res = await api.get('/admin/reviews', { params });
    return res.data;
  },

  approveReview: async (id) => {
    const res = await api.post(`/admin/reviews/approve/${id}`);
    return res.data;
  },

  rejectReview: async (id, reason) => {
    const res = await api.post(`/admin/reviews/reject/${id}`, { reason });
    return res.data;
  },

  toggleReviewFeatured: async (id, isFeatured) => {
    const res = await api.patch(`/admin/reviews/feature/${id}`, { isFeatured });
    return res.data;
  },

  deleteReview: async (id) => {
    const res = await api.delete(`/admin/reviews/delete/${id}`);
    return res.data;
  }
};

