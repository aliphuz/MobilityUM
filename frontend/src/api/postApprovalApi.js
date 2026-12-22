import api from './axios';

export const postApprovalApi = {
  // 1. Get student pre-departure checklist
  getChecklist: async (applicationId) => {
    const res = await api.get(`/applications/${applicationId}/checklist`);
    return res.data;
  },

  // 2. Update non-file info (T-shirt size & assigned role)
  updateChecklistInfo: async (applicationId, { tShirtSize, assignedRole }) => {
    const res = await api.put(`/applications/${applicationId}/checklist/info`, {
      tShirtSize,
      assignedRole,
    });
    return res.data;
  },

  // 3. Upload checklist document
  uploadChecklistDocument: async (applicationId, file, documentType) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(
      `/applications/${applicationId}/checklist/upload?documentType=${encodeURIComponent(documentType)}`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    return res.data;
  },

  // 4. Get cohort checklist matrix for TDHEP admin
  getChecklistMatrix: async (programId) => {
    const res = await api.get(`/programs/${programId}/checklist-matrix`);
    return res.data;
  },

  // 5. Upload consolidated honorarium claim PDF
  uploadHonorariumClaim: async (applicationId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(
      `/applications/${applicationId}/honorarium/upload`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    return res.data;
  },

  // 6. Get honorarium claim details
  getHonorariumClaim: async (applicationId) => {
    const res = await api.get(`/applications/${applicationId}/honorarium`);
    return res.data;
  },

  // 7. Review honorarium claim (TDHEP Admin)
  reviewHonorariumClaim: async (claimId, { status, reviewRemark }) => {
    const res = await api.post(`/honorarium/${claimId}/review`, {
      status,
      reviewRemark,
    });
    return res.data;
  },

  // 8. Submit Daily Check-In
  submitCheckIn: async (applicationId, data) => {
    const res = await api.post(`/tracking/applications/${applicationId}/checkin`, data);
    return res.data;
  },

  getApplicationCheckIns: async (applicationId) => {
    const res = await api.get(`/tracking/applications/${applicationId}/checkins`);
    return res.data;
  },

  // 9. Get Check-Ins for a Program (TDHEP Admin)
  getCheckIns: async (programId) => {
    const res = await api.get(`/tracking/programs/${programId}/checkins`);
    return res.data;
  },

  getTentativeSlots: async (programId) => {
    const res = await api.get(`/programs/${programId}/tentative`);
    return res.data;
  },

  parseTentativeSchedule: async (programId, { file, rawText }) => {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post(`/programs/${programId}/tentative/parse`, formData);
      return res.data;
    }

    const res = await api.post(`/programs/${programId}/tentative/parse`, { rawText });
    return res.data;
  },

  saveTentativeSlots: async (programId, slots) => {
    const res = await api.put(`/programs/${programId}/tentative`, { slots });
    return res.data;
  },

  // 10. Upload Post-Mobility Group Report (Cohort Leader Only)
  uploadGroupReport: async (programId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(
      `/post-mobility/programs/${programId}/report`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    return res.data;
  },

  // 11. Get Post-Mobility Group Report SAS URL
  getGroupReport: async (programId) => {
    const res = await api.get(`/post-mobility/programs/${programId}/report`);
    return res.data;
  }
};

export default postApprovalApi;