import api from './client';

export const landlordApi = {
  getDashboard: async () => {
    const res = await api.get('/landlord/dashboard');
    return res.data;
  },

  getRooms: async (params = {}) => {
    const res = await api.get('/landlord/rooms', { params });
    return res.data;
  },

  getCreateData: async () => {
    const res = await api.get('/landlord/rooms/create');
    return res.data;
  },

  createRoom: async (payload) => {
    const res = await api.post('/landlord/rooms/create', payload);
    return res.data;
  },

  getEditData: async (id) => {
    const res = await api.get(`/landlord/rooms/edit/${id}`);
    return res.data;
  },

  updateRoom: async (id, payload) => {
    const res = await api.post(`/landlord/rooms/edit/${id}`, payload);
    return res.data;
  },

  changeStatus: async (id, status) => {
    const res = await api.patch(`/landlord/rooms/status/${id}`, { status });
    return res.data;
  },

  deleteRoom: async (id) => {
    const res = await api.delete(`/landlord/rooms/delete/${id}`);
    return res.data;
  },

  uploadImages: async (formData) => {
    const res = await api.post('/landlord/rooms/upload-images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  },

  // Xác minh Chủ trọ (L0 OTP -> L1 CCCD/eKYC -> L2 Quyền cho thuê)
  getVerification: async () => {
    const res = await api.get('/landlord/verification');
    return res.data;
  },

  sendPhoneOtp: async (phone) => {
    const res = await api.post('/landlord/verification/phone/send-otp', { phone });
    return res.data;
  },

  verifyPhoneOtp: async (phone, otp) => {
    const res = await api.post('/landlord/verification/phone/verify-otp', { phone, otp });
    return res.data;
  },

  uploadKycDoc: async (docType, file) => {
    const formData = new FormData();
    formData.append('docType', docType);
    formData.append('document', file);
    const res = await api.post(`/landlord/verification/upload-doc?docType=${encodeURIComponent(docType)}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  },

  extractIdCard: async () => {
    const res = await api.post('/landlord/verification/extract-id-card');
    return res.data;
  },

  submitVerification: async (payload) => {
    const res = await api.post('/landlord/verification/submit', payload);
    return res.data;
  },

  createPropertyProof: async (formData) => {
    const res = await api.post('/landlord/verification/property-proofs', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return res.data;
  },

  getPrivateFileUrl: (fileKey) => {
    if (!fileKey) return '';
    const base = api.defaults.baseURL || '';
    return `${base}/landlord/verification/files/${encodeURIComponent(fileKey)}`;
  }
};

