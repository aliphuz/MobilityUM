import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/axios'
import PageHeader from '../../components/PageHeader'
import { PageSkeleton } from '../../components/Skeletons'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import {
  Avatar, Box, Button, Card, CardContent, Chip,
  Grid, IconButton,
  Paper, Stack, TextField, Typography, Alert, Link,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow
} from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import CameraAltIcon from '@mui/icons-material/CameraAlt'
import EditIcon from '@mui/icons-material/Edit'
import SaveIcon from '@mui/icons-material/Save'
import CancelIcon from '@mui/icons-material/Cancel'
import BadgeIcon from '@mui/icons-material/Badge'
import ArticleIcon from '@mui/icons-material/Article'
import FlightIcon from '@mui/icons-material/Flight'
import DeleteIcon from '@mui/icons-material/Delete'
import AddIcon from '@mui/icons-material/Add'

const formatDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const apiErrorText = (err, fallback) => {
  const data = err?.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.message) return data.message
  return fallback
}

function SectionTitle({ children, icon: Icon }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
      {Icon && <Icon aria-hidden sx={{ fontSize: 20, color: tokens.inkMuted }} />}
      <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>{children}</Typography>
    </Box>
  )
}

function DocStatus({ uploaded }) {
  return (
    <Chip size="small" variant="outlined" color={uploaded ? 'success' : 'default'} label={uploaded ? 'Uploaded' : 'Not uploaded'} />
  )
}

/** Label/value rows for confirmed document details. */
function DetailRows({ rows }) {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableBody>
          {rows.map(([label, value]) => (
            <TableRow key={label}>
              <TableCell component="th" scope="row" sx={{ color: tokens.inkMuted, width: { xs: 130, sm: 220 } }}>{label}</TableCell>
              <TableCell>{value || '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default function StudentProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const notify = useNotify()

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get('/profile').then(r => r.data),
  })

  const [editMode, setEditMode] = useState(false)
  const [profilePhotoFile, setProfilePhotoFile] = useState(null)
  const [infoForm, setInfoForm] = useState({
    matricNumber: '', phoneNumber: '', faculty: '', programme: '', currentYear: '', advisorEmail: ''
  })
  const [, setPassportForm] = useState({ passportNumber: '', passportNationality: '', passportExpiry: '' })
  const [visaForm, setVisaForm] = useState({ visaType: '', visaExpiry: '' })
  const [passportFile, setPassportFile] = useState(null)
  const [visaFile, setVisaFile] = useState(null)
  const [transcriptFile, setTranscriptFile] = useState(null)
  
  const [passportOcrDraft, setPassportOcrDraft] = useState(null)
  const [transcriptOcrDraft, setTranscriptOcrDraft] = useState(null)

  // Copy the loaded profile into the form state whenever a new profile arrives.
  const [syncedProfile, setSyncedProfile] = useState(null)
  if (profile && profile !== syncedProfile) {
    setSyncedProfile(profile)
    setInfoForm({
      matricNumber: profile.matricNumber || '',
      phoneNumber: profile.phoneNumber || '',
      faculty: profile.faculty || '',
      programme: profile.programme || '',
      currentYear: profile.currentYear || '',
      advisorEmail: profile.advisorEmail || ''
    })

    setPassportForm({
      passportNumber: profile.passportNumber || '',
      passportNationality: profile.passportNationality || '',
      passportExpiry: profile.passportExpiry ? profile.passportExpiry.split('T')[0] : ''
    })

    setVisaForm({
      visaType: profile.visaType || '',
      visaExpiry: profile.visaExpiry ? profile.visaExpiry.split('T')[0] : ''
    })
  }

  const showMessage = (type, text) => notify(text, type)

  const updateProfileMutation = useMutation({
    mutationFn: () => api.put('/profile', {
      matricNumber: infoForm.matricNumber || null,
      phoneNumber: infoForm.phoneNumber || null,
      faculty: infoForm.faculty || null,
      programme: infoForm.programme || null,
      currentYear: infoForm.currentYear || null,
      advisorEmail: infoForm.advisorEmail || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      setEditMode(false)
      showMessage('success', 'Profile saved.')
    },
    onError: (err) => showMessage('error', apiErrorText(err, 'Your profile wasn’t saved. Try again.')),
  })

  const uploadProfilePhotoMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', profilePhotoFile)
      return api.post('/profile/photo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      setProfilePhotoFile(null)
      showMessage('success', 'Profile photo uploaded.')
    },
    onError: () => showMessage('error', 'The photo didn’t upload. Try a JPG or PNG.'),
  })

  const uploadPassportMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', passportFile)
      return api.post('/profile/passport', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries(['profile'])
      setPassportFile(null)
      showMessage('success', 'Passport uploaded. Check the details we read from it below.')
      
      const ext = res.data?.ocrData || {}
      setPassportOcrDraft({
        passportNumber: ext.documentNumber ?? '',
        passportNationality: ext.countryRegion ?? '',
        passportExpiry: ext.expiryDate ? ext.expiryDate.split('T')[0] : '',
        firstName: ext.firstName ?? '',
        lastName: ext.lastName ?? '',
        dateOfBirth: ext.dateOfBirth ? ext.dateOfBirth.split('T')[0] : '',
        sex: ext.sex ?? '',
      })
    },
    onError: () => showMessage('error', 'The passport didn’t upload. Use a clear image or PDF and try again.'),
  })

  const confirmPassportMutation = useMutation({
    mutationFn: (draft) => api.put('/profile/passport', {
      passportNumber: draft.passportNumber || null,
      passportNationality: draft.passportNationality || null,
      passportExpiry: draft.passportExpiry || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      setPassportOcrDraft(null)
      showMessage('success', 'Passport details saved.')
    },
    onError: () => showMessage('error', 'Passport details weren’t saved. Try again.'),
  })

  const uploadVisaMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', visaFile)
      return api.post('/profile/visa', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      setVisaFile(null)
      showMessage('success', 'Visa uploaded.')
    },
    onError: () => showMessage('error', 'The visa didn’t upload. Use a clear image or PDF and try again.'),
  })

  // Not wired to the UI yet; kept for the visa details form.
  // eslint-disable-next-line no-unused-vars
  const updateVisaMutation = useMutation({
    mutationFn: () => api.put('/profile/visa', {
      visaType: visaForm.visaType || null,
      visaExpiry: visaForm.visaExpiry || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      showMessage('success', 'Visa details saved.')
    },
    onError: () => showMessage('error', 'Visa details weren’t saved. Try again.'),
  })

  const uploadTranscriptMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', transcriptFile)
      return api.post('/profile/transcript', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries(['profile'])
      setTranscriptFile(null)
      showMessage('success', 'Transcript uploaded. Check the details we read from it below.')
      if (res.data?.ocrData) {
        const ext = res.data.ocrData
        setTranscriptOcrDraft({
          studentName: ext.studentName ?? '',
          matricNumber: ext.matricNumber ?? '',
          cgpa: ext.cgpa ?? '',
          semesters: ext.semesters ?? []
        })
      }
    },
    onError: () => showMessage('error', 'The transcript didn’t upload. Use a clear image or PDF and try again.'),
  })

  const confirmTranscriptMutation = useMutation({
    mutationFn: (draft) => api.put('/profile/transcript', draft),
    onSuccess: () => {
      queryClient.invalidateQueries(['profile'])
      setTranscriptOcrDraft(null)
      showMessage('success', 'Transcript details saved.')
    },
    onError: () => showMessage('error', 'Transcript details weren’t saved. Try again.'),
  })

  const [sixMonthsFromNow] = useState(() => new Date(Date.now() + 6 * 30 * 24 * 60 * 60 * 1000))

  if (isLoading) return <PageSkeleton blocks={2} />

  return (
    <>
      <PageHeader
        title="My profile"
        subtitle="Upload your documents once. Every application you make uses them."
      />

      <Box sx={{ maxWidth: 960 }}>
        {!profile?.advisorEmail && (
          <Alert severity="warning" sx={{ mb: 3 }}>
            Add your academic advisor’s email under Student information so they can review your applications.
          </Alert>
        )}

        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Grid container spacing={3} sx={{ alignItems: 'center' }}>
              <Grid size="auto">
                <Box sx={{ position: 'relative', width: 96, height: 96 }}>
                  <Avatar
                    src={profile?.profilePhotoUrl || undefined}
                    alt={profile?.fullName || "Student Profile"}
                    sx={{ width: 96, height: 96, fontSize: 30, fontWeight: 600, bgcolor: 'background.default', color: 'text.primary', border: `1px solid ${tokens.line}` }}
                  >
                    {profile?.fullName ? profile.fullName.charAt(0).toUpperCase() : "S"} 
                  </Avatar>
                  <IconButton
                    component="label"
                    size="small"
                    aria-label="Choose a new profile photo"
                    sx={{ position: 'absolute', right: -4, bottom: -4, bgcolor: 'background.paper', border: `1px solid ${tokens.line}`, '&:hover': { bgcolor: 'background.default' } }}
                  >
                    <CameraAltIcon fontSize="small" />
                    <input
                      hidden
                      type="file"
                      accept="image/*"
                      onChange={e => setProfilePhotoFile(e.target.files?.[0] || null)}
                    />
                  </IconButton>
                </Box>
              </Grid>
              <Grid size="grow" sx={{ minWidth: 220 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
                  <Box>
                    <Typography variant="h3" component="p" sx={{ fontSize: 18 }}>{profile?.fullName}</Typography>
                    <Typography variant="body2" color="text.secondary">{user?.email}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      variant="outlined"
                      startIcon={<EditIcon />}
                      onClick={() => setEditMode(true)}
                    >
                      Edit profile
                    </Button>
                  </Box>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Advisor: {profile?.advisorEmail || 'not added yet'}
                  {profile?.advisorEmail && ` (${(profile?.advisorStatus || 'Pending').toLowerCase()})`}
                </Typography>
              </Grid>
            </Grid>

            {profilePhotoFile && (
              <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{profilePhotoFile.name}</Typography>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => uploadProfilePhotoMutation.mutate()}
                  loading={uploadProfilePhotoMutation.isPending}
                >
                  Upload photo
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>

        <Card sx={{ mb: 3 }}>
          <CardContent>
            <SectionTitle icon={BadgeIcon}>Student information</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Matric number"
                  value={infoForm.matricNumber}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, matricNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Phone number"
                  value={infoForm.phoneNumber}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, phoneNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Faculty"
                  value={infoForm.faculty}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, faculty: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Programme"
                  value={infoForm.programme}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, programme: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Current year"
                  value={infoForm.currentYear}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, currentYear: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Academic advisor email"
                  type="email"
                  value={infoForm.advisorEmail}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, advisorEmail: e.target.value }))}
                  helperText="Your advisor reviews long-term applications before TDHEP."
                />
              </Grid>
            </Grid>
            {editMode && (
              <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button
                  variant="contained"
                  startIcon={<SaveIcon />}
                  onClick={() => updateProfileMutation.mutate()}
                  loading={updateProfileMutation.isPending}
                >
                  Save changes
                </Button>
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={<CancelIcon />}
                  onClick={() => setEditMode(false)}
                >
                  Cancel
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>

        <Typography variant="h2" sx={{ fontSize: 18, mb: 0.5 }}>Documents</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          You need a valid passport or visa to apply. It must stay valid for 6 months after the program deadline.
        </Typography>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <SectionTitle icon={FlightIcon}>Passport</SectionTitle>
                 <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
<DocStatus uploaded={profile?.passportUploaded} />
                  {profile?.passportExpiry && (
                    <Typography variant="caption" color={new Date(profile.passportExpiry) < sixMonthsFromNow ? 'warning.main' : 'text.secondary'}>
                      Expires {formatDate(profile.passportExpiry)}
                    </Typography>
                  )}
                </Stack>
                {profile?.passportExpiry && new Date(profile.passportExpiry) < sixMonthsFromNow && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    Expires within 6 months. Renew it before you apply.
                  </Alert>
                )}
                <Box sx={{ mb: 2 }}>
                  <Button variant="outlined" color="inherit" component="label" startIcon={<UploadFileIcon />} fullWidth sx={{ mb: 1 }}>
                    {passportFile ? 'Choose a different file' : profile?.passportUploaded ? 'Choose new passport file' : 'Choose passport file'}
                    <input
                      type="file"
                      hidden
                      accept="image/*,.pdf"
                      onChange={e => setPassportFile(e.target.files?.[0] || null)}
                    />
                  </Button>
                  {passportFile && <Typography variant="caption" color="text.secondary" display="block" sx={{ wordBreak: 'break-all' }}>{passportFile.name}</Typography>}
                </Box>
                <Stack spacing={1}>
                  <Button
                    variant="contained"
                    disabled={!passportFile}
                    loading={uploadPassportMutation.isPending}
                    onClick={() => uploadPassportMutation.mutate()}
                  >
                    Upload and read passport
                  </Button>
                </Stack>
                {profile?.passportBlobUrl && (
                  <Link href={profile.passportBlobUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-block', mt: 2 }}>
                    Open current file
                  </Link>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <SectionTitle icon={FlightIcon}>Visa</SectionTitle>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
<DocStatus uploaded={profile?.visaUploaded} />
                  {profile?.visaExpiry && (
                    <Typography variant="caption" color={new Date(profile.visaExpiry) < sixMonthsFromNow ? 'warning.main' : 'text.secondary'}>
                      Expires {formatDate(profile.visaExpiry)}
                    </Typography>
                  )}
                </Stack>
                {profile?.visaExpiry && new Date(profile.visaExpiry) < sixMonthsFromNow && (
                  <Alert severity="warning" sx={{ mb: 2 }}>
                    Expires within 6 months. Renew it before you apply.
                  </Alert>
                )}
                <Box sx={{ mb: 2 }}>
                  <Button variant="outlined" color="inherit" component="label" startIcon={<UploadFileIcon />} fullWidth sx={{ mb: 1 }}>
                    {visaFile ? 'Choose a different file' : profile?.visaUploaded ? 'Choose new visa file' : 'Choose visa file'}
                    <input
                      type="file"
                      hidden
                      accept="image/*,.pdf"
                      onChange={e => setVisaFile(e.target.files?.[0] || null)}
                    />
                  </Button>
                  {visaFile && <Typography variant="caption" color="text.secondary" display="block" sx={{ wordBreak: 'break-all' }}>{visaFile.name}</Typography>}
                </Box>
                <Stack spacing={1}>
                  <Button
                    variant="contained"
                    disabled={!visaFile}
                    loading={uploadVisaMutation.isPending}
                    onClick={() => uploadVisaMutation.mutate()}
                  >
                    Upload visa
                  </Button>
                </Stack>
                {profile?.visaBlobUrl && (
                  <Link href={profile.visaBlobUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-block', mt: 2 }}>
                    Open current file
                  </Link>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <SectionTitle icon={ArticleIcon}>Transcript</SectionTitle>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
<DocStatus uploaded={profile?.transcriptUploaded} />
                </Stack>
                <Box sx={{ mb: 2 }}>
                  <Button variant="outlined" color="inherit" component="label" startIcon={<UploadFileIcon />} fullWidth sx={{ mb: 1 }}>
                    {transcriptFile ? 'Choose a different file' : profile?.transcriptUploaded ? 'Choose new transcript file' : 'Choose transcript file'}
                    <input
                      type="file"
                      hidden
                      accept="image/*,.pdf"
                      onChange={e => setTranscriptFile(e.target.files?.[0] || null)}
                    />
                  </Button>
                  {transcriptFile && <Typography variant="caption" color="text.secondary" display="block" sx={{ wordBreak: 'break-all' }}>{transcriptFile.name}</Typography>}
                </Box>
                <Button
                  variant="contained"
                  disabled={!transcriptFile}
                  loading={uploadTranscriptMutation.isPending}
                  onClick={() => uploadTranscriptMutation.mutate()}
                  fullWidth
                >
                  Upload and read transcript
                </Button>
                {profile?.transcriptBlobUrl && (
                  <Link href={profile.transcriptBlobUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-block', mt: 2 }}>
                    Open current file
                  </Link>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Passport OCR Edit Form */}
        {passportOcrDraft && (
          <Card component="section" sx={{ mt: 3, p: { xs: 2, sm: 3 }, borderColor: 'primary.main' }}>
            <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Check your passport details</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 2.5 }}>
              We read these from your upload. Correct anything that’s wrong, then save.
            </Typography>
            <Grid container spacing={2} mb={3}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="First name"
                  value={passportOcrDraft.firstName}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, firstName: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Last name"
                  value={passportOcrDraft.lastName}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, lastName: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Passport number"
                  value={passportOcrDraft.passportNumber}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, passportNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Date of birth"
                  type="date"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={passportOcrDraft.dateOfBirth}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Expiry date"
                  type="date"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={passportOcrDraft.passportExpiry}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, passportExpiry: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Nationality"
                  value={passportOcrDraft.passportNationality}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, passportNationality: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Sex"
                  value={passportOcrDraft.sex}
                  onChange={(e) => setPassportOcrDraft(prev => ({ ...prev, sex: e.target.value }))}
                />
              </Grid>
            </Grid>
            <Stack direction="row" spacing={2}>
              <Button
                variant="contained"
                color="primary"
                onClick={() => confirmPassportMutation.mutate(passportOcrDraft)}
                loading={confirmPassportMutation.isPending}
              >
                Save passport details
              </Button>
              <Button variant="outlined" color="inherit" onClick={() => setPassportOcrDraft(null)}>
                Cancel
              </Button>
            </Stack>
          </Card>
        )}

        {/* Read-Only Confirmed Passport details */}
        {profile?.passportOcrConfirmed && !passportOcrDraft && (
          <Card component="section" sx={{ mt: 3, p: { xs: 2, sm: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, gap: 1 }}>
              <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Passport details</Typography>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<EditIcon />}
                onClick={() => setPassportOcrDraft({
                  passportNumber: profile.passportNumber ?? '',
                  passportNationality: profile.passportNationality ?? '',
                  passportExpiry: profile.passportExpiry ? profile.passportExpiry.split('T')[0] : '',
                  firstName: profile.passportOcrData?.firstName ?? profile.fullName?.split(' ')[0] ?? '',
                  lastName: profile.passportOcrData?.lastName ?? profile.fullName?.split(' ').slice(1).join(' ') ?? '',
                  dateOfBirth: profile.passportOcrData?.dateOfBirth ? profile.passportOcrData.dateOfBirth.split('T')[0] : '',
                  sex: profile.passportOcrData?.sex ?? '',
                })}
              >
                Edit
              </Button>
            </Box>
            <DetailRows rows={[
              ['First name', profile.passportOcrData?.firstName || profile.fullName?.split(' ')[0]],
              ['Last name', profile.passportOcrData?.lastName || profile.fullName?.split(' ').slice(1).join(' ')],
              ['Passport number', profile.passportNumber],
              ['Date of birth', profile.passportOcrData?.dateOfBirth && formatDate(profile.passportOcrData.dateOfBirth)],
              ['Expiry date', profile.passportExpiry && formatDate(profile.passportExpiry)],
              ['Nationality', profile.passportNationality],
              ['Sex', profile.passportOcrData?.sex],
            ]} />
          </Card>
        )}

        {/* Transcript OCR Edit Form */}
        {transcriptOcrDraft && (
          <Card component="section" sx={{ mt: 3, p: { xs: 2, sm: 3 }, borderColor: 'primary.main' }}>
            <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Check your transcript details</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 2.5 }}>
              We read these from your upload. Correct anything that’s wrong, then save.
            </Typography>
            <Grid container spacing={2} mb={3}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Student name"
                  value={transcriptOcrDraft.studentName}
                  onChange={(e) => setTranscriptOcrDraft(prev => ({ ...prev, studentName: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Matric number"
                  value={transcriptOcrDraft.matricNumber}
                  onChange={(e) => setTranscriptOcrDraft(prev => ({ ...prev, matricNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="CGPA"
                  type="number"
                  slotProps={{ htmlInput: { step: 0.01, min: 0, max: 4 } }}
                  value={transcriptOcrDraft.cgpa}
                  onChange={(e) => setTranscriptOcrDraft(prev => ({ ...prev, cgpa: parseFloat(e.target.value) || 0 }))}
                />
              </Grid>
            </Grid>

            <Box sx={{ mb: 3 }}>
              <Typography variant="body2" sx={{ fontWeight: 500, mb: 1 }}>Semesters</Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" sx={{ minWidth: 480 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 48 }}>#</TableCell>
                      <TableCell>Year</TableCell>
                      <TableCell>Semester</TableCell>
                      <TableCell>GPA</TableCell>
                      <TableCell sx={{ width: 80 }} align="center">Remove</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {transcriptOcrDraft.semesters.map((sem, index) => (
                      <TableRow key={index}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            slotProps={{ htmlInput: { 'aria-label': `Semester ${index + 1} year` } }}
                            value={sem.year}
                            onChange={(e) => {
                              const newSems = [...transcriptOcrDraft.semesters];
                              newSems[index] = { ...newSems[index], year: e.target.value };
                              setTranscriptOcrDraft(prev => ({ ...prev, semesters: newSems }));
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            slotProps={{ htmlInput: { 'aria-label': `Semester ${index + 1} name` } }}
                            value={sem.semester}
                            onChange={(e) => {
                              const newSems = [...transcriptOcrDraft.semesters];
                              newSems[index] = { ...newSems[index], semester: e.target.value };
                              setTranscriptOcrDraft(prev => ({ ...prev, semesters: newSems }));
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            slotProps={{ htmlInput: { step: 0.01, min: 0, max: 4, 'aria-label': `Semester ${index + 1} GPA` } }}
                            value={sem.gpa}
                            onChange={(e) => {
                              const newSems = [...transcriptOcrDraft.semesters];
                              newSems[index] = { ...newSems[index], gpa: parseFloat(e.target.value) || 0 };
                              setTranscriptOcrDraft(prev => ({ ...prev, semesters: newSems }));
                            }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <IconButton
                            color="error"
                            size="small"
                            aria-label={`Remove semester ${index + 1}`}
                            onClick={() => {
                              const newSems = transcriptOcrDraft.semesters.filter((_, i) => i !== index);
                              setTranscriptOcrDraft(prev => ({ ...prev, semesters: newSems }));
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
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<AddIcon />}
                sx={{ mt: 1.5 }}
                onClick={() => setTranscriptOcrDraft(prev => ({
                  ...prev,
                  semesters: [...prev.semesters, { year: '', semester: '', gpa: '' }]
                }))}
              >
                Add semester
              </Button>
            </Box>

            <Stack direction="row" spacing={2}>
              <Button
                variant="contained"
                color="primary"
                onClick={() => confirmTranscriptMutation.mutate(transcriptOcrDraft)}
                loading={confirmTranscriptMutation.isPending}
              >
                Save transcript details
              </Button>
              <Button variant="outlined" color="inherit" onClick={() => setTranscriptOcrDraft(null)}>
                Cancel
              </Button>
            </Stack>
          </Card>
        )}

        {/* Read-Only Confirmed Transcript details */}
        {profile?.transcriptOcrConfirmed && !transcriptOcrDraft && (
          <Card component="section" sx={{ mt: 3, p: { xs: 2, sm: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, gap: 1 }}>
              <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Transcript details</Typography>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<EditIcon />}
                onClick={() => setTranscriptOcrDraft({
                  studentName: profile.transcriptOcrData?.studentName ?? '',
                  matricNumber: profile.transcriptOcrData?.matricNumber ?? '',
                  cgpa: profile.transcriptOcrData?.cgpa ?? '',
                  semesters: profile.transcriptOcrData?.semesters ?? []
                })}
              >
                Edit
              </Button>
            </Box>
            <DetailRows rows={[
              ['Student name', profile.transcriptOcrData?.studentName],
              ['Matric number', profile.transcriptOcrData?.matricNumber],
              ['CGPA', profile.transcriptOcrData?.cgpa],
            ]} />

            <Typography variant="body2" sx={{ fontWeight: 500, mt: 3, mb: 1 }}>Semesters</Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 48 }}>#</TableCell>
                    <TableCell>Year</TableCell>
                    <TableCell>Semester</TableCell>
                    <TableCell>GPA</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {profile.transcriptOcrData?.semesters?.map((sem, index) => (
                    <TableRow key={index}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell>{sem.year}</TableCell>
                      <TableCell>{sem.semester}</TableCell>
                      <TableCell>{sem.gpa}</TableCell>
                    </TableRow>
                  ))}
                  {(!profile.transcriptOcrData?.semesters || profile.transcriptOcrData.semesters.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">
                        <Typography variant="body2" color="text.secondary">No semesters were read from the transcript.</Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        )}
      </Box>
    </>
  )
}
