import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, CircularProgress, Paper, Skeleton, Stack, Typography } from '@mui/material';
import DescriptionIcon from '@mui/icons-material/Description';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import VisibilityIcon from '@mui/icons-material/Visibility';
import postApprovalApi from '../../api/postApprovalApi';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export default function PostMobilityTab({ programId, assignedRole }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const isLeader = assignedRole === 'Leader';

  const {
    data: report,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['group-report', programId],
    queryFn: () => postApprovalApi.getGroupReport(programId),
    enabled: !!programId,
  });

  const uploadMutation = useMutation({
    mutationFn: (selectedFile) => postApprovalApi.uploadGroupReport(programId, selectedFile),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-report', programId] });
      setFile(null);
      setFileError('');
      setSuccessMessage('Final group experience report uploaded.');
    },
    onError: (error) => {
      setFileError(error.response?.data?.message || error.response?.data || 'Could not upload the group report.');
    },
  });

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;

    if (selectedFile.type !== 'application/pdf' || !selectedFile.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Only PDF documents are accepted.');
      setFile(null);
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setFileError('File size exceeds the 50 MB limit.');
      setFile(null);
      return;
    }

    setFileError('');
    setSuccessMessage('');
    setFile(selectedFile);
  };

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      {!isLeader ? (
        <Alert severity="info">
          The final group report must be uploaded by the assigned Cohort Leader.
        </Alert>
      ) : (
        <Paper variant="outlined" sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="h6" component="h2">Final Group Experience Report</Typography>
          {fileError && <Alert severity="error">{fileError}</Alert>}
          {successMessage && <Alert severity="success">{successMessage}</Alert>}

          <Box
            component="label"
            sx={{
              border: '2px dashed #cfd5de',
              borderRadius: '8px',
              p: 3,
              textAlign: 'center',
              bgcolor: 'background.default',
              cursor: 'pointer',
              '&:hover': { borderColor: 'primary.main', bgcolor: 'background.default' },
            }}
          >
            <DescriptionIcon sx={{ fontSize: 44, color: 'text.secondary', mb: 1 }} />
            <Typography fontWeight={600}>{file?.name || 'Select Final Group Experience Report PDF'}</Typography>
            <Typography variant="caption" color="text.secondary" display="block">
              PDF only • Maximum file size 50 MB
            </Typography>
            <input type="file" hidden accept="application/pdf,.pdf" onChange={handleFileChange} />
          </Box>

          <Button
            variant="contained"
            disabled={!file || uploadMutation.isPending}
            startIcon={uploadMutation.isPending ? <CircularProgress size={18} /> : <UploadFileIcon />}
            onClick={() => file && uploadMutation.mutate(file)}
          >
            {uploadMutation.isPending ? 'Uploading...' : 'Upload Group Report'}
          </Button>
        </Paper>
      )}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h6" component="h2">Submitted Group Report</Typography>
            {report?.hasReport && (
              <Typography variant="body2" color="text.secondary">
                Submitted {report.submittedAt ? new Date(report.submittedAt).toLocaleString() : ''}
              </Typography>
            )}
          </Box>
          {isLoading ? (
            <Skeleton width={180} height={36} />
          ) : isError ? (
            <Alert severity="error">Could not load the group report.</Alert>
          ) : report?.reportPdfBlobUrl ? (
            <Button
              variant="outlined"
              startIcon={<VisibilityIcon />}
              href={report.reportPdfBlobUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              View Report PDF
            </Button>
          ) : (
            <Typography color="text.secondary">No group report has been uploaded.</Typography>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
