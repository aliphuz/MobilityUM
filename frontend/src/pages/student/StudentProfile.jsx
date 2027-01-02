import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/axios'
import PageHeader from '../../components/PageHeader'
import DocumentCard from '../../components/profile/DocumentCard'
import PassportDetailsForm from '../../components/profile/PassportDetailsForm'
import VisaDetailsForm from '../../components/profile/VisaDetailsForm'
import TranscriptDetailsForm from '../../components/profile/TranscriptDetailsForm'
import { PageSkeleton } from '../../components/Skeletons'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import { apiErrorText } from '../../utils/apiError'
import { FILE_RULES, acceptFor, takeFile, validateFile } from '../../utils/files'
import { isPassportReady, isVisaReady } from '../../utils/travelDocuments'
import {
  Avatar, Box, Button, Card, CardContent,
  Grid, IconButton,
  Paper, TextField, Typography, Alert,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow
} from '@mui/material'
import CameraAltIcon from '@mui/icons-material/CameraAlt'
import EditIcon from '@mui/icons-material/Edit'
import SaveIcon from '@mui/icons-material/Save'
import CancelIcon from '@mui/icons-material/Cancel'
import BadgeIcon from '@mui/icons-material/Badge'
import ArticleIcon from '@mui/icons-material/Article'
import FlightIcon from '@mui/icons-material/Flight'

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000
const SEX_LABELS = { M: 'Male', F: 'Female', X: 'Unspecified' }

const formatDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

function SectionTitle({ children, icon: Icon }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
      {Icon && <Icon aria-hidden sx={{ fontSize: 20, color: tokens.inkMuted }} />}
      <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>{children}</Typography>
    </Box>
  )
}

/** Read-only details of a document, with an edit action. */
function DetailsCard({ title, rows, onEdit, children }) {
  return (
    <Card component="section" aria-label={title} sx={{ mt: 3, p: { xs: 2, sm: 3 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, gap: 1 }}>
        <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>{title}</Typography>
        <Button variant="outlined" color="inherit" size="small" startIcon={<EditIcon />} onClick={onEdit}>Edit</Button>
      </Box>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableBody>
            {rows.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell component="th" scope="row" sx={{ color: tokens.inkMuted, width: { xs: 130, sm: 220 } }}>{label}</TableCell>
                <TableCell>{value ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {children}
    </Card>
  )
}

function ReviewNotice({ children, onReview }) {
  return (
    <Alert severity="warning" sx={{ mt: 3 }} action={<Button color="inherit" size="small" onClick={onReview}>Complete details</Button>}>
      {children}
    </Alert>
  )
}

export default function StudentProfile() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const notify = useNotify()

  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get('/profile').then(r => r.data),
  })

  const [editMode, setEditMode] = useState(false)
  const [profilePhotoFile, setProfilePhotoFile] = useState(null)
  const [infoForm, setInfoForm] = useState({
    matricNumber: '', phoneNumber: '', faculty: '', programme: '', currentYear: '', advisorEmail: ''
  })
  // Per document: 'open' or 'closed' once the student chooses; undefined opens the form only when details are missing.
  const [forms, setForms] = useState({})
  // Changes after each upload, so a form always restarts from the newly read details.
  const [uploadCounts, setUploadCounts] = useState({})
  const [sixMonthsFromNow] = useState(() => new Date(Date.now() + SIX_MONTHS_MS))

  // Copy the loaded profile into the form, but never over changes the student is still making.
  const [syncedProfile, setSyncedProfile] = useState(null)
  if (profile && profile !== syncedProfile && !editMode) {
    setSyncedProfile(profile)
    setInfoForm({
      matricNumber: profile.matricNumber || '',
      phoneNumber: profile.phoneNumber || '',
      faculty: profile.faculty || '',
      programme: profile.programme || '',
      currentYear: profile.currentYear || '',
      advisorEmail: profile.advisorEmail || ''
    })
  }

  const refreshProfile = () => queryClient.invalidateQueries({ queryKey: ['profile'] })
  const setForm = (name, state) => setForms((current) => ({ ...current, [name]: state }))

  const updateProfileMutation = useMutation({
    mutationFn: () => api.put('/profile', Object.fromEntries(
      Object.entries(infoForm).map(([key, value]) => [key, value.trim() || null]),
    )),
    onSuccess: async () => {
      await refreshProfile()
      setEditMode(false)
      notify('Profile saved.')
    },
    onError: (err) => notify(apiErrorText(err, 'Your profile could not be saved. Please try again.'), 'error'),
  })

  const uploadProfilePhotoMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('file', profilePhotoFile)
      return api.post('/profile/photo', fd)
    },
    onSuccess: () => {
      refreshProfile()
      setProfilePhotoFile(null)
      notify('Profile photo updated.')
    },
    onError: (err) => notify(apiErrorText(err, 'The photo could not be uploaded. Please try again.'), 'error'),
  })

  const handlePhotoSelect = (event) => {
    const file = takeFile(event)
    if (!file) return
    const problem = validateFile(file, FILE_RULES.image)
    if (problem) notify(problem, 'error')
    setProfilePhotoFile(problem ? null : file)
  }

  const uploadDocument = (name, title) => async (file) => {
    const fd = new FormData()
    fd.append('file', file)
    try {
      await api.post(`/profile/${name}`, fd)
    } catch (err) {
      throw new Error(apiErrorText(err, `The ${name} could not be uploaded. Please try again.`), { cause: err })
    }
    await refreshProfile()
    setForm(name, 'open')
    setUploadCounts((current) => ({ ...current, [name]: (current[name] ?? 0) + 1 }))
    notify(`${title} uploaded. Please confirm the details below.`)
  }

  if (isLoading) return <PageSkeleton blocks={2} />
  if (isError || !profile) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Try again</Button>}>
        Your profile could not be loaded.
      </Alert>
    )
  }

  const needs = {
    passport: profile.passportUploaded && !isPassportReady(profile),
    visa: profile.visaUploaded && !isVisaReady(profile),
    transcript: profile.transcriptUploaded && !profile.transcriptOcrConfirmed,
  }
  const isOpen = (name) => (forms[name] ? forms[name] === 'open' : needs[name])
  const formProps = (name, title) => ({
    profile,
    scrollIntoView: forms[name] === 'open',
    onCancel: () => setForm(name, 'closed'),
    onSaved: async () => {
      await refreshProfile()
      setForm(name, undefined)
      notify(`${title} details saved.`)
    },
  })
  const passport = profile.passportOcrData ?? {}
  const transcript = profile.transcriptOcrData ?? {}
  const expiresSoon = (date) => Boolean(date) && new Date(date) < sixMonthsFromNow

  return (
    <>
      <PageHeader
        title="My profile"
        subtitle="Your details and documents are used for every application you submit."
      />

      <Box sx={{ maxWidth: 960 }}>
        {!profile.advisorEmail && (
          <Alert severity="warning" sx={{ mb: 3 }}>
            Please add your academic advisor’s email address under Student information. Long-term applications require their review.
          </Alert>
        )}

        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Grid container spacing={3} sx={{ alignItems: 'center' }}>
              <Grid size="auto">
                <Box sx={{ position: 'relative', width: 96, height: 96 }}>
                  <Avatar
                    src={profile?.profilePhotoUrl || undefined}
                    alt={user?.name || 'Student'}
                    sx={{ width: 96, height: 96, fontSize: 30, fontWeight: 600, bgcolor: 'background.default', color: 'text.primary', border: `1px solid ${tokens.line}` }}
                  >
                    {(user?.name || 'S').charAt(0).toUpperCase()} 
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
                      accept={acceptFor(FILE_RULES.image)}
                      onChange={handlePhotoSelect}
                    />
                  </IconButton>
                </Box>
              </Grid>
              <Grid size="grow" sx={{ minWidth: 220 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 2 }}>
                  <Box>
                    <Typography variant="h3" component="p" sx={{ fontSize: 18 }}>{user?.name}</Typography>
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
                  Advisor: {profile?.advisorEmail || 'Not provided'}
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

        <Card sx={{ mb: 3 }} data-tour="student-information">
          <CardContent>
            <SectionTitle icon={BadgeIcon}>Student information</SectionTitle>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="Matric number"
                  value={infoForm.matricNumber}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, matricNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="Phone number"
                  value={infoForm.phoneNumber}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, phoneNumber: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="Faculty"
                  value={infoForm.faculty}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, faculty: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="Programme"
                  value={infoForm.programme}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, programme: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  label="Current year"
                  value={infoForm.currentYear}
                  disabled={!editMode}
                  onChange={e => setInfoForm(f => ({ ...f, currentYear: e.target.value }))}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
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
                  onClick={() => { setEditMode(false); setSyncedProfile(null) }}
                >
                  Cancel
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>

        <Typography variant="h2" sx={{ fontSize: 18, mb: 0.5 }}>Documents</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          A passport or visa is required to apply. It must remain valid for at least 6 months after the program deadline.
          Each file is checked automatically when it is uploaded.
        </Typography>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <DocumentCard
              title="Passport" icon={FlightIcon} tourId="passport"
              hint="The photo page, including the two lines of text at the bottom."
              uploaded={profile.passportUploaded} needsReview={needs.passport}
              expiry={profile.passportExpiry} expiresSoon={expiresSoon(profile.passportExpiry)}
              fileUrl={profile.passportBlobUrl} onUpload={uploadDocument('passport', 'Passport')}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <DocumentCard
              title="Visa" icon={FlightIcon}
              hint="Your visa or entry permit, if the destination requires one."
              uploaded={profile.visaUploaded} needsReview={needs.visa}
              expiry={profile.visaExpiry} expiresSoon={expiresSoon(profile.visaExpiry)}
              fileUrl={profile.visaBlobUrl} onUpload={uploadDocument('visa', 'Visa')}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <DocumentCard
              title="Transcript" icon={ArticleIcon}
              hint="Your latest official transcript or examination results."
              uploaded={profile.transcriptUploaded} needsReview={needs.transcript}
              fileUrl={profile.transcriptBlobUrl} onUpload={uploadDocument('transcript', 'Transcript')}
            />
          </Grid>
        </Grid>

        {isOpen('passport') ? (
          <PassportDetailsForm key={uploadCounts.passport ?? 0} {...formProps('passport', 'Passport')} />
        ) : needs.passport ? (
          <ReviewNotice onReview={() => setForm('passport', 'open')}>Your passport details are incomplete. Applications cannot be submitted until they are saved.</ReviewNotice>
        ) : profile.passportUploaded && (
          <DetailsCard
            title="Passport details"
            onEdit={() => setForm('passport', 'open')}
            rows={[
              ['First name', passport.firstName],
              ['Last name', passport.lastName],
              ['Passport number', profile.passportNumber],
              ['Date of birth', formatDate(passport.dateOfBirth)],
              ['Expiry date', formatDate(profile.passportExpiry)],
              ['Nationality', profile.passportNationality],
              ['Sex', SEX_LABELS[passport.sex]],
            ]}
          />
        )}

        {isOpen('visa') ? (
          <VisaDetailsForm key={uploadCounts.visa ?? 0} {...formProps('visa', 'Visa')} />
        ) : needs.visa ? (
          <ReviewNotice onReview={() => setForm('visa', 'open')}>Your visa details are incomplete.</ReviewNotice>
        ) : profile.visaUploaded && (
          <DetailsCard
            title="Visa details"
            onEdit={() => setForm('visa', 'open')}
            rows={[['Visa type', profile.visaType], ['Expiry date', formatDate(profile.visaExpiry)]]}
          />
        )}

        {isOpen('transcript') ? (
          <TranscriptDetailsForm key={uploadCounts.transcript ?? 0} studentName={user?.name} {...formProps('transcript', 'Transcript')} />
        ) : needs.transcript ? (
          <ReviewNotice onReview={() => setForm('transcript', 'open')}>Your transcript details have not been confirmed.</ReviewNotice>
        ) : profile.transcriptUploaded && (
          <DetailsCard
            title="Transcript details"
            onEdit={() => setForm('transcript', 'open')}
            rows={[
              ['Student name', transcript.studentName],
              ['Matric number', transcript.matricNumber],
              ['CGPA', transcript.cgpa],
            ]}
          >
            <Typography variant="body2" sx={{ fontWeight: 500, mt: 3, mb: 1 }}>Semesters</Typography>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Year</TableCell>
                    <TableCell>Semester</TableCell>
                    <TableCell>GPA</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(transcript.semesters ?? []).map((semester, index) => (
                    <TableRow key={index}>
                      <TableCell>{semester.year}</TableCell>
                      <TableCell>{semester.semester}</TableCell>
                      <TableCell>{semester.gpa}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </DetailsCard>
        )}
      </Box>
    </>
  )
}
