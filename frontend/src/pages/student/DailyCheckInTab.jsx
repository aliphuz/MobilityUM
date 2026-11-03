import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, CircularProgress, List, ListItem, ListItemText, Paper, Stack, TextField, Typography } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import postApprovalApi from '../../api/postApprovalApi';

export default function DailyCheckInTab({ applicationId }) {
  const queryClient = useQueryClient();
  const [currentLocation, setCurrentLocation] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [coordinates, setCoordinates] = useState({ latitude: null, longitude: null });
  const [locationError, setLocationError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const {
    data: checkIns = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['application-checkins', applicationId],
    queryFn: () => postApprovalApi.getApplicationCheckIns(applicationId),
    enabled: !!applicationId,
  });

  const checkInMutation = useMutation({
    mutationFn: (data) => postApprovalApi.submitCheckIn(applicationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['application-checkins', applicationId] });
      setCurrentLocation('');
      setStatusNote('');
      setCoordinates({ latitude: null, longitude: null });
      setSubmitError('');
      setSuccessMessage('Daily check-in submitted.');
    },
    onError: (error) => {
      setSubmitError(error.response?.data?.message || error.response?.data || 'Could not submit check-in.');
    },
  });

  const handleGetLocation = () => {
    setLocationError('');

    if (!navigator.geolocation) {
      setLocationError('Location access is not available in this browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({ latitude: coords.latitude, longitude: coords.longitude });
      },
      (error) => {
        setLocationError(error.message || 'Could not get your location.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setSuccessMessage('');
    setSubmitError('');
    checkInMutation.mutate({
      currentLocation: currentLocation.trim(),
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      statusNote: statusNote.trim(),
    });
  };

  const chronologicalCheckIns = [...checkIns].sort(
    (left, right) => new Date(right.timestamp) - new Date(left.timestamp),
  );

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Paper component="form" variant="outlined" onSubmit={handleSubmit} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6" fontWeight={700}>Daily Check-In</Typography>
        {locationError && <Alert severity="warning">{locationError}</Alert>}
        {submitError && <Alert severity="error">{submitError}</Alert>}
        {successMessage && <Alert severity="success">{successMessage}</Alert>}

        <TextField
          required
          label="Current Location"
          value={currentLocation}
          onChange={(event) => setCurrentLocation(event.target.value)}
          fullWidth
        />
        <TextField
          label="Status/Notes"
          value={statusNote}
          onChange={(event) => setStatusNote(event.target.value)}
          multiline
          minRows={2}
          fullWidth
        />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <Button type="button" variant="outlined" startIcon={<LocationOnIcon />} onClick={handleGetLocation}>
            Get My Location
          </Button>
          {coordinates.latitude !== null && (
            <Typography variant="body2" color="text.secondary">
              Coordinates: {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
            </Typography>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <Button type="submit" variant="contained" disabled={checkInMutation.isPending || !currentLocation.trim()}>
            {checkInMutation.isPending ? 'Submitting...' : 'Submit Check-In'}
          </Button>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="h6" fontWeight={700} sx={{ px: 1, pt: 1 }}>Check-In History</Typography>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
        ) : isError ? (
          <Alert severity="error" sx={{ mt: 2 }}>Could not load check-in history.</Alert>
        ) : chronologicalCheckIns.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 2 }}>No check-ins submitted yet.</Typography>
        ) : (
          <List>
            {chronologicalCheckIns.map((checkIn) => (
              <ListItem key={checkIn.id} divider alignItems="flex-start">
                <ListItemText
                  primary={checkIn.currentLocation}
                  secondary={
                    <>
                      <Typography component="span" variant="body2" color="text.secondary">
                        {checkIn.statusNote || 'No notes'}
                      </Typography>
                      <br />
                      <Typography component="span" variant="caption" color="text.secondary">
                        {new Date(checkIn.timestamp).toLocaleString()}
                      </Typography>
                    </>
                  }
                />
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
    </Box>
  );
}
