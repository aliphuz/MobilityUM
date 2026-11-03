import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import {
  Box,
  Typography,
  Paper,
  Grid,
  TextField,
  MenuItem,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  IconButton,
  Tooltip,
  Stack,
  RadioGroup,
  FormControlLabel,
  Radio,
  FormControl,
  FormLabel,
} from '@mui/material';
import { DataGrid, GridToolbarContainer, GridToolbarExport } from '@mui/x-data-grid';
import PeopleIcon from '@mui/icons-material/People';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import PaymentsIcon from '@mui/icons-material/Payments';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import VisibilityIcon from '@mui/icons-material/Visibility';
import RateReviewIcon from '@mui/icons-material/RateReview';
import RefreshIcon from '@mui/icons-material/Refresh';

function CustomToolbar() {
  return (
    <GridToolbarContainer sx={{ p: 1, borderBottom: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
      <GridToolbarExport />
    </GridToolbarContainer>
  );
}

export default function CohortPostApprovalDashboard() {
  const queryClient = useQueryClient();
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [selectedClaimStudent, setSelectedClaimStudent] = useState(null);
  const [reviewStatus, setReviewStatus] = useState('PendingBendahariApproval');
  const [reviewRemark, setReviewRemark] = useState('');
  const [dialogError, setDialogError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  // 1. Fetch all mobility programs for the dropdown
  const { data: programs = [], isLoading: loadingPrograms } = useQuery({
    queryKey: ['admin-programs'],
    queryFn: () => api.get('/programs').then((r) => r.data),
  });

  // Automatically select the first program when loaded
  const currentProgramId = useMemo(() => {
    if (selectedProgramId) return selectedProgramId;
    if (programs.length > 0) return programs[0].id;
    return '';
  }, [selectedProgramId, programs]);

  // 2. Fetch checklist & honorarium cohort matrix
  const {
    data: cohortMatrix = [],
    isLoading: loadingMatrix,
    refetch: refetchMatrix,
  } = useQuery({
    queryKey: ['checklist-matrix', currentProgramId],
    queryFn: () => postApprovalApi.getChecklistMatrix(currentProgramId),
    enabled: !!currentProgramId,
  });

  // Mutation: Review Honorarium Claim
  const reviewMutation = useMutation({
    mutationFn: ({ claimId, status, reviewRemark }) =>
      postApprovalApi.reviewHonorariumClaim(claimId, { status, reviewRemark }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['checklist-matrix', currentProgramId] });
      setReviewDialogOpen(false);
      setSelectedClaimStudent(null);
      setReviewRemark('');
      setSuccessToast(`Claim successfully updated to ${data.status}.`);
      setTimeout(() => setSuccessToast(''), 4000);
    },
    onError: (err) => {
      setDialogError(err.response?.data?.message || err.response?.data || 'Failed to submit review.');
    },
  });

  const handleOpenReview = (studentRow) => {
    setSelectedClaimStudent(studentRow);
    setReviewStatus('PendingBendahariApproval');
    setReviewRemark(studentRow.honorariumReviewRemark || '');
    setDialogError('');
    setReviewDialogOpen(true);
  };

  const handleSubmitReview = () => {
    if (!selectedClaimStudent?.honorariumClaimId) {
      setDialogError('No active claim ID found for this student.');
      return;
    }
    if (reviewStatus === 'Rejected' && !reviewRemark.trim()) {
      setDialogError('A review remark is required when rejecting a claim.');
      return;
    }
    reviewMutation.mutate({
      claimId: selectedClaimStudent.honorariumClaimId,
      status: reviewStatus,
      reviewRemark: reviewRemark.trim(),
    });
  };

  // Metrics
  const totalApproved = cohortMatrix.length;
  const checklistCompleted = cohortMatrix.filter((s) => s.isCompleted).length;
  const claimsSubmitted = cohortMatrix.filter((s) => s.honorariumStatus === 'Submitted').length;
  const claimsPendingBendahari = cohortMatrix.filter((s) => s.honorariumStatus === 'PendingBendahariApproval').length;
  const claimsSucceeded = cohortMatrix.filter((s) => s.honorariumStatus === 'Succeeded').length;
  const claimsRejected = cohortMatrix.filter((s) => s.honorariumStatus === 'Rejected').length;

  const columns = [
    {
      field: 'studentName',
      headerName: 'Student Name',
      flex: 1.2,
      minWidth: 160,
      renderCell: (params) => (
        <Box sx={{ py: 1 }}>
          <Typography variant="body2" fontWeight={700} color="#0f172a">
            {params.value}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {params.row.studentEmail}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'matricNumber',
      headerName: 'Matric No.',
      width: 120,
      valueGetter: (value, row) => row.matricNumber || '—',
    },
    {
      field: 'assignedRole',
      headerName: 'Cohort Role',
      width: 140,
      renderCell: (params) => (
        <Chip
          label={params.value || 'Member'}
          size="small"
          variant="outlined"
          sx={{ fontWeight: 600, fontSize: 11 }}
        />
      ),
    },
    {
      field: 'tShirtSize',
      headerName: 'Size',
      width: 80,
      renderCell: (params) => (
        <Typography variant="body2" fontWeight={700}>
          {params.value || '—'}
        </Typography>
      ),
    },
    {
      field: 'hasSignedLou',
      headerName: 'LOU',
      width: 90,
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="View Letter of Undertaking">
            <IconButton size="small" color="primary" href={params.row.signedLouBlobUrl} target="_blank">
              <CheckCircleIcon sx={{ fontSize: 18, color: '#16a34a' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: '#cbd5e1' }} />
        ),
    },
    {
      field: 'flights',
      headerName: 'Flights (Out / Ret)',
      width: 140,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.5} alignItems="center">
          {params.row.hasOutboundFlight ? (
            <Tooltip title="View Outbound Ticket">
              <IconButton size="small" color="primary" href={params.row.outboundFlightTicketBlobUrl} target="_blank">
                <CheckCircleIcon sx={{ fontSize: 16, color: '#16a34a' }} />
              </IconButton>
            </Tooltip>
          ) : (
            <CancelIcon sx={{ fontSize: 16, color: '#cbd5e1' }} />
          )}
          <Typography variant="caption" color="text.secondary">/</Typography>
          {params.row.hasReturnFlight ? (
            <Tooltip title="View Return Ticket">
              <IconButton size="small" color="primary" href={params.row.returnFlightTicketBlobUrl} target="_blank">
                <CheckCircleIcon sx={{ fontSize: 16, color: '#16a34a' }} />
              </IconButton>
            </Tooltip>
          ) : (
            <CancelIcon sx={{ fontSize: 16, color: '#cbd5e1' }} />
          )}
        </Stack>
      ),
    },
    {
      field: 'hasInsurance',
      headerName: 'Insurance',
      width: 100,
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="View Insurance Document">
            <IconButton size="small" color="primary" href={params.row.insuranceDocumentBlobUrl} target="_blank">
              <CheckCircleIcon sx={{ fontSize: 18, color: '#16a34a' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: '#cbd5e1' }} />
        ),
    },
    {
      field: 'hasUmGlobeForm',
      headerName: 'UMGlobe',
      width: 100,
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="View UMGlobe Form">
            <IconButton size="small" color="primary" href={params.row.umGlobeFormBlobUrl} target="_blank">
              <CheckCircleIcon sx={{ fontSize: 18, color: '#16a34a' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: '#cbd5e1' }} />
        ),
    },
    {
      field: 'isCompleted',
      headerName: 'Checklist Clearance',
      width: 160,
      renderCell: (params) => (
        <Chip
          icon={params.value ? <CheckCircleIcon sx={{ fontSize: 14 }} /> : <HourglassTopIcon sx={{ fontSize: 14 }} />}
          label={params.value ? 'Cleared (5/5)' : 'Pending'}
          color={params.value ? 'success' : 'default'}
          size="small"
          sx={{ fontWeight: 700 }}
        />
      ),
    },
    {
      field: 'honorariumStatus',
      headerName: 'Honorarium Status',
      width: 160,
      renderCell: (params) => {
        const statusMap = {
          Succeeded: { label: 'Succeeded', color: 'success' },
          PendingBendahariApproval: { label: 'Pending Bendahari', color: 'info' },
          Submitted: { label: 'Review Pending', color: 'warning' },
          Rejected: { label: 'Rejected', color: 'error' },
          NotSubmitted: { label: 'Not Submitted', color: 'default' },
        };
        const s = statusMap[params.value] || statusMap.NotSubmitted;
        return <Chip label={s.label} color={s.color} size="small" sx={{ fontWeight: 700 }} />;
      },
    },
    {
      field: 'actions',
      headerName: 'Claim Review',
      width: 140,
      sortable: false,
      renderCell: (params) => {
        const hasClaim = !!params.row.honorariumClaimId;
        const isAwaitingReview = params.row.honorariumStatus === 'Submitted' || params.row.honorariumStatus === 'Rejected';
        return (
          <Button
            variant={isAwaitingReview ? 'contained' : 'outlined'}
            size="small"
            color={params.row.honorariumStatus === 'Succeeded' ? 'success' : 'primary'}
            disabled={!hasClaim}
            startIcon={<RateReviewIcon sx={{ fontSize: 14 }} />}
            onClick={() => handleOpenReview(params.row)}
            sx={{ textTransform: 'none', fontSize: 11.5, fontWeight: 700 }}
          >
            {hasClaim ? 'Review' : 'No Claim'}
          </Button>
        );
      },
    },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3.5 }}>
      <PageHeader
        title="Cohort Pre-Departure & Honorarium Matrix"
        subtitle="Track student readiness, delegation equipment logistics, and audit post-program honorarium claims."
      />

      {successToast && (
        <Alert severity="success" sx={{ borderRadius: 2 }}>
          {successToast}
        </Alert>
      )}

      {/* Program Selector & Controls */}
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, bgcolor: '#fff' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" justifyContent="space-between">
          <TextField
            select
            size="small"
            label="Select Mobility Program Cohort"
            value={currentProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            disabled={loadingPrograms}
            sx={{ minWidth: 320, bgcolor: '#f8fafc' }}
          >
            {programs.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name} ({p.destinationCountry})
              </MenuItem>
            ))}
          </TextField>

          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon />}
            onClick={() => refetchMatrix()}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Refresh Matrix
          </Button>
        </Stack>
      </Paper>

      {/* Stat Cards */}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Approved Delegates" value={totalApproved} accentColor="#4c1d95" icon={PeopleIcon} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Checklists Cleared" value={checklistCompleted} accentColor="#16a34a" icon={TaskAltIcon} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Claims Pending" value={claimsSubmitted} accentColor="#d97706" icon={HourglassTopIcon} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Pending Bendahari" value={claimsPendingBendahari} accentColor="#2563eb" icon={PaymentsIcon} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Claims Succeeded" value={claimsSucceeded} accentColor="#16a34a" icon={CheckCircleIcon} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <StatCard label="Claims Rejected" value={claimsRejected} accentColor="#dc2626" icon={CancelIcon} />
        </Grid>
      </Grid>

      {/* Data Grid Table */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', height: 620, bgcolor: '#fff' }}>
        <DataGrid
          rows={cohortMatrix}
          columns={columns}
          getRowId={(row) => row.applicationId}
          loading={loadingMatrix}
          slots={{ toolbar: CustomToolbar }}
          disableRowSelectionOnClick
          pageSizeOptions={[10, 25, 50]}
          initialState={{
            pagination: { paginationModel: { pageSize: 10 } },
          }}
          sx={{
            border: 'none',
            '& .MuiDataGrid-columnHeaders': { bgcolor: '#f8fafc', fontWeight: 700, fontSize: 13 },
            '& .MuiDataGrid-row:hover': { bgcolor: '#f8fafc' },
          }}
        />
      </Paper>

      {/* Claim Review Modal Dialog */}
      <Dialog open={reviewDialogOpen} onClose={() => setReviewDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, pb: 1 }}>
          Honorarium Claim Review: {selectedClaimStudent?.studentName}
        </DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {dialogError && (
            <Alert severity="error" sx={{ borderRadius: 1.5 }}>
              {dialogError}
            </Alert>
          )}

          <Box sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
            <Typography variant="body2" color="text.secondary">
              <strong>Matriculation:</strong> {selectedClaimStudent?.matricNumber || 'N/A'} •{' '}
              <strong>Email:</strong> {selectedClaimStudent?.studentEmail}
            </Typography>
            <Typography variant="body2" color="text.secondary" mt={0.5}>
              <strong>Current Status:</strong> {selectedClaimStudent?.honorariumStatus}
            </Typography>
          </Box>

          {/* Consolidated PDF Preview Link */}
          {selectedClaimStudent?.honorariumPdfBlobUrl ? (
            <Button
              variant="contained"
              color="primary"
              startIcon={<VisibilityIcon />}
              href={selectedClaimStudent.honorariumPdfBlobUrl}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ py: 1.2, fontWeight: 700 }}
            >
              Open Consolidated PDF in New Tab
            </Button>
          ) : (
            <Alert severity="warning">No PDF file attached to this claim.</Alert>
          )}

          <FormControl component="fieldset">
            <FormLabel component="legend" sx={{ fontWeight: 700, color: '#0f172a', mb: 0.5 }}>
              Review Decision
            </FormLabel>
            <RadioGroup
              row
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
            >
              <FormControlLabel value="PendingBendahariApproval" control={<Radio color="primary" />} label="Verify & Forward to Bendahari" />
              <FormControlLabel value="Succeeded" control={<Radio color="success" />} label="Mark as Disbursed" />
              <FormControlLabel value="Rejected" control={<Radio color="error" />} label="Reject Claim" />
            </RadioGroup>
          </FormControl>

          <TextField
            fullWidth
            multiline
            rows={3}
            label={reviewStatus === 'Rejected' ? 'Rejection Remark *' : 'Review Remark'}
            placeholder={
              reviewStatus === 'Rejected'
                ? 'Explain why the claim was rejected.'
                : 'Add an optional review remark.'
            }
            value={reviewRemark}
            onChange={(e) => setReviewRemark(e.target.value)}
            required={reviewStatus === 'Rejected'}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setReviewDialogOpen(false)} sx={{ fontWeight: 600 }}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color={reviewStatus === 'Rejected' ? 'error' : reviewStatus === 'Succeeded' ? 'success' : 'primary'}
            onClick={handleSubmitReview}
            disabled={reviewMutation.isPending}
            sx={{ fontWeight: 700, px: 3 }}
          >
            {reviewMutation.isPending ? 'Submitting...' : 'Confirm Decision'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
