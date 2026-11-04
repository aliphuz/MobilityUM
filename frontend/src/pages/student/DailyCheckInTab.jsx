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
  const [isGettingLocation, setIsGettingLocation] = useState(false);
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

  const handleGetLocation = async () => {
    setIsGettingLocation(true);
    setLocationError('');
    setCurrentLocation('');
    setCoordinates({ latitude: null, longitude: null });

    if (!navigator.geolocation) {
      setLocationError('Location access is required to check in, but is not available in this browser.');
      setIsGettingLocation(false);
      return;
    }

    try {
      const { coords } = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          resolve,
          reject,
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
        );
      });
      const { latitude, longitude } = coords;
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
        { headers: { Accept: 'application/json' } },
      );

      if (!response.ok) {
        throw new Error('Reverse geocoding request failed.');
      }

      const location = await response.json();
      const address = location.address || {};
      const locality = address.city
        || address.town
        || address.village
        || address.municipality
        || address.county
        || address.state;
      const locationName = [locality, address.country].filter(Boolean).join(', ')
        || location.display_name;

      if (!locationName) {
        throw new Error('Reverse geocoding returned no address.');
      }

      setCurrentLocation(locationName);
      setCoordinates({ latitude, longitude });
    } catch (error) {
      setLocationError(
        error?.code === 1
          ? 'Location permission was denied. Allow browser location access to check in.'
          : 'Could not detect your location. Location access is required to check in; try again.',
      );
    } finally {
      setIsGettingLocation(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setSuccessMessage('');
    setSubmitError('');
    if (coordinates.latitude === null || coordinates.longitude === null) {
      setLocationError('Location access is required to check in. Select “Get My Location” first.');
      return;
    }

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
          slotProps={{ htmlInput: { readOnly: true } }}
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
          <Button
            type="button"
            variant="outlined"
            startIcon={isGettingLocation
              ? <CircularProgress size={18} color="inherit" />
              : <LocationOnIcon />}
            onClick={handleGetLocation}
            disabled={isGettingLocation}
          >
            {isGettingLocation ? 'Getting Location...' : 'Get My Location'}
          </Button>
          {coordinates.latitude !== null && (
            <Typography variant="body2" color="text.secondary">
              Coordinates: {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
            </Typography>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <Button
            type="submit"
            variant="contained"
            disabled={
              checkInMutation.isPending
              || !currentLocation.trim()
              || coordinates.latitude === null
              || coordinates.longitude === null
            }
          >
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
