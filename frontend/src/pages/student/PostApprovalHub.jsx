import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import DailyCheckInTab from './DailyCheckInTab';
import PostMobilityTab from './PostMobilityTab';
import PageHeader from '../../components/PageHeader';
import { PageSkeleton } from '../../components/Skeletons';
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
    return <PageSkeleton blocks={2} />;
  }

  if (application && application.status !== 'Approved') {
    return (
      <Box sx={{ maxWidth: 760 }}>
        <Alert severity="warning">
          Post-approval management is only available for <strong>Approved</strong> applications. Current status: <strong>{application.status}</strong>.
        </Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/student/applications')} sx={{ mt: 2 }}>
          Back to my applications
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Button
          size="small"
          color="inherit"
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/student/applications')}
          sx={{ color: 'text.secondary', mb: 1, ml: -1 }}
        >
          My applications
        </Button>
        <PageHeader
          title="Post-approval hub"
          subtitle={`${application?.programName ?? ''}, ${application?.destinationCountry ?? ''}`}
          actions={<Chip icon={<VerifiedIcon sx={{ fontSize: 16 }} />} label="Application approved" color="success" variant="outlined" />}
        />
      </Box>

      {/* Global Alerts */}
      {feedbackMsg.text && (
        <Alert severity={feedbackMsg.type}>
          {feedbackMsg.text}
        </Alert>
      )}

      {/* Navigation Tabs */}
      <Paper variant="outlined" sx={{ mt: -3 }}>
        <Tabs
          value={tabIndex}
          onChange={(e, val) => setTabIndex(val)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ px: { xs: 0, sm: 1 }, borderBottom: '1px solid var(--mui-palette-divider)' }}
        >
          <Tab
            icon={<AssignmentTurnedInIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Pre-Departure Checklist"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<PaymentsIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Honorarium Claim"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<LocationOnIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Daily Check-In"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<DescriptionIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Post-Mobility"
            sx={{ minHeight: 52 }}
          />
        </Tabs>

        {/* Tab 1: Pre-Departure Checklist */}
        {tabIndex === 0 && (
          <Box sx={{ p: 3 }}>
            {checklist?.isCompleted ? (
              <Alert severity="success" icon={<CheckCircleIcon fontSize="inherit" />} sx={{ mb: 3 }}>
                <strong>Checklist Completed!</strong> All 5 mandatory documents have been uploaded and recorded.
                {checklist.completedAt && ` (Cleared on ${new Date(checklist.completedAt).toLocaleDateString()})`}
              </Alert>
            ) : (
              <Alert severity="info" icon={<InfoOutlinedIcon fontSize="inherit" />} sx={{ mb: 3 }}>
                Please configure your delegation role and T-shirt size, and upload all 5 required documents to receive your pre-departure clearance.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Left Column: Non-file Details */}
              <Grid size={{ xs: 12, md: 4 }}>
                <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle1" fontWeight={600} color="text.primary" mb={0.5}>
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
                      sx={{ bgcolor: 'background.paper' }}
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
                      sx={{ bgcolor: 'background.paper' }}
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
                      sx={{ mt: 1, py: 1 }}
                    >
                      {updateInfoMutation.isPending ? 'Saving...' : 'Save Delegation Details'}
                    </Button>
                  </Box>
                </Paper>
              </Grid>

              {/* Right Column: 5 File Uploads */}
              <Grid size={{ xs: 12, md: 8 }}>
                <Typography variant="subtitle1" fontWeight={600} color="text.primary" mb={1.5}>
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
                          borderRadius: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 2,
                          bgcolor: isUploaded ? 'rgba(31, 122, 77, 0.05)' : 'background.paper',
                          borderColor: isUploaded ? 'rgba(31, 122, 77, 0.35)' : '#e2e8f0',
                        }}
                      >
                        <Box sx={{ flex: 1, minWidth: 240 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                            <Typography variant="subtitle2" fontWeight={600} color="text.primary">
                              {doc.title}
                            </Typography>
                            {isUploaded ? (
                              <Chip
                                icon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                                label="Uploaded"
                                size="small"
                                color="success"
                                variant="outlined"
                              />
                            ) : (
                              <Chip
                                icon={<HourglassEmptyIcon sx={{ fontSize: 14 }} />}
                                label="Pending"
                                size="small"
                                color="warning"
                                variant="outlined"
                              />
                            )}
                          </Stack>
                          <Typography variant="body2" color="text.secondary" fontSize={12.5}>
                            {doc.description}
                          </Typography>
                        </Box>

                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          {isUploaded && sasUrl && (
                            <Button
                              variant="outlined"
                              size="small"
                              startIcon={<VisibilityIcon />}
                              href={sasUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              sx={{ fontSize: 12 }}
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
                            sx={{ fontSize: 12 }}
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
              <Alert severity="success" icon={<CheckCircleIcon fontSize="inherit" />}>
                <Typography fontWeight={600}>Honorarium Claim Succeeded</Typography>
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
              <Alert severity="error" icon={<ErrorOutlineIcon fontSize="inherit" />}>
                <Typography fontWeight={600}>Honorarium Claim Rejected</Typography>
                Review TDHEP's remark and upload a corrected PDF.
                <Box sx={{ mt: 1, p: 1.5, bgcolor: 'rgba(180, 35, 24, 0.06)', borderRadius: 1 }}>
                  <strong>Review remark:</strong> {honorariumClaim.reviewRemark || 'No remark provided.'}
                </Box>
              </Alert>
            )}

            {honorariumClaim?.status === 'PendingBendahariApproval' && (
              <Alert severity="info" icon={<VerifiedIcon fontSize="inherit" />}>
                Verified by TDHEP. Pending final disbursement from Bendahari UM.
              </Alert>
            )}

            {honorariumClaim?.status === 'Submitted' && (
              <Alert severity="info" icon={<HourglassEmptyIcon fontSize="inherit" />}>
                <Typography fontWeight={600}>Claim Submitted & Awaiting Review</Typography>
                Your consolidated PDF was submitted on {new Date(honorariumClaim.submittedAt).toLocaleString()}. TDHEP will review your claim documents shortly.
              </Alert>
            )}

            {honorariumClaim?.status === 'NotSubmitted' && (
              <Alert severity="warning" icon={<InfoOutlinedIcon fontSize="inherit" />}>
                <strong>No Claim Submitted Yet.</strong> Please compile all required documents into a single consolidated PDF before uploading.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Instructions & Required Items */}
              <Grid size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle1" fontWeight={600} color="text.primary" mb={1}>
                    Consolidated PDF Submission Guidelines
                  </Typography>
                  <Typography variant="body2" color="text.secondary" mb={2}>
                    To expedite financial audit and reimbursement, please merge the following <strong>7 items</strong> into <strong>ONE single PDF document</strong> (maximum file size: 25 MB):
                  </Typography>

                  <List dense sx={{ bgcolor: 'background.paper', borderRadius: 1.5, border: '1px solid var(--mui-palette-divider)', p: 1 }}>
                    {HONORARIUM_REQUIRED_ITEMS.map((item, idx) => (
                      <ListItem key={idx} sx={{ py: 0.5 }}>
                        <ListItemIcon sx={{ minWidth: 28, color: 'primary.main' }}>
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
                <Paper variant="outlined" sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                    Submit Consolidated PDF
                  </Typography>

                  {honorariumError && (
                    <Alert severity="error">
                      {honorariumError}
                    </Alert>
                  )}

                  {canUploadHonorarium ? (
                    <Box
                      sx={{
                        border: '2px dashed #cfd5de',
                        borderRadius: '8px',
                        p: 3,
                        textAlign: 'center',
                        bgcolor: 'background.default',
                        '&:hover': { borderColor: 'primary.main', bgcolor: 'background.default' },
                        cursor: 'pointer',
                      }}
                      component="label"
                    >
                      <DescriptionIcon sx={{ fontSize: 44, color: 'text.secondary', mb: 1 }} />
                      <Typography variant="body1" fontWeight={600} color="text.primary">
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
                    sx={{ py: 1.2 }}
                  >
                    {uploadHonorariumMutation.isPending
                      ? 'Uploading Claim Document...'
                      : honorariumClaim?.status === 'Rejected'
                      ? 'Resubmit Honorarium Claim'
                      : 'Submit Honorarium Claim'}
                  </Button>

                  {/* Existing Upload Preview */}
                  {honorariumClaim?.consolidatedPdfBlobUrl && (
                    <Box sx={{ mt: 1, p: 2, bgcolor: 'rgba(31, 122, 77, 0.05)', border: '1px solid #bbf7d0' }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                          <Typography variant="subtitle2" fontWeight={600} color="success.main">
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
                          sx={{ fontWeight: 600 }}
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

        {tabIndex === 2 && (
          <DailyCheckInTab
            applicationId={applicationId}
            programId={application?.programId}
          />
        )}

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
