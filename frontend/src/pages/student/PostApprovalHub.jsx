import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import { useNotify } from '../../components/SnackbarProvider';
import { apiErrorText } from '../../utils/apiError';
import { FILE_RULES, acceptFor, fileHint, takeFile, validateFile } from '../../utils/files';
import { PROGRAM_ROLES, applicationStatusLabel } from '../../utils/labels';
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
const CHECKLIST_DOCS = [
  {
    type: 'SignedLOU',
    title: 'Letter of Undertaking',
    description: 'The signed and dated undertaking to follow the university’s mobility code of conduct.',
    urlKey: 'signedLouBlobUrl',
  },
  {
    type: 'OutboundFlight',
    title: 'Departure flight ticket',
    description: 'The confirmed e-ticket or itinerary for your flight to the host country.',
    urlKey: 'outboundFlightTicketBlobUrl',
  },
  {
    type: 'ReturnFlight',
    title: 'Return flight ticket',
    description: 'The confirmed e-ticket or itinerary for your flight home. A round-trip ticket may be used for both.',
    urlKey: 'returnFlightTicketBlobUrl',
  },
  {
    type: 'Insurance',
    title: 'Travel insurance',
    description: 'The policy or certificate covering the full duration of the program.',
    urlKey: 'insuranceDocumentBlobUrl',
  },
  {
    type: 'UmGlobeForm',
    title: 'UMGlobe Mobility Form',
    description: 'The completed mobility form issued by UMGlobe.',
    urlKey: 'umGlobeFormBlobUrl',
  },
];

const formatDateTime = (value) => new Date(value).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

const HONORARIUM_REQUIRED_ITEMS = [
  'Flight e-ticket and official tax invoice or payment receipt',
  'Official offer or acceptance letter from the host university',
  'Endorsed UMGlobe Mobility Form',
  'Bank statement header showing your name and account number',
  'Copy of your passport photo page',
  'Official program schedule or itinerary',
  'Certificate of attendance or completion letter from the host university',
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
  const [docErrors, setDocErrors] = useState({});
  const notify = useNotify();
  const canUploadHonorarium = !honorariumClaim || ['NotSubmitted', 'Rejected'].includes(honorariumClaim.status);

  // Mutation: Update Checklist Info
  const updateInfoMutation = useMutation({
    mutationFn: (data) => postApprovalApi.updateChecklistInfo(applicationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', applicationId] });
      notify('Delegation details saved.');
    },
    onError: (err) => {
      notify(apiErrorText(err, 'Your delegation details could not be saved. Please try again.'), 'error');
    },
  });

  // Mutation: Upload Checklist File
  const uploadDocMutation = useMutation({
    mutationFn: ({ file, docType }) => postApprovalApi.uploadChecklistDocument(applicationId, file, docType),
    onSuccess: (_, { title }) => {
      queryClient.invalidateQueries({ queryKey: ['checklist', applicationId] });
      setUploadingDocType(null);
      notify(`${title} verified and uploaded.`);
    },
    onError: (err, { docType }) => {
      setUploadingDocType(null);
      setDocErrors((current) => ({ ...current, [docType]: apiErrorText(err, 'The document could not be uploaded. Please try again.') }));
    },
  });

  // Mutation: Upload Honorarium Consolidated PDF
  const uploadHonorariumMutation = useMutation({
    mutationFn: (file) => postApprovalApi.uploadHonorariumClaim(applicationId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['honorarium', applicationId] });
      setHonorariumFile(null);
      setHonorariumError('');
      notify('Honorarium claim submitted.');
    },
    onError: (err) => {
      setHonorariumError(apiErrorText(err, 'Your claim could not be submitted. Please try again.'));
    },
  });

  const handleInfoSubmit = (e) => {
    e.preventDefault();
    updateInfoMutation.mutate({ tShirtSize, assignedRole });
  };

  const handleDocFileChange = (e, doc) => {
    const file = takeFile(e);
    if (!file) return;
    const problem = validateFile(file, FILE_RULES.document);
    setDocErrors((current) => ({ ...current, [doc.type]: problem }));
    if (problem) return;
    setUploadingDocType(doc.type);
    uploadDocMutation.mutate({ file, docType: doc.type, title: doc.title });
  };

  const handleHonorariumFileSelect = (e) => {
    const file = takeFile(e);
    if (!file) return;
    const problem = validateFile(file, FILE_RULES.claim);
    setHonorariumError(problem);
    setHonorariumFile(problem ? null : file);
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

  if (!application) {
    return (
      <Box sx={{ maxWidth: 760 }}>
        <Alert severity="error">This application could not be found.</Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/student/applications')} sx={{ mt: 2 }}>
          Back to my applications
        </Button>
      </Box>
    );
  }

  if (application.status !== 'Approved') {
    return (
      <Box sx={{ maxWidth: 760 }}>
        <Alert severity="warning">
          The post-approval hub is available once your application is approved. Current status: <strong>{applicationStatusLabel(application.status)}</strong>.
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
          subtitle={`${application.programName}, ${application.destinationCountry}`}
          actions={<Chip icon={<VerifiedIcon sx={{ fontSize: 16 }} />} label="Application approved" color="success" variant="outlined" />}
        />
      </Box>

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
            label="Pre-departure checklist"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<PaymentsIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Honorarium claim"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<LocationOnIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Daily check-in"
            sx={{ minHeight: 52 }}
          />
          <Tab
            icon={<DescriptionIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
            label="Post-mobility"
            sx={{ minHeight: 52 }}
          />
        </Tabs>

        {/* Tab 1: Pre-Departure Checklist */}
        {tabIndex === 0 && (
          <Box sx={{ p: 3 }}>
            {checklist?.isCompleted ? (
              <Alert severity="success" icon={<CheckCircleIcon fontSize="inherit" />} sx={{ mb: 3 }}>
                <strong>Checklist complete.</strong> All 5 required documents have been verified and uploaded.
                {checklist.completedAt && ` Completed on ${formatDateTime(checklist.completedAt)}.`}
              </Alert>
            ) : (
              <Alert severity="info" icon={<InfoOutlinedIcon fontSize="inherit" />} sx={{ mb: 3 }}>
                Save your delegation details and upload all 5 required documents to complete your pre-departure checklist. Each file is checked automatically to confirm it is the correct document.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Left Column: Non-file Details */}
              <Grid size={{ xs: 12, md: 4 }}>
                <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle1" color="text.primary" sx={{ fontWeight: 600, mb: 0.5 }}>
                    Delegation details
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                    Select your role in the cohort and your T-shirt size.
                  </Typography>

                  <Box component="form" onSubmit={handleInfoSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <TextField
                      select
                      size="small"
                      label="Delegation role"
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
                      label="T-shirt size"
                      value={tShirtSize}
                      onChange={(e) => setChecklistEdits((current) => ({ ...current, tShirtSize: e.target.value }))}
                      fullWidth
                      sx={{ bgcolor: 'background.paper' }}
                    >
                      {T_SHIRT_SIZES.map((sz) => (
                        <MenuItem key={sz} value={sz}>
                          {sz}
                        </MenuItem>
                      ))}
                    </TextField>

                    <Button
                      type="submit"
                      variant="contained"
                      disabled={updateInfoMutation.isPending}
                      sx={{ mt: 1, py: 1 }}
                    >
                      {updateInfoMutation.isPending ? 'Saving…' : 'Save delegation details'}
                    </Button>
                  </Box>
                </Paper>
              </Grid>

              {/* Right Column: 5 File Uploads */}
              <Grid size={{ xs: 12, md: 8 }}>
                <Typography variant="subtitle1" color="text.primary" sx={{ fontWeight: 600, mb: 1.5 }}>
                  Required documents ({CHECKLIST_DOCS.filter((doc) => checklist?.[doc.urlKey]).length} of {CHECKLIST_DOCS.length} uploaded)
                </Typography>

                <Stack spacing={2}>
                  <Typography variant="caption" color="text.secondary">{fileHint(FILE_RULES.document)} per document.</Typography>
                  {CHECKLIST_DOCS.map((doc) => {
                    const isUploaded = !!checklist?.[doc.urlKey];
                    const sasUrl = checklist?.[doc.urlKey];
                    const isCurrentUploading = uploadingDocType === doc.type && uploadDocMutation.isPending;

                    return (
                      <Paper
                        key={doc.type}
                        component="section"
                        aria-label={doc.title}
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
                          borderColor: isUploaded ? 'rgba(31, 122, 77, 0.35)' : 'divider',
                        }}
                      >
                        <Box sx={{ flex: 1, minWidth: 240 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
                            <Typography variant="subtitle2" color="text.primary" sx={{ fontWeight: 600 }}>
                              {doc.title}
                            </Typography>
                            {isUploaded ? (
                              <Chip
                                icon={<CheckCircleIcon sx={{ fontSize: 14 }} />}
                                label="Verified"
                                size="small"
                                color="success"
                                variant="outlined"
                              />
                            ) : (
                              <Chip
                                icon={<HourglassEmptyIcon sx={{ fontSize: 14 }} />}
                                label="Required"
                                size="small"
                                color="warning"
                                variant="outlined"
                              />
                            )}
                          </Stack>
                          <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5 }}>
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
                              View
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
                            {isCurrentUploading ? 'Verifying…' : isUploaded ? 'Replace' : 'Upload'}
                            <input
                              type="file"
                              hidden
                              aria-label={`${doc.title} file`}
                              accept={acceptFor(FILE_RULES.document)}
                              onChange={(e) => handleDocFileChange(e, doc)}
                            />
                          </Button>
                        </Stack>
                        <Box aria-live="polite" sx={{ flexBasis: '100%', '&:empty': { display: 'none' } }}>
                          {isCurrentUploading ? (
                            <Typography variant="caption" color="text.secondary">
                              Checking that this is the correct document. This may take up to a minute.
                            </Typography>
                          ) : docErrors[doc.type] ? (
                            <Alert severity="error">{docErrors[doc.type]}</Alert>
                          ) : null}
                        </Box>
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
                <Typography sx={{ fontWeight: 600 }}>Honorarium claim disbursed</Typography>
                Your claim has been paid.
                {honorariumClaim.reviewedAt && (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                    Updated on {formatDateTime(honorariumClaim.reviewedAt)}
                    {honorariumClaim.reviewedByActorName && ` by ${honorariumClaim.reviewedByActorName}`}
                  </Typography>
                )}
              </Alert>
            )}

            {honorariumClaim?.status === 'Rejected' && (
              <Alert severity="error" icon={<ErrorOutlineIcon fontSize="inherit" />}>
                <Typography sx={{ fontWeight: 600 }}>Honorarium claim rejected</Typography>
                Please review the remark from TDHEP and submit a corrected PDF.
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
                <Typography sx={{ fontWeight: 600 }}>Claim submitted for review</Typography>
                Your consolidated PDF was submitted on {formatDateTime(honorariumClaim.submittedAt)}. TDHEP will review your claim.
              </Alert>
            )}

            {honorariumClaim?.status === 'NotSubmitted' && (
              <Alert severity="warning" icon={<InfoOutlinedIcon fontSize="inherit" />}>
                <strong>No claim submitted.</strong> Please combine all required documents into a single PDF before uploading.
              </Alert>
            )}

            <Grid container spacing={3}>
              {/* Instructions & Required Items */}
              <Grid size={{ xs: 12, md: 6 }}>
                <Paper variant="outlined" sx={{ p: 2.5, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle1" color="text.primary" sx={{ fontWeight: 600, mb: 1 }}>
                    Submission requirements
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Please combine the following <strong>7 items</strong> into <strong>one PDF file</strong> of up to 25 MB:
                  </Typography>

                  <List dense sx={{ bgcolor: 'background.paper', borderRadius: 1.5, border: '1px solid var(--mui-palette-divider)', p: 1 }}>
                    {HONORARIUM_REQUIRED_ITEMS.map((item, idx) => (
                      <ListItem key={idx} sx={{ py: 0.5 }}>
                        <ListItemIcon sx={{ minWidth: 28, color: 'primary.main' }}>
                          <CheckCircleIcon sx={{ fontSize: 16 }} />
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Typography variant="body2" sx={{ fontSize: 12.5, fontWeight: 500 }}>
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
                  <Typography variant="subtitle1" color="text.primary" sx={{ fontWeight: 600 }}>
                    Submit your claim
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
                      <Typography variant="body1" color="text.primary" sx={{ fontWeight: 600 }}>
                        {honorariumFile ? honorariumFile.name : 'Select claim PDF'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {honorariumFile
                          ? `${(honorariumFile.size / (1024 * 1024)).toFixed(2)} MB, ready to submit`
                          : 'PDF, up to 25 MB'}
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
                      A new PDF can only be submitted if TDHEP rejects this claim.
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
                      ? 'Submitting…'
                      : honorariumClaim?.status === 'Rejected'
                      ? 'Resubmit honorarium claim'
                      : 'Submit honorarium claim'}
                  </Button>

                  {/* Existing Upload Preview */}
                  {honorariumClaim?.consolidatedPdfBlobUrl && (
                    <Box sx={{ mt: 1, p: 2, bgcolor: 'rgba(31, 122, 77, 0.05)', border: '1px solid #bbf7d0' }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                          <Typography variant="subtitle2" color="success.main" sx={{ fontWeight: 600 }}>
                            Submitted claim
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Submitted on {formatDateTime(honorariumClaim.submittedAt)}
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
                          View document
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
