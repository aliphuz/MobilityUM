import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../api/axios'
import PassportOcrTable from '../../components/PassportOcrTable'
import TranscriptOcrTable from '../../components/TranscriptOcrTable'
import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import {
  Box, Typography, Card, CardContent, Button,
  Chip, TextField, MenuItem, CardActionArea,
  Alert, Table, TableBody, TableCell, TableHead,
  TableRow, Paper, Grid, TableContainer, IconButton, Collapse, Stack,
  Dialog, DialogTitle, DialogContent, DialogActions
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DownloadIcon from '@mui/icons-material/Download'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import EditIcon from '@mui/icons-material/Edit'
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered'
import PeopleAltIcon from '@mui/icons-material/PeopleAlt'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ProgramTentativeGeofencing from './ProgramTentativeGeofencing'
import EmptyState from '../../components/EmptyState'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import { apiErrorText } from '../../utils/apiError'
import { FILE_RULES, acceptFor, takeFile, validateFile } from '../../utils/files'

const formatDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

function StudentRow({ student }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <TableRow hover sx={{ '& > *': { borderBottom: open ? 'unset' : undefined } }}>
        <TableCell sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{student.studentName}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.studentEmail}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.matricNumber || '-'}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.faculty || '-'}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.programme || '-'}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.phoneNumber || '-'}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.passportNumber || '-'}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{formatDate(student.passportExpiry)}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{formatDate(student.visaExpiry)}</TableCell>
        <TableCell sx={{ fontSize: 12 }}>{student.advisorName || '-'}</TableCell>
        <TableCell align="right">
          <IconButton
            size="small"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={open ? `Hide document details for ${student.studentName}` : `Show document details for ${student.studentName}`}
          >
            {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </TableCell>
      </TableRow>

      <TableRow sx={{ bgcolor: 'background.default' }}>
        <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={11}>
          <Collapse in={open} timeout="auto" unmountOnExit>
            <Box sx={{ my: 2 }}>
              <Typography variant="h4" component="h3" sx={{ fontSize: 14, mb: 1.5 }}>
                Details read from uploaded documents
              </Typography>

              {!student.passportOcrData && !student.transcriptOcrData && (
                <Typography variant="body2" color="text.secondary">This student has not uploaded a passport or transcript yet.</Typography>
              )}

              <Grid container spacing={3}>
                {student.passportOcrData && (
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, color: tokens.inkMuted, mb: 0.75 }}>Passport</Typography>
                    <PassportOcrTable ocrData={student.passportOcrData} />
                  </Grid>
                )}
                {student.transcriptOcrData && (
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, color: tokens.inkMuted, mb: 0.75 }}>Transcript</Typography>
                    <TranscriptOcrTable ocrData={student.transcriptOcrData} />
                  </Grid>
                )}
              </Grid>
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  )
}

export default function AdminProgramsPage() {
  const queryClient = useQueryClient()
  const notify = useNotify()
  const fileInputRef = useRef(null)
  const [selectedProgram, setSelectedProgram] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [uploadMessage, setUploadMessage] = useState('')
  const [exporting, setExporting] = useState(false)
  const [form, setForm] = useState({
    name: '', destinationCountry: '', hostUniversity: '',
    durationType: 'ShortTerm', quota: 10, applicationDeadline: ''
  })
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    name: '', destinationCountry: '', hostUniversity: '',
    durationType: 'ShortTerm', quota: 10, applicationDeadline: ''
  })

  const updateMutation = useMutation({
    mutationFn: (data) => api.put(`/programs/${selectedProgram}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['programs'])
      queryClient.invalidateQueries(['program-details', selectedProgram])
      setIsEditOpen(false)
      notify('Program details saved.')
    },
    onError: (e) => notify(apiErrorText(e, 'The changes could not be saved. Please try again.'), 'error'),
  })

  const { data: programs = [] } = useQuery({
    queryKey: ['programs'],
    queryFn: () => api.get('/programs').then(r => r.data),
  })

  const { data: programDetails } = useQuery({
    queryKey: ['program-details', selectedProgram],
    queryFn: () => api.get(`/programs/${selectedProgram}/students`).then(r => r.data),
    enabled: !!selectedProgram,
  })

  const handleExport = async () => {
    if (!selectedProgram) return;
    try {
      setExporting(true)
      const response = await api.get(`/programs/${selectedProgram}/export`, {
        responseType: 'blob'
      })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      const contentDisposition = response.headers['content-disposition'] || ''
      const fileNameMatch = contentDisposition.match(/filename="?(.*?)"?$/)
      link.setAttribute('download', fileNameMatch?.[1] || 'accepted-students.xlsx')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      notify('The export could not be downloaded. Please try again.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleProgramImage = async (event) => {
    const file = takeFile(event)
    if (!file || !selectedProgram) return
    const problem = validateFile(file, FILE_RULES.image)
    if (problem) {
      notify(problem, 'error')
      return
    }

    try {
      setUploadingImage(true)
      setUploadMessage('')

      const formData = new FormData()
      formData.append('file', file)
      const { data } = await api.post(`/programs/${selectedProgram}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })

      setUploadMessage(data.message || 'Image uploaded successfully.')
      queryClient.invalidateQueries(['program-details', selectedProgram])
      queryClient.invalidateQueries(['programs'])
    } catch (err) {
      notify(apiErrorText(err, 'The image could not be uploaded. Please try again.'), 'error')
    } finally {
      setUploadingImage(false)
    }
  }

  const createMutation = useMutation({
    mutationFn: (data) => api.post('/programs', data),
    onSuccess: () => { queryClient.invalidateQueries(['programs']); notify('Program created.') },
    onError: (e) => notify(apiErrorText(e, 'The program could not be created. Please check the fields and try again.'), 'error'),
  })

  if (selectedProgram && programDetails) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Box>
          <Button
            size="small"
            color="inherit"
            startIcon={<ArrowBackIcon />}
            onClick={() => setSelectedProgram(null)}
            sx={{ color: tokens.inkMuted, mb: 1, ml: -1 }}
          >
            All programs
          </Button>
          <PageHeader
            title={programDetails.program?.name}
            subtitle={`${programDetails.program?.hostUniversity}, ${programDetails.program?.destinationCountry}`}
          />
        </Box>
        <input
          type="file"
          accept={acceptFor(FILE_RULES.image)}
          ref={fileInputRef}
          style={{ display: 'none' }}
          onChange={handleProgramImage}
        />
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: -3 }}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={handleExport}
              loading={exporting}
            >
              Export to Excel
            </Button>
            <Button
              variant="outlined"
              startIcon={<EditIcon />}
              onClick={() => {
                if (programDetails?.program) {
                  setEditForm({
                    name: programDetails.program.name || '',
                    destinationCountry: programDetails.program.destinationCountry || '',
                    hostUniversity: programDetails.program.hostUniversity || '',
                    durationType: programDetails.program.durationType || 'ShortTerm',
                    quota: programDetails.program.quota || 0,
                    applicationDeadline: programDetails.program.applicationDeadline 
                      ? programDetails.program.applicationDeadline.split('T')[0]
                      : ''
                  });
                  setIsEditOpen(true);
                }
              }}
            >
              Edit details
            </Button>
            <Button
              variant="outlined"
              startIcon={<UploadFileIcon />}
              onClick={() => fileInputRef.current?.click()}
              loading={uploadingImage}
            >
              {programDetails.program?.imageUrl ? 'Replace cover image' : 'Upload cover image'}
            </Button>
          </Box>
        </Box>
        
        {uploadMessage && (
          <Alert severity="success">{uploadMessage}</Alert>
        )}
        
        {programDetails.program?.imageUrl && (
          <Card sx={{ overflow: 'hidden', maxWidth: 560 }}>
            <Box component="img"
              src={programDetails.program.imageUrl}
              alt="Program cover image"
              sx={{ display: 'block', width: '100%', aspectRatio: '16 / 9', objectFit: 'cover' }}
            />
          </Card>
        )}

        <Grid container spacing={2}>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label="Total quota"
              value={programDetails.program?.quota}
              accentColor="primary.main"
              icon={FormatListNumberedIcon}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label="Accepted students"
              value={programDetails.totalAccepted}
              accentColor="success.main"
              icon={PeopleAltIcon}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label="Slots remaining"
              value={Math.max(0, programDetails.program?.quota - programDetails.totalAccepted)}
              accentColor="warning.main"
              icon={EventAvailableIcon}
            />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard
              label="Duration type"
              value={programDetails.program?.durationType === 'LongTerm' ? 'Long term' : 'Short term'}
              accentColor="primary.main"
              icon={CalendarMonthIcon}
            />
          </Grid>
        </Grid>

        <ProgramTentativeGeofencing key={selectedProgram} programId={selectedProgram} />

        {/* Accepted students table */}
        <Card variant="outlined">
          <CardContent>
            <Typography variant="h3" component="h2" sx={{ fontSize: 15, mb: 2 }}>
              Accepted students ({programDetails.totalAccepted})
            </Typography>
            {programDetails.students?.length === 0 ? (
              <EmptyState compact title="No students accepted yet" description="Students appear here once their application is approved." />
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" sx={{ minWidth: 1100 }}>
                  <TableHead>
                    <TableRow>
                      {['Name', 'Email', 'Matric number', 'Faculty', 'Programme of study', 'Phone', 'Passport number', 'Passport expiry', 'Visa expiry', 'Advisor'].map(h => (
                        <TableCell key={h} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>
                      ))}
                      <TableCell sx={{ width: 50 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {programDetails.students.map(s => (
                      <StudentRow key={s.applicationId} student={s} />
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>

        <Dialog open={isEditOpen} onClose={() => setIsEditOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Edit program details</DialogTitle>
          <DialogContent>
            <TextField fullWidth size="small" label="Program name" sx={{ mb: 2, mt: 1 }}
              value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
            <TextField fullWidth size="small" label="Destination country" sx={{ mb: 2 }}
              value={editForm.destinationCountry} onChange={e => setEditForm({ ...editForm, destinationCountry: e.target.value })} />
            <TextField fullWidth size="small" label="Host university" sx={{ mb: 2 }}
              value={editForm.hostUniversity} onChange={e => setEditForm({ ...editForm, hostUniversity: e.target.value })} />
            <TextField fullWidth size="small" label="Quota" type="number" sx={{ mb: 2 }}
              value={editForm.quota} onChange={e => setEditForm({ ...editForm, quota: parseInt(e.target.value) || 0 })} />
            <TextField fullWidth size="small" label="Application deadline" type="date" sx={{ mb: 2 }}
              slotProps={{ inputLabel: { shrink: true } }}
              value={editForm.applicationDeadline} onChange={e => setEditForm({ ...editForm, applicationDeadline: e.target.value })} />
            <TextField fullWidth size="small" label="Duration type" select sx={{ mb: 1 }}
              value={editForm.durationType} onChange={e => setEditForm({ ...editForm, durationType: e.target.value })}>
              <MenuItem value="ShortTerm">Short term</MenuItem>
              <MenuItem value="LongTerm">Long term</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" color="inherit" onClick={() => setIsEditOpen(false)}>Cancel</Button>
            <Button variant="contained" onClick={() => updateMutation.mutate(editForm)} loading={updateMutation.isPending}>
              Save changes
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    )
  }

  return (
    <>
      <PageHeader title="Programs" subtitle="Create programs and manage the students accepted to each one." />

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 4 }}>
          <Card component="section" aria-labelledby="create-program-heading">
            <CardContent>
              <Typography id="create-program-heading" variant="h3" component="h2" sx={{ fontSize: 15, mb: 2 }}>New program</Typography>
              <TextField fullWidth size="small" label="Program name" sx={{ mb: 2 }}
                value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              <TextField fullWidth size="small" label="Destination country" sx={{ mb: 2 }}
                value={form.destinationCountry} onChange={e => setForm({ ...form, destinationCountry: e.target.value })} />
              <TextField fullWidth size="small" label="Host university" sx={{ mb: 2 }}
                value={form.hostUniversity} onChange={e => setForm({ ...form, hostUniversity: e.target.value })} />
              <TextField fullWidth size="small" label="Quota" type="number" sx={{ mb: 2 }}
                value={form.quota} onChange={e => setForm({ ...form, quota: e.target.value })} />
              <TextField fullWidth size="small" label="Application deadline" type="date" sx={{ mb: 2 }}
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.applicationDeadline} onChange={e => setForm({ ...form, applicationDeadline: e.target.value })} />
              <TextField fullWidth size="small" label="Duration type" select sx={{ mb: 3 }}
                value={form.durationType} onChange={e => setForm({ ...form, durationType: e.target.value })}>
                <MenuItem value="ShortTerm">Short term</MenuItem>
                <MenuItem value="LongTerm">Long term</MenuItem>
              </TextField>
              <Button fullWidth variant="contained"
                startIcon={<AddIcon />}
                onClick={() => createMutation.mutate(form)}
                loading={createMutation.isPending}>
                Create program
              </Button>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <Typography variant="h3" component="h2" sx={{ fontSize: 15, mb: 2 }}>Published programs ({programs.length})</Typography>
          {programs.length === 0 && (
            <EmptyState compact title="No programs yet" description="Programs you create appear here and on the student Programs page." />
          )}
          <Stack spacing={1.5}>
            {programs.map(p => (
              <Card key={p.id} sx={{ '&:hover': { borderColor: tokens.lineStrong } }}>
                <CardActionArea onClick={() => setSelectedProgram(p.id)} aria-label={`Open ${p.name}`}>
                  <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{p.name}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                        {p.hostUniversity}, {p.destinationCountry}
                      </Typography>
                      <Typography variant="caption" component="p" sx={{ mt: 0.75 }}>
                        {p.quota} places. Applications close {formatDate(p.applicationDeadline)}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                      <Chip
                        label={p.durationType === 'LongTerm' ? 'Long term' : 'Short term'}
                        size="small"
                        variant="outlined"
                      />
                      <ChevronRightIcon aria-hidden sx={{ color: tokens.inkSubtle }} />
                    </Box>
                  </CardContent>
                </CardActionArea>
              </Card>
            ))}
          </Stack>
        </Grid>
      </Grid>
    </>
  )
}
