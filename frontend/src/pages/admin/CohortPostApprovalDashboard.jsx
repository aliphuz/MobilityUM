import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import EmptyState from '../../components/EmptyState';
import { useNotify } from '../../components/SnackbarProvider';
import { tokens } from '../../theme';
import { apiErrorText } from '../../utils/apiError';
import { honorariumStatusLabel, programRoleLabel } from '../../utils/labels';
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
    <GridToolbarContainer sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${tokens.line}` }}>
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
  const notify = useNotify();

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
      notify(`Claim status updated to ${honorariumStatusLabel(data.status)}.`);
    },
    onError: (err) => {
      setDialogError(apiErrorText(err, 'The review could not be saved. Please try again.'));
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
      setDialogError('This student has not submitted a claim.');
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
      headerName: 'Student',
      flex: 1.2,
      minWidth: 160,
      renderCell: (params) => (
        <Box sx={{ py: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>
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
      headerName: 'Matric number',
      width: 120,
      valueGetter: (value, row) => row.matricNumber || '—',
    },
    {
      field: 'assignedRole',
      headerName: 'Delegation role',
      width: 210,
      valueFormatter: (value) => programRoleLabel(value || 'Member'),
      renderCell: (params) => (
        <Chip
          label={params.formattedValue}
          size="small"
          variant="outlined"
        />
      ),
    },
    {
      field: 'tShirtSize',
      headerName: 'Size',
      width: 80,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 500, lineHeight: 'inherit' }}>
          {params.value || '—'}
        </Typography>
      ),
    },
    {
      field: 'hasSignedLou',
      headerName: 'Undertaking',
      width: 120,
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="View Letter of Undertaking">
            <IconButton size="small" color="primary" href={params.row.signedLouBlobUrl} target="_blank" rel="noopener noreferrer">
              <CheckCircleIcon sx={{ fontSize: 18, color: 'success.main' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: 'text.disabled' }} />
        ),
    },
    {
      field: 'flights',
      headerName: 'Flights (departure / return)',
      width: 200,
      renderCell: (params) => (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          {params.row.hasOutboundFlight ? (
            <Tooltip title="View departure ticket">
              <IconButton size="small" color="primary" href={params.row.outboundFlightTicketBlobUrl} target="_blank" rel="noopener noreferrer">
                <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
              </IconButton>
            </Tooltip>
          ) : (
            <CancelIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
          )}
          <Typography variant="caption" color="text.secondary">/</Typography>
          {params.row.hasReturnFlight ? (
            <Tooltip title="View return ticket">
              <IconButton size="small" color="primary" href={params.row.returnFlightTicketBlobUrl} target="_blank" rel="noopener noreferrer">
                <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
              </IconButton>
            </Tooltip>
          ) : (
            <CancelIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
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
          <Tooltip title="View travel insurance">
            <IconButton size="small" color="primary" href={params.row.insuranceDocumentBlobUrl} target="_blank" rel="noopener noreferrer">
              <CheckCircleIcon sx={{ fontSize: 18, color: 'success.main' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: 'text.disabled' }} />
        ),
    },
    {
      field: 'hasUmGlobeForm',
      headerName: 'UMGlobe',
      width: 100,
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="View UMGlobe Mobility Form">
            <IconButton size="small" color="primary" href={params.row.umGlobeFormBlobUrl} target="_blank" rel="noopener noreferrer">
              <CheckCircleIcon sx={{ fontSize: 18, color: 'success.main' }} />
            </IconButton>
          </Tooltip>
        ) : (
          <CancelIcon sx={{ fontSize: 18, color: 'text.disabled' }} />
        ),
    },
    {
      field: 'isCompleted',
      headerName: 'Checklist',
      width: 160,
      renderCell: (params) => (
        <Chip
          icon={params.value ? <CheckCircleIcon sx={{ fontSize: 14 }} /> : <HourglassTopIcon sx={{ fontSize: 14 }} />}
          label={params.value ? 'Complete (5 of 5)' : 'In progress'}
          color={params.value ? 'success' : 'default'}
          size="small"
          variant="outlined"
        />
      ),
    },
    {
      field: 'honorariumStatus',
      headerName: 'Honorarium',
      width: 210,
      valueFormatter: (value) => honorariumStatusLabel(value || 'NotSubmitted'),
      renderCell: (params) => {
        const colors = {
          Succeeded: 'success', Approved: 'success', PendingBendahariApproval: 'info', Submitted: 'warning', Rejected: 'error',
        };
        return <Chip label={params.formattedValue} color={colors[params.value] ?? 'default'} size="small" variant="outlined" />;
      },
    },
    {
      field: 'actions',
      headerName: 'Claim',
      width: 140,
      sortable: false,
      renderCell: (params) => {
        const hasClaim = !!params.row.honorariumClaimId;
        const isAwaitingReview = params.row.honorariumStatus === 'Submitted' || params.row.honorariumStatus === 'Rejected';
        return (
          <Button
            variant={isAwaitingReview ? 'contained' : 'outlined'}
            size="small"
            color={isAwaitingReview ? 'primary' : 'inherit'}
            disabled={!hasClaim}
            startIcon={hasClaim ? <RateReviewIcon sx={{ fontSize: 16 }} /> : undefined}
            onClick={() => handleOpenReview(params.row)}
          >
            {hasClaim ? 'Review' : 'No claim'}
          </Button>
        );
      },
    },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader
        title="Post-approval"
        subtitle="Pre-departure checklists and honorarium claims for each approved cohort."
        actions={
          <Button variant="outlined" color="inherit" startIcon={<RefreshIcon />} onClick={() => refetchMatrix()}>
            Refresh
          </Button>
        }
      />

      <Box sx={{ mt: -3 }}>
          <TextField
            select
            label="Program"
            value={currentProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            disabled={loadingPrograms}
            sx={{ width: { xs: '100%', sm: 420 } }}
          >
            {programs.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name} ({p.destinationCountry})
              </MenuItem>
            ))}
          </TextField>
      </Box>

      {!loadingPrograms && programs.length === 0 && (
        <EmptyState title="No programs yet" description="Create a program first. Its approved students will be tracked here." />
      )}

      {/* Stat Cards */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Approved students" value={totalApproved} accentColor="primary.main" icon={PeopleIcon} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Checklists complete" value={checklistCompleted} accentColor="success.main" icon={TaskAltIcon} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Claims to review" value={claimsSubmitted} accentColor="warning.main" icon={HourglassTopIcon} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Pending Bendahari" value={claimsPendingBendahari} accentColor="info.main" icon={PaymentsIcon} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Claims paid" value={claimsSucceeded} accentColor="success.main" icon={CheckCircleIcon} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, xl: 2 }}>
          <StatCard label="Claims rejected" value={claimsRejected} accentColor="error.main" icon={CancelIcon} />
        </Grid>
      </Grid>

      {/* Data Grid Table */}
      <Paper variant="outlined" sx={{ overflow: 'hidden', height: 620 }}>
        <DataGrid
          rows={cohortMatrix}
          columns={columns}
          getRowId={(row) => row.applicationId}
          loading={loadingMatrix}
          slots={{ toolbar: CustomToolbar }}
          disableRowSelectionOnClick
          getRowHeight={() => 'auto'}
          pageSizeOptions={[10, 25, 50]}
          initialState={{
            pagination: { paginationModel: { pageSize: 10 } },
          }}
          sx={{ border: 'none', '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center', py: 1 } }}
        />
      </Paper>

      {/* Claim Review Modal Dialog */}
      <Dialog open={reviewDialogOpen} onClose={() => setReviewDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Honorarium claim review: {selectedClaimStudent?.studentName}
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {dialogError && (
            <Alert severity="error" role="alert">
              {dialogError}
            </Alert>
          )}

          <Box
            component="dl"
            sx={{
              m: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 2, rowGap: 0.5, fontSize: 14,
              '& dt': { color: tokens.inkMuted }, '& dd': { m: 0 },
            }}
          >
            <dt>Matric number</dt><dd>{selectedClaimStudent?.matricNumber || '—'}</dd>
            <dt>Email</dt><dd>{selectedClaimStudent?.studentEmail}</dd>
            <dt>Current status</dt><dd>{honorariumStatusLabel(selectedClaimStudent?.honorariumStatus)}</dd>
          </Box>

          {/* Consolidated PDF Preview Link */}
          {selectedClaimStudent?.honorariumPdfBlobUrl ? (
            <Button
              variant="outlined"
              startIcon={<VisibilityIcon />}
              href={selectedClaimStudent.honorariumPdfBlobUrl}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ alignSelf: 'flex-start' }}
            >
              Open claim PDF
            </Button>
          ) : (
            <Alert severity="warning">This claim has no PDF attached.</Alert>
          )}

          <FormControl component="fieldset">
            <FormLabel component="legend" sx={{ fontWeight: 500, color: 'text.primary', mb: 0.5 }}>
              Decision
            </FormLabel>
            <RadioGroup
              value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value)}
            >
              <FormControlLabel value="PendingBendahariApproval" control={<Radio color="primary" />} label="Verify and forward to Bendahari" />
              <FormControlLabel value="Succeeded" control={<Radio color="success" />} label="Mark as disbursed" />
              <FormControlLabel value="Rejected" control={<Radio color="error" />} label="Reject claim" />
            </RadioGroup>
          </FormControl>

          <TextField
            fullWidth
            multiline
            rows={3}
            label={reviewStatus === 'Rejected' ? 'Rejection remark' : 'Review remark (optional)'}
            placeholder={
              reviewStatus === 'Rejected'
                ? 'Explain why the claim was rejected.'
                : 'Add a remark for the student.'
            }
            value={reviewRemark}
            onChange={(e) => setReviewRemark(e.target.value)}
            required={reviewStatus === 'Rejected'}
          />
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setReviewDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color={reviewStatus === 'Rejected' ? 'error' : 'primary'}
            onClick={handleSubmitReview}
            loading={reviewMutation.isPending}
          >
            Confirm decision
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
