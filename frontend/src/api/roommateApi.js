import api from './client';

export const roommateApi = {
  getPosts: async (params = {}) => {
    const res = await api.get('/roommates', { params });
    return res.data;
  },

  getPostDetail: async (id) => {
    const res = await api.get(`/roommates/detail/${id}`);
    return res.data;
  },

  getFormOptions: async () => {
    const res = await api.get('/roommates/form-options');
    return res.data;
  },

  getMyPosts: async (params = {}) => {
    const res = await api.get('/roommates/my-posts', { params });
    return res.data;
  },

  createPost: async (payload) => {
    const res = await api.post('/roommates/create', payload);
    return res.data;
  },

  getEditData: async (id) => {
    const res = await api.get(`/roommates/edit/${id}`);
    return res.data;
  },

  updatePost: async (id, payload) => {
    const res = await api.put(`/roommates/edit/${id}`, payload);
    return res.data;
  },

  submitPost: async (id) => {
    const res = await api.post(`/roommates/submit/${id}`);
    return res.data;
  },

  closePost: async (id) => {
    const res = await api.patch(`/roommates/close/${id}`);
    return res.data;
  },

  deletePost: async (id) => {
    const res = await api.delete(`/roommates/delete/${id}`);
    return res.data;
  },

  uploadImages: async (formData) => {
    const res = await api.post('/roommates/upload-images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  }
};
