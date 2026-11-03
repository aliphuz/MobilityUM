import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import DailyCheckInTab from './DailyCheckInTab';
import PostMobilityTab from './PostMobilityTab';
import {
  Box,
  Typography,
  Grid,
  Button,
  Chip,
  Tabs,
  Tab,
  TextField,
  MenuItem,
  Alert,
  CircularProgress,
  Paper,
  Stack,
  IconButton,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import PaymentsIcon from '@mui/icons-material/Payments';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import VerifiedIcon from '@mui/icons-material/Verified';
import DescriptionIcon from '@mui/icons-material/Description';
import LocationOnIcon from '@mui/icons-material/LocationOn';

const T_SHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const PROGRAM_ROLES = [
  { value: 'Leader', label: 'Student Leader / Delegation Head' },
  { value: 'Multimedia', label: 'Multimedia & Documentation' },
  { value: 'FlagBearer', label: 'Official Flag Bearer' },
  { value: 'PlaqueBringer', label: 'Plaque & Gift Presenter' },
  { value: 'ReportWriter', label: 'Official Report Writer' },
  { value: 'Member', label: 'Delegate / Member' },
];

const CHECKLIST_DOCS = [
  {
    type: 'SignedLOU',
    title: 'Letter of Undertaking (LOU)',
    description: 'Signed and dated student declaration agreeing to university mobility code of conduct.',
    urlKey: 'signedLouBlobUrl',
    hasKey: 'hasSignedLou',
  },
  {
    type: 'OutboundFlight',
    title: 'Outbound Flight Ticket',
    description: 'Confirmed outbound flight itinerary or boarding e-ticket.',
    urlKey: 'outboundFlightTicketBlobUrl',
    hasKey: 'hasOutboundFlight',
  },
  {
    type: 'ReturnFlight',
    title: 'Return Flight Ticket',
    description: 'Confirmed return flight itinerary or booking confirmation.',
    urlKey: 'returnFlightTicketBlobUrl',
    hasKey: 'hasReturnFlight',
  },
  {
    type: 'Insurance',
    title: 'International Travel Insurance',
    description: 'Valid medical, repatriation, and travel insurance policy covering program duration.',
    urlKey: 'insuranceDocumentBlobUrl',
    hasKey: 'hasInsurance',
  },
  {
    type: 'UmGlobeForm',
    title: 'UMGlobe Mobility Form',
    description: 'Completed International Relations Office (UMGlobe) registration document.',
    urlKey: 'umGlobeFormBlobUrl',
    hasKey: 'hasUmGlobeForm',
  },
];

const HONORARIUM_REQUIRED_ITEMS = [
  'Flight E-Ticket and Official Tax Invoice / Payment Receipt',
  'Host University Official Offer / Acceptance Letter',
  'Endorsed UMGlobe Student Mobility Registration Form',
  'Bank Statement Front Header (verifying Student Name and Account Number)',
  'Passport Identity Page Copy',
  'Official Program Daily Schedule / Activity Itinerary',
  'Certificate of Attendance / Host University Completion Letter',
];

export default function PostApprovalHub() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tabIndex, setTabIndex] = useState(0);

  // 1. Fetch applications to obtain program info and verify approval status
  const { data: applications = [], isLoading: loadingApps } = useQuery({
    queryKey: ['myapplications'],
    queryFn: () => api.get('/applications').then((r) => r.data),
  });

  const application = applications.find((a) => a.id === applicationId);

  // 2. Fetch checklist data
  const { data: checklist, isLoading: loadingChecklist } = useQuery({
    queryKey: ['checklist', applicationId],
    queryFn: () => postApprovalApi.getChecklist(applicationId),
    enabled: !!applicationId,
  });

  // 3. Fetch honorarium claim data
  const { data: honorariumClaim, isLoading: loadingHonorarium } = useQuery({
    queryKey: ['honorarium', applicationId],
    queryFn: () => postApprovalApi.getHonorariumClaim(applicationId),
    enabled: !!applicationId,
  });

  // Form states
  const [checklistEdits, setChecklistEdits] = useState({});
  const tShirtSize = checklistEdits.tShirtSize ?? checklist?.tShirtSize ?? 'M';
  const assignedRole = checklistEdits.assignedRole ?? checklist?.assignedRole ?? 'Member';
  const [uploadingDocType, setUploadingDocType] = useState(null);
  const [honorariumFile, setHonorariumFile] = useState(null);
  const [honorariumError, setHonorariumError] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState({ type: '', text: '' });
  const canUploadHonorarium = !honorariumClaim || ['NotSubmitted', 'Rejected'].includes(honorariumClaim.status);

  const showNotification = (type, text) => {
    setFeedbackMsg({ type, text });
    setTimeout(() => setFeedbackMsg({ type: '', text: '' }), 5000);
  };

  // Mutation: Update Checklist Info
  const updateInfoMutation = useMutation({
    mutationFn: (data) => postApprovalApi.updateChecklistInfo(applicationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', applicationId] });
      showNotification('success', 'T-Shirt size and program role saved successfully.');
    },
    onError: (err) => {
      showNotification('error', err.response?.data?.message || err.response?.data || 'Failed to update info.');
    },
  });

  // Mutation: Upload Checklist File
  const uploadDocMutation = useMutation({
    mutationFn: ({ file, docType }) => postApprovalApi.uploadChecklistDocument(applicationId, file, docType),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['checklist', applicationId] });
      setUploadingDocType(null);
      showNotification('success', `${data.documentType} uploaded successfully.`);
    },
    onError: (err) => {
      setUploadingDocType(null);
      showNotification('error', err.response?.data?.message || err.response?.data || 'Upload failed.');
    },
  });

  // Mutation: Upload Honorarium Consolidated PDF
  const uploadHonorariumMutation = useMutation({
    mutationFn: (file) => postApprovalApi.uploadHonorariumClaim(applicationId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['honorarium', applicationId] });
      setHonorariumFile(null);
      setHonorariumError('');
      showNotification('success', 'Consolidated honorarium claim PDF submitted successfully.');
    },
    onError: (err) => {
      showNotification('error', err.response?.data?.message || err.response?.data || 'Claim submission failed.');
    },
  });

  const handleInfoSubmit = (e) => {
    e.preventDefault();
    updateInfoMutation.mutate({ tShirtSize, assignedRole });
  };

  const handleDocFileChange = (e, docType) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDocType(docType);
    uploadDocMutation.mutate({ file, docType });
  };

  const handleHonorariumFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setHonorariumError('Only PDF documents are accepted.');
      setHonorariumFile(null);
      return;
    }

    const maxSizeBytes = 25 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      setHonorariumError(`File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 25 MB limit.`);
      setHonorariumFile(null);
      return;
    }

    setHonorariumError('');
    setHonorariumFile(file);
  };

  const handleHonorariumUploadSubmit = () => {
    if (!honorariumFile) {
      setHonorariumError('Please select a PDF file first.');
      return;
    }
    uploadHonorariumMutation.mutate(honorariumFile);
  };

  if (loadingApps || loadingChecklist || loadingHonorarium) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (application && application.status !== 'Approved') {
    return (
      <Box sx={{ maxWidth: 800, mx: 'auto', mt: 4 }}>
        <Alert severity="warning" sx={{ borderRadius: 2 }}>
          Post-approval management is only available for <strong>Approved</strong> applications. Current status: <strong>{application.status}</strong>.
        </Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/student/applications')} sx={{ mt: 2 }}>
          Back to Applications
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      {/* Top Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <IconButton onClick={() => navigate('/student/applications')} sx={{ bgcolor: '#fff', border: '1px solid #e2e8f0' }}>
            <ArrowBackIcon />
          </IconButton>
          <Box>
            <Typography variant="h5" fontWeight={800} color="#0f172a">
              Post-Approval Hub
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {application?.programName} • {application?.destinationCountry}
            </Typography>
          </Box>
        </Stack>

        <Chip
          icon={<VerifiedIcon sx={{ fontSize: 16 }} />}
          label="Application Approved"
          color="success"
          sx={{ fontWeight: 700, px: 1 }}
        />
      </Box>

      {/* Global Alerts */}
      {feedbackMsg.text && (
        <Alert severity={feedbackMsg.type} sx={{ borderRadius: 2 }}>
          {feedbackMsg.text}
        </Alert>
      )}

      {/* Navigation Tabs */}
      <Paper variant="outlined" sx={{ borderRadius: 2, bgcolor: '#fff' }}>
        <Tabs
          value={tabIndex}
          onChange={(e, val) => setTabIndex(val)}
          indicatorColor="primary"
          textColor="primary"
          sx={{ px: 2, borderBottom: '1px solid #e2e8f0' }}
        >
          <Tab
            icon={<AssignmentTurnedInIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Pre-Departure Checklist"
            sx={{ fontWeight: 700, textTransform: 'none', minHeight: 56 }}
          />
          <Tab
            icon={<PaymentsIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Honorarium Claim"
            sx={{ fontWeight: 700, textTransform: 'none', minHeight: 56 }}
          />
          <Tab
            icon={<LocationOnIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Daily Check-In"
            sx={{ fontWeight: 700, textTransform: 'none', minHeight: 56 }}
          />
          <Tab
            icon={<DescriptionIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Post-Mobility"
            sx={{ fontWeight: 700, textTransform: 'none', minHeight: 56 }}
          />
        </Tabs>

        {/* Tab 1: Pre-Departure Checklist */}
        {tabIndex === 0 && (
          <Box sx={{ p: 3 }}>
            {checklist?.isCompleted ? (
              <Alert severity="success" icon={<CheckCircleIcon fontSize="inherit" />} sx={{ mb: 3, borderRadius: 2 }}>
                <strong>Checklist Completed!</strong> All 5 mandatory documents have been uploaded and recorded.
                {checklist.completedAt && ` (Cleared on ${new Date(checklist.completedAt).toLocaleDateString()})`}
              </Alert>
            ) : (
              <Alert severity="info" icon={<InfoOutlinedIcon fontSize="inherit" />} sx={{ mb: 3, borderRadius: 2 }}>
                Please configure your delegation role and T-shirt size, and upload all 5 required documents to receive your pre-departure clearance.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Left Column: Non-file Details */}
              <Grid size={{ xs: 12, md: 4 }}>
                <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, bgcolor: '#f8fafc' }}>
                  <Typography variant="subtitle1" fontWeight={700} color="#0f172a" mb={0.5}>
                    Delegation Details
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block" mb={2}>
                    Specify your cohort role and official UM delegation merchandise size.
                  </Typography>

                  <Box component="form" onSubmit={handleInfoSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <TextField
                      select
                      size="small"
                      label="Assigned Cohort Role"
                      value={assignedRole}
                      onChange={(e) => setChecklistEdits((current) => ({ ...current, assignedRole: e.target.value }))}
                      fullWidth
                      sx={{ bgcolor: '#fff' }}
                    >
                      {PROGRAM_ROLES.map((r) => (
                        <MenuItem key={r.value} value={r.value}>
                          {r.label}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      select
                      size="small"
                      label="Delegation T-Shirt Size"
                      value={tShirtSize}
                      onChange={(e) => setChecklistEdits((current) => ({ ...current, tShirtSize: e.target.value }))}
                      fullWidth
                      sx={{ bgcolor: '#fff' }}
                    >
                      {T_SHIRT_SIZES.map((sz) => (
                        <MenuItem key={sz} value={sz}>
                          Size: {sz}
                        </MenuItem>
                      ))}
                    </TextField>

                    <Button
                      type="submit"
                      variant="contained"
                      disabled={updateInfoMutation.isPending}
                      sx={{ mt: 1, py: 1, fontWeight: 700 }}
                    >
                      {updateInfoMutation.isPending ? 'Saving...' : 'Save Delegation Details'}
                    </Button>
                  </Box>
                </Paper>
              </Grid>

              {/* Right Column: 5 File Uploads */}
              <Grid size={{ xs: 12, md: 8 }}>
                <Typography variant="subtitle1" fontWeight={700} color="#0f172a" mb={1.5}>
                  Mandatory Pre-Departure Documents (5 Required)
                </Typography>

                <Stack spacing={2}>
                  {CHECKLIST_DOCS.map((doc) => {
                    const isUploaded = !!checklist?.[doc.urlKey];
                    const sasUrl = checklist?.[doc.urlKey];
                    const isCurrentUploading = uploadingDocType === doc.type && uploadDocMutation.isPending;

                    return (
                      <Paper
                        key={doc.type}
                        variant="outlined"
                        sx={{
                          p: 2,
                          borderRadius: 2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 2,
                          bgcolor: isUploaded ? '#f0fdf4' : '#fff',
                          borderColor: isUploaded ? '#bbf7d0' : '#e2e8f0',
                        }}
                      >
                        <Box sx={{ flex: 1, minWidth: 240 }}>
                          <Stack direction="row" spacing={1} alignItems="center" mb={0.5}>
                            <Typography variant="subtitle2" fontWeight={700} color="#0f172a">
                              {doc.title}
                            </Typography>
                            {isUploaded ? (
                              <Chip
                                icon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                                label="Uploaded"
                                size="small"
                                color="success"
                                sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
                              />
                            ) : (
                              <Chip
                                icon={<HourglassEmptyIcon sx={{ fontSize: 14 }} />}
                                label="Pending"
                                size="small"
                                color="warning"
                                sx={{ height: 20, fontSize: 11, fontWeight: 700 }}
                              />
                            )}
                          </Stack>
                          <Typography variant="body2" color="text.secondary" fontSize={12.5}>
                            {doc.description}
                          </Typography>
                        </Box>

                        <Stack direction="row" spacing={1} alignItems="center">
                          {isUploaded && sasUrl && (
                            <Button
                              variant="outlined"
                              size="small"
                              startIcon={<VisibilityIcon />}
                              href={sasUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              sx={{ textTransform: 'none', fontSize: 12 }}
                            >
                              Preview
                            </Button>
                          )}

                          <Button
                            component="label"
                            variant={isUploaded ? 'outlined' : 'contained'}
                            size="small"
                            color={isUploaded ? 'secondary' : 'primary'}
                            startIcon={isCurrentUploading ? <CircularProgress size={14} /> : <UploadFileIcon />}
                            disabled={uploadDocMutation.isPending}
                            sx={{ textTransform: 'none', fontSize: 12, fontWeight: 700 }}
                          >
                            {isCurrentUploading ? 'Uploading...' : isUploaded ? 'Replace' : 'Upload'}
                            <input
                              type="file"
                              hidden
                              accept=".pdf,image/png,image/jpeg,image/jpg"
                              onChange={(e) => handleDocFileChange(e, doc.type)}
                            />
                          </Button>
                        </Stack>
                      </Paper>
                    );
                  })}
                </Stack>
              </Grid>
            </Grid>
          </Box>
        )}

        {/* Tab 2: Honorarium Claim */}
        {tabIndex === 1 && (
          <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Status Banner */}
            {honorariumClaim?.status === 'Succeeded' && (
              <Alert severity="success" icon={<CheckCircleIcon fontSize="inherit" />} sx={{ borderRadius: 2 }}>
                <Typography fontWeight={700}>Honorarium Claim Succeeded</Typography>
                Your claim has been disbursed.
                {honorariumClaim.reviewedAt && (
                  <Typography variant="caption" display="block" mt={0.5}>
                    Updated on: {new Date(honorariumClaim.reviewedAt).toLocaleString()}
                    {honorariumClaim.reviewedByActorName && ` by ${honorariumClaim.reviewedByActorName}`}
                  </Typography>
                )}
              </Alert>
            )}

            {honorariumClaim?.status === 'Rejected' && (
              <Alert severity="error" icon={<ErrorOutlineIcon fontSize="inherit" />} sx={{ borderRadius: 2 }}>
                <Typography fontWeight={700}>Honorarium Claim Rejected</Typography>
                Review TDHEP's remark and upload a corrected PDF.
                <Box sx={{ mt: 1, p: 1.5, bgcolor: 'rgba(220, 38, 38, 0.08)', borderRadius: 1 }}>
                  <strong>Review remark:</strong> {honorariumClaim.reviewRemark || 'No remark provided.'}
                </Box>
              </Alert>
            )}

            {honorariumClaim?.status === 'PendingBendahariApproval' && (
              <Alert severity="info" icon={<VerifiedIcon fontSize="inherit" />} sx={{ borderRadius: 2 }}>
                Verified by TDHEP. Pending final disbursement from Bendahari UM.
              </Alert>
            )}

            {honorariumClaim?.status === 'Submitted' && (
              <Alert severity="info" icon={<HourglassEmptyIcon fontSize="inherit" />} sx={{ borderRadius: 2 }}>
                <Typography fontWeight={700}>Claim Submitted & Awaiting Review</Typography>
                Your consolidated PDF was submitted on {new Date(honorariumClaim.submittedAt).toLocaleString()}. TDHEP will review your claim documents shortly.
              </Alert>
            )}

            {honorariumClaim?.status === 'NotSubmitted' && (
              <Alert severity="warning" icon={<InfoOutlinedIcon fontSize="inherit" />} sx={{ borderRadius: 2 }}>
                <strong>No Claim Submitted Yet.</strong> Please compile all required documents into a single consolidated PDF before uploading.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Instructions & Required Items */}
              <Grid size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, bgcolor: '#f8fafc' }}>
                  <Typography variant="subtitle1" fontWeight={700} color="#0f172a" mb={1}>
                    Consolidated PDF Submission Guidelines
                  </Typography>
                  <Typography variant="body2" color="text.secondary" mb={2}>
                    To expedite financial audit and reimbursement, please merge the following <strong>7 items</strong> into <strong>ONE single PDF document</strong> (maximum file size: 25 MB):
                  </Typography>

                  <List dense sx={{ bgcolor: '#fff', borderRadius: 1.5, border: '1px solid #e2e8f0', p: 1 }}>
                    {HONORARIUM_REQUIRED_ITEMS.map((item, idx) => (
                      <ListItem key={idx} sx={{ py: 0.5 }}>
                        <ListItemIcon sx={{ minWidth: 28, color: '#1e40af' }}>
                          <CheckCircleIcon sx={{ fontSize: 16 }} />
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Typography variant="body2" fontSize={12.5} fontWeight={500}>
                              {idx + 1}. {item}
                            </Typography>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                </Paper>
              </Grid>

              {/* Upload Dropzone / Action Panel */}
              <Grid size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Typography variant="subtitle1" fontWeight={700} color="#0f172a">
                    Submit Consolidated PDF
                  </Typography>

                  {honorariumError && (
                    <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                      {honorariumError}
                    </Alert>
                  )}

                  {canUploadHonorarium ? (
                    <Box
                      sx={{
                        border: '2px dashed #cbd5e1',
                        borderRadius: 2,
                        p: 3,
                        textAlign: 'center',
                        bgcolor: '#f8fafc',
                        '&:hover': { borderColor: '#1e40af', bgcolor: '#f1f5f9' },
                        cursor: 'pointer',
                      }}
                      component="label"
                    >
                      <DescriptionIcon sx={{ fontSize: 44, color: '#64748b', mb: 1 }} />
                      <Typography variant="body1" fontWeight={700} color="#0f172a">
                        {honorariumFile ? honorariumFile.name : 'Select Consolidated Claim PDF'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {honorariumFile
                          ? `${(honorariumFile.size / (1024 * 1024)).toFixed(2)} MB • Ready for submission`
                          : 'PDF files only • Maximum file size 25 MB'}
                      </Typography>
                      <input
                        type="file"
                        hidden
                        accept="application/pdf,.pdf"
                        onChange={handleHonorariumFileSelect}
                      />
                    </Box>
                  ) : (
                    <Alert severity="info">
                      You can upload another PDF only if TDHEP rejects this claim.
                    </Alert>
                  )}

                  <Button
                    variant="contained"
                    size="large"
                    disabled={!canUploadHonorarium || !honorariumFile || uploadHonorariumMutation.isPending}
                    onClick={handleHonorariumUploadSubmit}
                    startIcon={uploadHonorariumMutation.isPending ? <CircularProgress size={18} /> : <UploadFileIcon />}
                    sx={{ py: 1.2, fontWeight: 700 }}
                  >
                    {uploadHonorariumMutation.isPending
                      ? 'Uploading Claim Document...'
                      : honorariumClaim?.status === 'Rejected'
                      ? 'Resubmit Honorarium Claim'
                      : 'Submit Honorarium Claim'}
                  </Button>

                  {/* Existing Upload Preview */}
                  {honorariumClaim?.consolidatedPdfBlobUrl && (
                    <Box sx={{ mt: 1, p: 2, bgcolor: '#f0fdf4', borderRadius: 2, border: '1px solid #bbf7d0' }}>
                      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                        <Box>
                          <Typography variant="subtitle2" fontWeight={700} color="#166534">
                            Active Submitted PDF
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Submitted on {new Date(honorariumClaim.submittedAt).toLocaleString()}
                          </Typography>
                        </Box>
                        <Button
                          variant="outlined"
                          size="small"
                          color="success"
                          startIcon={<VisibilityIcon />}
                          href={honorariumClaim.consolidatedPdfBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          sx={{ textTransform: 'none', fontWeight: 600 }}
                        >
                          View Document
                        </Button>
                      </Stack>
                    </Box>
                  )}

                </Paper>
              </Grid>
            </Grid>
          </Box>
        )}

        {tabIndex === 2 && <DailyCheckInTab applicationId={applicationId} />}

        {tabIndex === 3 && (
          <PostMobilityTab
            programId={application?.programId}
            assignedRole={checklist?.assignedRole}
          />
        )}
      </Paper>
    </Box>
  );
}
