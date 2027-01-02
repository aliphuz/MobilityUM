import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Chip,
  List,
  ListItem,
  ListItemText,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import postApprovalApi from '../../api/postApprovalApi';
import { apiErrorText } from '../../utils/apiError';
import { checkInTypeLabel } from '../../utils/labels';

const AUTO_CHECKIN_COOLDOWN_MS = 15 * 60 * 1000;
const AUTO_CHECKIN_MOVEMENT_METERS = 250;
const EARTH_RADIUS_METERS = 6_371_000;

function localDateTime(value = new Date()) {
  const now = value;
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  return { date, time };
}

function distanceMeters(lat1, lon1, lat2, lon2) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const deltaLatitude = radians(lat2 - lat1);
  const deltaLongitude = radians(lon2 - lon1);
  const value = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(deltaLongitude / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function findActiveSlot(slots, now) {
  const { date, time } = localDateTime(now);
  const currentTime = time.slice(0, 5);
  return slots.find((slot) => (
    slot.isConfirmed
    && slot.slotDate === date
    && slot.startTime.slice(0, 5) <= currentTime
    && currentTime <= slot.endTime.slice(0, 5)
  )) || null;
}

export default function DailyCheckInTab({ applicationId, programId }) {
  const queryClient = useQueryClient();
  const [currentLocation, setCurrentLocation] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [coordinates, setCoordinates] = useState(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [watchEnabled, setWatchEnabled] = useState(false);
  const autoSubmissionInFlightRef = useRef(false);
  // True once reverse geocoding has named the location, so the position
  // watcher keeps updating coordinates without replacing the name.
  const locationNamedRef = useRef(false);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  const {
    data: checkIns = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['application-checkins', applicationId],
    queryFn: () => postApprovalApi.getApplicationCheckIns(applicationId),
    enabled: Boolean(applicationId),
  });

  const { data: tentativeSlots = [] } = useQuery({
    queryKey: ['tentative-slots', programId],
    queryFn: () => postApprovalApi.getTentativeSlots(programId),
    enabled: Boolean(programId),
  });

  const activeSlot = useMemo(
    () => findActiveSlot(tentativeSlots, currentTime),
    [currentTime, tentativeSlots],
  );
  const distanceFromVenue = activeSlot
    && coordinates
    && Number.isFinite(Number(activeSlot.latitude))
    && Number.isFinite(Number(activeSlot.longitude))
    ? distanceMeters(
      coordinates.latitude,
      coordinates.longitude,
      Number(activeSlot.latitude),
      Number(activeSlot.longitude),
    )
    : null;
  const isOutOfBounds = distanceFromVenue !== null
    && distanceFromVenue > activeSlot.radiusMeters;

  const checkInMutation = useMutation({
    mutationFn: (data) => postApprovalApi.submitCheckIn(applicationId, data),
    onSuccess: (_, submittedData) => {
      queryClient.invalidateQueries({ queryKey: ['application-checkins', applicationId] });
      setSubmitError('');
      setSuccessMessage(submittedData.triggerType === 'OUT_OF_BOUNDS_AUTO'
        ? 'An automatic check-in was recorded because you are outside the activity zone.'
        : 'Daily check-in submitted.');
      if (submittedData.triggerType === 'MANUAL')
        setStatusNote('');
    },
    onError: (error) => {
      setSubmitError(apiErrorText(error, 'Your check-in could not be submitted. Please try again.'));
    },
    onSettled: () => {
      autoSubmissionInFlightRef.current = false;
    },
  });
  const { mutate: submitCheckIn, isPending } = checkInMutation;

  const makeCheckIn = useCallback((triggerType) => {
    if (!coordinates)
      return null;

    const now = localDateTime();
    return {
      currentLocation: currentLocation.trim()
        || `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      statusNote: statusNote.trim(),
      triggerType,
      localDate: now.date,
      localTime: now.time,
    };
  }, [coordinates, currentLocation, statusNote]);

  useEffect(() => {
    const timerId = window.setInterval(() => setCurrentTime(new Date()), 30_000);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (!watchEnabled || !navigator.geolocation)
      return undefined;

    const watchId = navigator.geolocation.watchPosition(
      ({ coords: position }) => {
        setCoordinates({ latitude: position.latitude, longitude: position.longitude });
        if (!locationNamedRef.current)
          setCurrentLocation(`${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`);
        setLocationError('');
      },
      (error) => {
        setLocationError(error.code === 1
          ? 'Location permission was denied. Allow browser location access to compare your location with the activity zone.'
          : 'Your live location could not be read. Check device location settings.');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [watchEnabled]);

  useEffect(() => {
    if (!activeSlot
      || !coordinates
      || distanceFromVenue === null
      || !isOutOfBounds
      || isPending
      || autoSubmissionInFlightRef.current) {
      return;
    }

    const storageKey = `mobility-geofence-auto-checkin-${applicationId}`;
    let previousSubmission;
    try {
      const savedValue = window.localStorage.getItem(storageKey);
      previousSubmission = savedValue ? JSON.parse(savedValue) : null;
    } catch {
      window.setTimeout(() => {
        setSubmitError('Automatic check-in is paused because browser storage is unavailable.');
      }, 0);
      return;
    }

    const now = Date.now();
    if (previousSubmission) {
      const elapsed = now - previousSubmission.timestamp;
      const moved = distanceMeters(
        Number(previousSubmission.latitude),
        Number(previousSubmission.longitude),
        coordinates.latitude,
        coordinates.longitude,
      );
      if (elapsed < AUTO_CHECKIN_COOLDOWN_MS || moved < AUTO_CHECKIN_MOVEMENT_METERS)
        return;
    }

    const payload = makeCheckIn('OUT_OF_BOUNDS_AUTO');
    if (!payload)
      return;

    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        timestamp: now,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      }));
    } catch {
      window.setTimeout(() => {
        setSubmitError('Automatic check-in is paused because browser storage is unavailable.');
      }, 0);
      return;
    }

    autoSubmissionInFlightRef.current = true;
    submitCheckIn(payload);
  }, [
    activeSlot,
    applicationId,
    coordinates,
    distanceFromVenue,
    isOutOfBounds,
    isPending,
    makeCheckIn,
    submitCheckIn,
  ]);

  const handleGetLocation = () => {
    setLocationError('');
    setSubmitError('');
    setSuccessMessage('');
    if (!navigator.geolocation) {
      setLocationError('Location access is required to check in, but is not available in this browser.');
      return;
    }

    setIsGettingLocation(true);
    locationNamedRef.current = false;
    navigator.geolocation.getCurrentPosition(
      async ({ coords: position }) => {
        setCoordinates({ latitude: position.latitude, longitude: position.longitude });
        setCurrentLocation(`${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`);
        setWatchEnabled(true);
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${position.latitude}&lon=${position.longitude}`,
            { headers: { Accept: 'application/json' } },
          );
          if (!response.ok)
            throw new Error('Reverse geocoding request failed.');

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
          if (locationName) {
            locationNamedRef.current = true;
            setCurrentLocation(locationName);
          }
        } catch {
          setLocationError('The name of your location could not be found. You can still check in with your coordinates.');
        } finally {
          setIsGettingLocation(false);
        }
      },
      (error) => {
        setLocationError(error.code === 1
          ? 'Location permission was denied. Allow browser location access to check in.'
          : 'Your location could not be detected. Please check your device location settings and try again.');
        setIsGettingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setSuccessMessage('');
    setSubmitError('');
    if (!coordinates) {
      setLocationError('Location access is required to check in. Select “Get my location” first.');
      return;
    }

    const payload = makeCheckIn('MANUAL');
    if (payload)
      submitCheckIn(payload);
  };

  const chronologicalCheckIns = [...checkIns].sort(
    (left, right) => new Date(right.timestamp) - new Date(left.timestamp),
  );
  const locationStatus = distanceFromVenue === null
    ? 'No scheduled activity'
    : `${isOutOfBounds ? 'Outside zone' : 'Inside zone'} · ${Math.round(distanceFromVenue)} m from venue`;

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Paper component="form" variant="outlined" onSubmit={handleSubmit} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="h6" component="h2">Daily check-in</Typography>
        {locationError && <Alert severity="warning">{locationError}</Alert>}
        {submitError && <Alert severity="error">{submitError}</Alert>}
        {successMessage && <Alert severity="success">{successMessage}</Alert>}

        {activeSlot ? (
          <Alert severity="info">
            Current activity: {activeSlot.activityTitle} at {activeSlot.venueName}. Please remain within {activeSlot.radiusMeters} m of the venue.
          </Alert>
        ) : (
          <Alert severity="info">No scheduled activity is taking place at this time.</Alert>
        )}

        {distanceFromVenue !== null && (
          <Alert severity={isOutOfBounds ? 'warning' : 'success'}>
            {locationStatus}
          </Alert>
        )}

        <TextField
          label="Current location"
          value={currentLocation}
          slotProps={{ htmlInput: { readOnly: true } }}
          fullWidth
        />
        <TextField
          label="Notes (optional)"
          value={statusNote}
          onChange={(event) => setStatusNote(event.target.value)}
          multiline
          minRows={2}
          fullWidth
        />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
          <Button
            type="button"
            variant="outlined"
            startIcon={isGettingLocation
              ? <CircularProgress size={18} color="inherit" />
              : <LocationOnIcon />}
            onClick={handleGetLocation}
            disabled={isGettingLocation}
          >
            {isGettingLocation ? 'Getting location…' : 'Get my location'}
          </Button>
          {coordinates && (
            <Typography variant="body2" color="text.secondary">
              Coordinates: {coordinates.latitude.toFixed(5)}, {coordinates.longitude.toFixed(5)}
            </Typography>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <Button
            type="submit"
            variant="contained"
            disabled={isPending || !coordinates}
          >
            {isPending ? 'Submitting…' : 'Submit check-in'}
          </Button>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="h6" component="h2" sx={{ px: 1, pt: 1 }}>Check-in history</Typography>
        {isLoading ? (
          <Box sx={{ p: 1 }} aria-hidden><Skeleton height={40} /><Skeleton height={40} /><Skeleton height={40} /></Box>
        ) : isError ? (
          <Alert severity="error" sx={{ mt: 2 }}>Your check-in history could not be loaded.</Alert>
        ) : chronologicalCheckIns.length === 0 ? (
          <Typography color="text.secondary" sx={{ p: 2 }}>No check-ins have been submitted yet.</Typography>
        ) : (
          <List>
            {chronologicalCheckIns.map((checkIn) => (
              <ListItem key={checkIn.id} divider alignItems="flex-start">
                <ListItemText
                  primary={(
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                      <Typography variant="body1">{checkIn.expectedVenueName || checkIn.currentLocation}</Typography>
                      {checkIn.matchedSlotId && (
                        <Chip
                          size="small"
                          color={checkIn.isOutOfBounds ? 'error' : 'success'}
                          label={checkIn.isOutOfBounds ? 'Outside zone' : 'Inside zone'}
                        />
                      )}
                    </Stack>
                  )}
                  secondary={(
                    <>
                      <Typography component="span" variant="body2" color="text.secondary">
                        {checkIn.distanceFromVenueMeters == null
                          ? checkIn.statusNote || 'No notes'
                          : `${Math.round(checkIn.distanceFromVenueMeters)} m from venue · ${checkIn.statusNote || 'No notes'}`}
                      </Typography>
                      <br />
                      <Typography component="span" variant="caption" color="text.secondary">
                        {new Date(checkIn.timestamp).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {checkInTypeLabel(checkIn.triggerType || 'MANUAL')}
                      </Typography>
                    </>
                  )}
                />
              </ListItem>
            ))}
          </List>
        )}
      </Paper>
    </Box>
  );
}
