import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Chip, Grid, MenuItem, Paper, Skeleton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import RefreshIcon from '@mui/icons-material/Refresh';
import VisibilityIcon from '@mui/icons-material/Visibility';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import PageHeader from '../../components/PageHeader';
import GeofenceMap from '../../components/GeofenceMap';
import EmptyState from '../../components/EmptyState';

export default function TrackingReportsDashboard() {
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [checkInFilter, setCheckInFilter] = useState('all');

  const { data: programs = [], isLoading: loadingPrograms, isError: programsError } = useQuery({
    queryKey: ['admin-programs'],
    queryFn: () => api.get('/programs').then((response) => response.data),
  });

  const programId = useMemo(() => {
    if (selectedProgramId && programs.some((program) => program.id === selectedProgramId)) {
      return selectedProgramId;
    }
    return programs[0]?.id || '';
  }, [selectedProgramId, programs]);

  const {
    data: checkInResponse = { checkIns: [], geofenceZones: [] },
    isLoading: loadingCheckIns,
    isError: checkInsError,
    refetch: refetchCheckIns,
  } = useQuery({
    queryKey: ['program-checkins', programId],
    queryFn: () => postApprovalApi.getCheckIns(programId),
    enabled: !!programId,
  });

  const {
    data: report,
    isLoading: loadingReport,
    isError: reportError,
    refetch: refetchReport,
  } = useQuery({
    queryKey: ['group-report', programId],
    queryFn: () => postApprovalApi.getGroupReport(programId),
    enabled: !!programId,
  });
  const allCheckIns = checkInResponse.checkIns || [];
  const geofenceZones = checkInResponse.geofenceZones || [];
  const visibleCheckIns = allCheckIns.filter((checkIn) => {
    if (checkInFilter === 'out')
      return checkIn.isOutOfBounds;
    if (checkInFilter === 'in')
      return checkIn.matchedSlotId && !checkIn.isOutOfBounds;
    return true;
  });

  const columns = [
    { field: 'studentName', headerName: 'Student', flex: 1, minWidth: 170 },
    {
      field: 'timestamp',
      headerName: 'Time',
      type: 'dateTime',
      flex: 1,
      minWidth: 190,
      valueGetter: (value) => (value ? new Date(value) : null),
    },
    { field: 'currentLocation', headerName: 'Location', flex: 1, minWidth: 180 },
    { field: 'expectedVenueName', headerName: 'Expected venue', flex: 1, minWidth: 180, valueGetter: (value) => value || '—' },
    {
      field: 'isOutOfBounds',
      headerName: 'Geofence',
      width: 145,
      renderCell: (params) => params.row.matchedSlotId
        ? <Chip size="small" variant="outlined" color={params.value ? 'error' : 'success'} label={params.value ? 'Outside zone' : 'Inside zone'} />
        : <Chip size="small" variant="outlined" label="No scheduled activity" />,
    },
    {
      field: 'distanceFromVenueMeters',
      headerName: 'Distance (m)',
      width: 125,
      valueGetter: (value) => value == null ? '—' : Math.round(value),
    },
    { field: 'statusNote', headerName: 'Notes', flex: 1.2, minWidth: 200, valueGetter: (value) => value || '—' },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader title="Tracking and reports" subtitle="Student check-ins against each program’s schedule, and the cohort’s final report." />

      {programsError && <Alert severity="error">Programs could not be loaded. Please refresh the page.</Alert>}
      <Box sx={{ mt: -3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
          <TextField
            select
            label="Program"
            value={programId}
            onChange={(event) => setSelectedProgramId(event.target.value)}
            disabled={loadingPrograms || programs.length === 0}
            sx={{ width: { xs: '100%', sm: 420 } }}
          >
            {programs.map((program) => (
              <MenuItem key={program.id} value={program.id}>
                {program.name} ({program.destinationCountry})
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<RefreshIcon />}
            disabled={!programId || loadingCheckIns || loadingReport}
            onClick={() => { refetchCheckIns(); refetchReport(); }}
          >
            Refresh
          </Button>
        </Stack>
      </Box>

      {!loadingPrograms && programs.length === 0 && (
        <EmptyState title="No programs yet" description="Check-ins appear here once a program has students and a published schedule." />
      )}

      {programId && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="h3" component="h2" sx={{ fontSize: 15, mb: 1.5 }}>Check-in map</Typography>
              <GeofenceMap zones={geofenceZones} checkIns={visibleCheckIns} />
            </Paper>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ height: 560, overflow: 'hidden' }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' }, p: 2.5, pb: 2 }}>
                <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Check-ins</Typography>
                <Box sx={{ flexGrow: 1 }} />
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={checkInFilter}
                  onChange={(_, value) => value && setCheckInFilter(value)}
                  aria-label="Filter check-ins"
                  sx={{ '& .MuiToggleButton-root': { textTransform: 'none', px: 1.5, py: 0.5 } }}
                >
                  <ToggleButton value="all">All</ToggleButton>
                  <ToggleButton value="out">Outside zone</ToggleButton>
                  <ToggleButton value="in">Inside zone</ToggleButton>
                </ToggleButtonGroup>
              </Stack>
              {checkInsError ? (
                <Alert severity="error" sx={{ mx: 2.5 }}>Check-ins could not be loaded. Please select Refresh.</Alert>
              ) : (
                <DataGrid
                  rows={visibleCheckIns}
                  columns={columns}
                  getRowId={(row) => row.id}
                  loading={loadingCheckIns}
                  disableRowSelectionOnClick
                  pageSizeOptions={[10, 25, 50]}
                  initialState={{
                    sorting: { sortModel: [{ field: 'timestamp', sort: 'desc' }] },
                    pagination: { paginationModel: { pageSize: 10 } },
                  }}
                  sx={{ border: 'none', borderTop: 1, borderColor: 'divider', borderRadius: 0 }}
                />
              )}
            </Paper>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
                <Box>
                  <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Final group report</Typography>
                  {report?.hasReport && (
                    <Typography variant="body2" color="text.secondary">
                      Uploaded by {report.uploadedByStudentName || 'the cohort leader'}
                      {report.submittedAt && ` on ${new Date(report.submittedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                    </Typography>
                  )}
                </Box>
                {loadingReport ? (
                  <Skeleton width={160} height={36} />
                ) : reportError ? (
                  <Alert severity="error">The report could not be loaded. Please select Refresh.</Alert>
                ) : report?.reportPdfBlobUrl ? (
                  <Button
                    variant="outlined"
                    startIcon={<VisibilityIcon />}
                    href={report.reportPdfBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open report PDF
                  </Button>
                ) : (
                  <Typography variant="body2" color="text.secondary">The cohort leader has not uploaded a report yet.</Typography>
                )}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
