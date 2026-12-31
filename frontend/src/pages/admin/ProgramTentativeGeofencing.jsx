import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import GeofenceMap from '../../components/GeofenceMap';
import postApprovalApi from '../../api/postApprovalApi';

function blankSlot(index) {
  const today = new Date();
  const slotDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return {
    id: null,
    slotDate,
    startTime: '09:00',
    endTime: '17:00',
    activityTitle: '',
    venueName: '',
    latitude: null,
    longitude: null,
    radiusMeters: 1000,
    isConfirmed: false,
    displayOrder: index,
  };
}

function normalizeSlot(slot) {
  return {
    ...slot,
    id: slot.id && slot.id !== '00000000-0000-0000-0000-000000000000' ? slot.id : null,
    slotDate: slot.slotDate?.slice(0, 10) || '',
    startTime: slot.startTime?.slice(0, 5) || '',
    endTime: slot.endTime?.slice(0, 5) || '',
  };
}

function hasCoordinates(slot) {
  return slot?.latitude !== null
    && slot?.latitude !== undefined
    && slot?.latitude !== ''
    && slot?.longitude !== null
    && slot?.longitude !== undefined
    && slot?.longitude !== ''
    && Number.isFinite(Number(slot.latitude))
    && Number.isFinite(Number(slot.longitude));
}

function normalizeTimeValue(value) {
  const time = String(value || '').trim();
  if (!time)
    return '';
  return time.length === 5 ? `${time}:00` : time;
}

function formatApiError(error) {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    return Object.entries(data.errors)
      .flatMap(([field, messages]) => {
        const items = Array.isArray(messages) ? messages : [messages];
        return items.map((message) => `${field}: ${message}`);
      })
      .join(' ');
  }
  if (typeof data?.message === 'string')
    return data.message;
  if (typeof data === 'string')
    return data;
  return 'Could not publish the itinerary.';
}

export default function ProgramTentativeGeofencing({ programId }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [rows, setRows] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [rawText, setRawText] = useState('');
  const [scheduleFile, setScheduleFile] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const { data: savedSlots = [], isLoading, isError } = useQuery({
    queryKey: ['tentative-slots', programId],
    queryFn: () => postApprovalApi.getTentativeSlots(programId),
    enabled: Boolean(programId),
  });

  const visibleRows = rows ?? savedSlots.map(normalizeSlot);

  const parseMutation = useMutation({
    mutationFn: () => postApprovalApi.parseTentativeSchedule(programId, {
      file: scheduleFile,
      rawText,
    }),
    onSuccess: (slots) => {
      setRows(slots.map(normalizeSlot));
      setSelectedIndex(0);
      setErrorMessage('');
      setSuccessMessage(`Found ${slots.length} schedule rows. Check them, then publish.`);
    },
    onError: (error) => {
      setErrorMessage(formatApiError(error));
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => postApprovalApi.saveTentativeSlots(programId, visibleRows.map((row, index) => ({
      id: row.id || null,
      slotDate: row.slotDate,
      startTime: normalizeTimeValue(row.startTime),
      endTime: normalizeTimeValue(row.endTime),
      activityTitle: row.activityTitle,
      venueName: row.venueName,
      latitude: row.latitude === '' ? null : row.latitude,
      longitude: row.longitude === '' ? null : row.longitude,
      radiusMeters: Number(row.radiusMeters),
      displayOrder: Number.isInteger(Number(row.displayOrder)) ? Number(row.displayOrder) : index,
    }))),
    onSuccess: (slots) => {
      setRows(slots.map(normalizeSlot));
      setSelectedIndex(0);
      queryClient.invalidateQueries({ queryKey: ['tentative-slots', programId] });
      queryClient.invalidateQueries({ queryKey: ['program-checkins', programId] });
      setErrorMessage('');
      setSuccessMessage('Schedule published. Check-ins will now be compared against it.');
    },
    onError: (error) => {
      setErrorMessage(formatApiError(error));
    },
  });

  const selectedSlot = visibleRows[selectedIndex];
  const canParse = useMemo(
    () => Boolean(scheduleFile || rawText.trim()),
    [scheduleFile, rawText],
  );

  const updateRow = (index, changes) => {
    setRows((current) => (current ?? savedSlots.map(normalizeSlot)).map((row, rowIndex) => (
      rowIndex === index ? { ...row, ...changes } : row
    )));
    setSuccessMessage('');
  };

  const handleParse = () => {
    setErrorMessage('');
    setSuccessMessage('');
    parseMutation.mutate();
  };

  return (
    <Card component="section" aria-labelledby="tentative-heading">
      <CardContent>
        <Typography id="tentative-heading" variant="h3" component="h2" sx={{ fontSize: 15 }}>Schedule and check-in zones</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 2 }}>
          Upload or paste the program schedule, check each row, then publish. Student check-ins are compared against each venue’s zone.
        </Typography>
        <Stack spacing={2}>
          {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
          {successMessage && <Alert severity="success">{successMessage}</Alert>}
          {isError && <Alert severity="error">The saved schedule didn’t load. Refresh the page to try again.</Alert>}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
            <TextField
              label="Paste schedule text"
              value={rawText}
              onChange={(event) => setRawText(event.target.value)}
              multiline
              minRows={3}
              fullWidth
            />
            <Stack spacing={1} sx={{ minWidth: { md: 220 } }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp"
                hidden
                onChange={(event) => setScheduleFile(event.target.files?.[0] || null)}
              />
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<UploadFileIcon />}
                onClick={() => fileInputRef.current?.click()}
                sx={{ justifyContent: 'flex-start', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {scheduleFile?.name || 'Choose schedule file'}
              </Button>
              <Button
                variant="outlined"
                onClick={handleParse}
                disabled={!canParse}
                loading={parseMutation.isPending}
              >
                Read schedule
              </Button>
            </Stack>
          </Stack>

          <TableContainer sx={{ maxHeight: 420, border: 1, borderColor: 'divider', borderRadius: '6px' }}>
            <Table size="small" stickyHeader sx={{ minWidth: 1000 }}>
              <TableHead>
                <TableRow>
                  {['Date', 'Start', 'End', 'Activity', 'Venue', 'Latitude', 'Longitude', 'Radius (m)', 'Remove'].map((heading) => (
                    <TableCell key={heading} sx={{ whiteSpace: 'nowrap' }}>{heading}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={9}><Skeleton height={36} /><Skeleton height={36} /></TableCell></TableRow>
                ) : visibleRows.length === 0 ? (
                  <TableRow><TableCell colSpan={9} sx={{ color: 'text.secondary', py: 3 }}>No schedule yet. Upload a file or paste the text above, or add rows by hand.</TableCell></TableRow>
                ) : visibleRows.map((row, index) => (
                  <TableRow
                    key={row.id || `slot-${index}`}
                    hover
                    selected={selectedIndex === index}
                    onClick={() => setSelectedIndex(index)}
                  >
                    <TableCell><TextField type="date" size="small" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} date` } }} value={row.slotDate} onChange={(event) => updateRow(index, { slotDate: event.target.value })} /></TableCell>
                    <TableCell><TextField type="time" size="small" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} start time` } }} value={row.startTime} onChange={(event) => updateRow(index, { startTime: event.target.value })} /></TableCell>
                    <TableCell><TextField type="time" size="small" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} end time` } }} value={row.endTime} onChange={(event) => updateRow(index, { endTime: event.target.value })} /></TableCell>
                    <TableCell><TextField size="small" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} activity` } }} value={row.activityTitle} onChange={(event) => updateRow(index, { activityTitle: event.target.value })} /></TableCell>
                    <TableCell>
                      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                        <TextField size="small" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} venue` } }} value={row.venueName} onChange={(event) => updateRow(index, { venueName: event.target.value })} />
                        {!hasCoordinates(row) && (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            icon={<WarningAmberIcon />}
                            label="Location not found — set pin on map"
                            sx={{ fontSize: 11, height: 22 }}
                          />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell><TextField size="small" type="number" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} latitude` } }} value={row.latitude ?? ''} onChange={(event) => updateRow(index, { latitude: event.target.value === '' ? null : Number(event.target.value) })} sx={{ width: 110 }} /></TableCell>
                    <TableCell><TextField size="small" type="number" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} longitude` } }} value={row.longitude ?? ''} onChange={(event) => updateRow(index, { longitude: event.target.value === '' ? null : Number(event.target.value) })} sx={{ width: 110 }} /></TableCell>
                    <TableCell><TextField size="small" type="number" slotProps={{ htmlInput: { 'aria-label': `Row ${index + 1} radius in metres` } }} value={row.radiusMeters} onChange={(event) => updateRow(index, { radiusMeters: Number(event.target.value) })} sx={{ width: 110 }} /></TableCell>
                    <TableCell>
                      <IconButton
                        aria-label={`Remove row ${index + 1}`}
                        size="small"
                        onClick={(event) => {
                          event.stopPropagation();
                          setRows((current) => (current ?? savedSlots.map(normalizeSlot)).filter((_, rowIndex) => rowIndex !== index));
                          setSelectedIndex(0);
                        }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<AddIcon />}
              onClick={() => {
                setRows((current) => {
                  const currentRows = current ?? savedSlots.map(normalizeSlot);
                  return [...currentRows, blankSlot(currentRows.length)];
                });
                setSelectedIndex(visibleRows.length);
              }}
            >
              Add row
            </Button>
            <Button
              variant="contained"
              onClick={() => {
                setErrorMessage('');
                setSuccessMessage('');
                saveMutation.mutate();
              }}
              disabled={visibleRows.length === 0}
              loading={saveMutation.isPending}
            >
              Publish schedule
            </Button>
          </Stack>

          {selectedSlot && (
            <Box>
              <Typography variant="body2" sx={{ fontWeight: 500, mb: 1 }}>
                Zone for {selectedSlot.venueName || 'unnamed venue'}.{' '}
                {hasCoordinates(selectedSlot)
                  ? 'Drag the marker or change the radius.'
                  : 'Location not found — click the map to place the marker.'}
              </Typography>
              <GeofenceMap
                editableSlot={selectedSlot}
                onLocationChange={(coordinates) => updateRow(selectedIndex, coordinates)}
              />
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
