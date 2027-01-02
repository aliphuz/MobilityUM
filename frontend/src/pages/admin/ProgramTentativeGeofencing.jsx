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
import { apiErrorText } from '../../utils/apiError';
import { FILE_RULES, acceptFor, takeFile, validateFile } from '../../utils/files';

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

// Activity and venue share the column without a width, which takes all the remaining space.
const COLUMNS = [
  { heading: 'Date', width: 156 },
  { heading: 'Time', width: 156 },
  { heading: 'Activity and venue' },
  { heading: 'Coordinates', width: 136 },
  { heading: 'Radius (m)', width: 100 },
  { heading: 'Remove', width: 72 },
];

const readValue = {
  latitude: (value) => (value === '' ? null : Number(value)),
  longitude: (value) => (value === '' ? null : Number(value)),
  radiusMeters: Number,
  // These fields wrap long text but hold a single line.
  activityTitle: (value) => value.replace(/\s*\n\s*/g, ' '),
  venueName: (value) => value.replace(/\s*\n\s*/g, ' '),
};

const SLOT_FIELDS = {
  slotDate: 'date', startTime: 'start time', endTime: 'end time', activityTitle: 'activity', venueName: 'venue',
  latitude: 'latitude', longitude: 'longitude', radiusMeters: 'radius',
};

/** Model errors arrive keyed like "$.slots[0].startTime"; name the row and column instead. */
function formatApiError(error) {
  const keys = Object.keys(error?.response?.data?.errors ?? {});
  const fields = keys.flatMap((key) => {
    const match = key.match(/slots\[(\d+)\]\.(\w+)/i);
    const label = match && SLOT_FIELDS[match[2].charAt(0).toLowerCase() + match[2].slice(1)];
    return label ? [`row ${Number(match[1]) + 1} (${label})`] : [];
  });
  if (fields.length > 0) return `Please check ${[...new Set(fields)].join(', ')}.`;
  return apiErrorText(error, 'The schedule could not be processed. Please check the details and try again.');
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

  const field = (row, index, name, accessibleName, label) => ({
    fullWidth: true,
    size: 'small',
    label,
    value: row[name] ?? '',
    onChange: (event) => {
      const { value } = event.target;
      updateRow(index, { [name]: readValue[name] ? readValue[name](value) : value });
    },
    slotProps: {
      inputLabel: { shrink: true },
      htmlInput: { 'aria-label': `Row ${index + 1} ${accessibleName}` },
    },
  });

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
          {isError && <Alert severity="error">The saved schedule could not be loaded. Please refresh the page.</Alert>}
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
                accept={acceptFor(FILE_RULES.schedule)}
                hidden
                onChange={(event) => {
                  const file = takeFile(event);
                  if (!file) return;
                  const problem = validateFile(file, FILE_RULES.schedule);
                  setErrorMessage(problem);
                  setScheduleFile(problem ? null : file);
                }}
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

          <TableContainer sx={{ maxHeight: 560, border: 1, borderColor: 'divider', borderRadius: '6px' }}>
            <Table
              size="small"
              stickyHeader
              sx={{ minWidth: 920, tableLayout: 'fixed', '& td': { verticalAlign: 'top', px: 1, py: 1.5 }, '& th': { px: 1 } }}
            >
              <TableHead>
                <TableRow>
                  {COLUMNS.map(({ heading, width }) => (
                    <TableCell key={heading} sx={{ whiteSpace: 'nowrap', width }}>{heading}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={COLUMNS.length}><Skeleton height={36} /><Skeleton height={36} /></TableCell></TableRow>
                ) : visibleRows.length === 0 ? (
                  <TableRow><TableCell colSpan={COLUMNS.length} sx={{ color: 'text.secondary', py: 3 }}>No schedule yet. Upload a file or paste the text above, or add rows manually.</TableCell></TableRow>
                ) : visibleRows.map((row, index) => (
                  <TableRow
                    key={row.id || `slot-${index}`}
                    hover
                    selected={selectedIndex === index}
                    onClick={() => setSelectedIndex(index)}
                  >
                    <TableCell><TextField {...field(row, index, 'slotDate', 'date')} type="date" /></TableCell>
                    <TableCell>
                      <Stack spacing={1.5}>
                        <TextField {...field(row, index, 'startTime', 'start time', 'Start')} type="time" />
                        <TextField {...field(row, index, 'endTime', 'end time', 'End')} type="time" />
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={1.5}>
                        <TextField {...field(row, index, 'activityTitle', 'activity', 'Activity')} multiline />
                        <TextField {...field(row, index, 'venueName', 'venue', 'Venue')} multiline />
                        {!hasCoordinates(row) && (
                          <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            icon={<WarningAmberIcon />}
                            label="Location not found. Set it on the map."
                            sx={{ alignSelf: 'flex-start' }}
                          />
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={1.5}>
                        <TextField {...field(row, index, 'latitude', 'latitude', 'Latitude')} type="number" />
                        <TextField {...field(row, index, 'longitude', 'longitude', 'Longitude')} type="number" />
                      </Stack>
                    </TableCell>
                    <TableCell><TextField {...field(row, index, 'radiusMeters', 'radius in metres')} type="number" /></TableCell>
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
                  : 'Location not found. Select a point on the map to place the marker.'}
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
