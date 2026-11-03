import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, CircularProgress, Grid, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import RefreshIcon from '@mui/icons-material/Refresh';
import VisibilityIcon from '@mui/icons-material/Visibility';
import api from '../../api/axios';
import postApprovalApi from '../../api/postApprovalApi';
import PageHeader from '../../components/PageHeader';

export default function TrackingReportsDashboard() {
  const [selectedProgramId, setSelectedProgramId] = useState('');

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
    data: checkIns = [],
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

  const columns = [
    { field: 'studentName', headerName: 'Student Name', flex: 1, minWidth: 170 },
    {
      field: 'timestamp',
      headerName: 'Timestamp',
      type: 'dateTime',
      flex: 1,
      minWidth: 190,
      valueGetter: (value) => (value ? new Date(value) : null),
    },
    { field: 'currentLocation', headerName: 'Location', flex: 1, minWidth: 180 },
    { field: 'statusNote', headerName: 'Notes', flex: 1.2, minWidth: 200, valueGetter: (value) => value || '—' },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader title="Tracking & Reports" subtitle="Review student check-ins and final cohort reports." />

      {programsError && <Alert severity="error">Could not load mobility programs.</Alert>}
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <TextField
            select
            label="Select Mobility Program"
            value={programId}
            onChange={(event) => setSelectedProgramId(event.target.value)}
            disabled={loadingPrograms || programs.length === 0}
            sx={{ minWidth: 320 }}
          >
            {programs.map((program) => (
              <MenuItem key={program.id} value={program.id}>
                {program.name} ({program.destinationCountry})
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            disabled={!programId || loadingCheckIns}
            onClick={() => refetchCheckIns()}
          >
            Refresh Check-Ins
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            disabled={!programId || loadingReport}
            onClick={() => refetchReport()}
          >
            Refresh Report
          </Button>
        </Stack>
      </Paper>

      {!loadingPrograms && programs.length === 0 && (
        <Alert severity="info">No mobility programs are available.</Alert>
      )}

      {programId && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ height: 560, overflow: 'hidden' }}>
              <Box sx={{ p: 2 }}>
                <Typography variant="h6" fontWeight={700}>Recent Student Check-Ins</Typography>
              </Box>
              {checkInsError ? (
                <Alert severity="error" sx={{ mx: 2 }}>Could not load check-ins for this program.</Alert>
              ) : (
                <DataGrid
                  rows={checkIns}
                  columns={columns}
                  getRowId={(row) => row.id}
                  loading={loadingCheckIns}
                  disableRowSelectionOnClick
                  pageSizeOptions={[10, 25, 50]}
                  initialState={{
                    sorting: { sortModel: [{ field: 'timestamp', sort: 'desc' }] },
                    pagination: { paginationModel: { pageSize: 10 } },
                  }}
                  sx={{
                    border: 'none',
                    '& .MuiDataGrid-columnHeaders': { bgcolor: '#f8fafc', fontWeight: 700 },
                  }}
                />
              )}
            </Paper>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6" fontWeight={700}>Final Group Experience Report</Typography>
                  {report?.hasReport && (
                    <Typography variant="body2" color="text.secondary">
                      Uploaded by {report.uploadedByStudentName || 'Cohort Leader'}
                      {report.submittedAt && ` on ${new Date(report.submittedAt).toLocaleString()}`}
                    </Typography>
                  )}
                </Box>
                {loadingReport ? (
                  <CircularProgress size={24} />
                ) : reportError ? (
                  <Alert severity="error">Could not load the group report.</Alert>
                ) : report?.reportPdfBlobUrl ? (
                  <Button
                    variant="contained"
                    startIcon={<VisibilityIcon />}
                    href={report.reportPdfBlobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Group Report PDF
                  </Button>
                ) : (
                  <Typography color="text.secondary">No group report has been uploaded.</Typography>
                )}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
