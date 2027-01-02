import { useState } from 'react'
import { Routes, Route, useNavigate, Link as RouterLink } from 'react-router-dom'
import PostApprovalHub from './PostApprovalHub'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Layout from '../../components/Layout'
import api from '../../api/axios'
import {
  Box, Typography, Card, CardContent, CardActions,
  Button, Grid, Alert, AlertTitle, TextField, MenuItem,
  Stepper, Step, StepLabel, Skeleton, Stack,
} from '@mui/material'
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined'
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined'
import SearchOffOutlinedIcon from '@mui/icons-material/SearchOffOutlined'
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import StudentProfile from './StudentProfile'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import StatusBadge from '../../components/StatusBadge'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import { apiErrorText } from '../../utils/apiError'
import { applicationStatusLabel, remarkText } from '../../utils/labels'
import { applicationBlocker } from '../../utils/travelDocuments'

export default function StudentDashboard() {
  return (
    <Layout>
      <Routes>
        <Route index element={<ProgramsPage />} />
        <Route path="programs" element={<ProgramsPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="applications/:applicationId/post-approval" element={<PostApprovalHub />} />
        <Route path="profile" element={<StudentProfile />} />
      </Routes>
    </Layout>
  )
}

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

const formatDateTime = (value) =>
  value
    ? new Date(value).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'

const durationLabel = (type) => (type === 'LongTerm' ? 'Long term' : 'Short term')

// On phones, an Alert's action button moves under the message instead of squeezing it.
const stackedActionSx = {
  flexWrap: { xs: 'wrap', sm: 'nowrap' },
  '& .MuiAlert-message': { flex: { xs: '1 1 0', sm: 'initial' } },
  '& .MuiAlert-action': {
    ml: { xs: 0, sm: 'auto' },
    pl: { xs: 4.5, sm: 2 },
    pt: { xs: 0, sm: 0.5 },
    width: { xs: '100%', sm: 'auto' },
  },
}

/* ----------------------------------------------------------------------------
 * Programs
 * ------------------------------------------------------------------------- */

function ProgramCover({ src, alt }) {
  const [failed, setFailed] = useState(false)
  return (
    <Box sx={{ aspectRatio: '16 / 9', bgcolor: tokens.canvas, borderBottom: `1px solid ${tokens.line}`, overflow: 'hidden' }}>
      {src && !failed ? (
        <Box
          component="img"
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <Box sx={{ height: '100%', display: 'grid', placeItems: 'center', color: tokens.inkSubtle }}>
          <SchoolOutlinedIcon aria-hidden sx={{ fontSize: 40 }} />
        </Box>
      )}
    </Box>
  )
}

// Applications stay open until the end of the deadline day.
const isClosed = (deadline) => Boolean(deadline) && new Date(deadline).getTime() + 24 * 60 * 60 * 1000 <= Date.now()

function ProgramCard({ program: p, onApply, applying, disabled, applied }) {
  const closed = isClosed(p.applicationDeadline)
  return (
    <Card component="article" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <ProgramCover src={p.imageUrl} alt="" />
      <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 1.5, pb: 2 }}>
        <Box>
          <Typography variant="h3" component="h2" sx={{ fontSize: 16, lineHeight: 1.35 }}>
            {p.name}
          </Typography>
          <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25 }}>
            {p.hostUniversity}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: tokens.inkMuted, fontSize: 14 }}>
          <LocationOnOutlinedIcon aria-hidden sx={{ fontSize: 17 }} />
          <span>{p.destinationCountry}</span>
          <Box component="span" aria-hidden sx={{ mx: 0.75, color: tokens.lineStrong }}>|</Box>
          <span>{durationLabel(p.durationType)}</span>
        </Box>

        <Box
          component="dl"
          sx={{
            m: 0,
            mt: 'auto',
            pt: 1.5,
            borderTop: `1px solid ${tokens.line}`,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 1,
            '& dt': { fontSize: 12.5, color: tokens.inkMuted },
            '& dd': { m: 0, fontSize: 14, fontWeight: 500, color: tokens.ink },
          }}
        >
          <div>
            <dt>Applications close</dt>
            <dd>{formatDate(p.applicationDeadline)}</dd>
          </div>
          <div>
            <dt>Places</dt>
            <dd>{p.quota}</dd>
          </div>
        </Box>
      </CardContent>
      <CardActions sx={{ flexDirection: 'column', gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
        {applied ? (
          <>
            <Button
              fullWidth
              variant="outlined"
              disabled
              startIcon={<CheckCircleIcon />}
              aria-label={`Applied to ${p.name}`}
              sx={{ '&.Mui-disabled': { color: 'success.main', borderColor: 'success.main', bgcolor: 'rgba(31, 122, 77, 0.06)' } }}
            >
              Applied
            </Button>
            <Button fullWidth size="small" component={RouterLink} to="/student/applications">View application status</Button>
          </>
        ) : (
          <Button
            fullWidth
            variant="contained"
            onClick={() => onApply(p.id)}
            loading={applying}
            disabled={disabled || closed}
            aria-label={closed ? `Applications closed for ${p.name}` : `Apply to ${p.name}`}
          >
            {closed ? 'Applications closed' : 'Apply'}
          </Button>
        )}
      </CardActions>
    </Card>
  )
}

function ProgramCardSkeleton() {
  return (
    <Card sx={{ height: '100%' }} aria-hidden>
      <Skeleton variant="rectangular" sx={{ aspectRatio: '16 / 9', height: 'auto' }} />
      <CardContent>
        <Skeleton width="80%" height={24} />
        <Skeleton width="55%" />
        <Skeleton width="40%" sx={{ mt: 1 }} />
        <Skeleton variant="rounded" height={36} sx={{ mt: 3 }} />
      </CardContent>
    </Card>
  )
}

function ProgramsPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const notify = useNotify()
  const [searchTerm, setSearchTerm] = useState('')
  const [durationTypeFilter, setDurationTypeFilter] = useState('All')
  const [destinationFilter, setDestinationFilter] = useState('All')

  const { data: programs = [], isLoading } = useQuery({
    queryKey: ['programs'],
    queryFn: () => api.get('/programs').then(r => r.data),
  })

  const { data: applications = [], isLoading: loadingApplications } = useQuery({
    queryKey: ['myapplications'],
    queryFn: () => api.get('/applications').then(r => r.data),
  })
  const appliedProgramIds = new Set(applications.map(a => a.programId))

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get('/profile').then(r => r.data),
  })

  const applyMutation = useMutation({
    mutationFn: (programId) => api.post('/applications', { programId }),
    onSuccess: () => {
      notify('Application submitted. You can track its progress under My applications.')
      // Returned so the button stays busy until the card can show "Applied".
      return queryClient.invalidateQueries({ queryKey: ['myapplications'] })
    },
    onError: (e) => notify(apiErrorText(e, 'Your application could not be submitted. Please try again.'), 'error'),
  })

  const destinations = ['All', ...new Set(programs.map(p => p.destinationCountry))]

  const filteredPrograms = programs.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.hostUniversity.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.destinationCountry.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = durationTypeFilter === 'All' || p.durationType === durationTypeFilter
    const matchesDest = destinationFilter === 'All' || p.destinationCountry === destinationFilter
    return matchesSearch && matchesType && matchesDest
  })

  const hasFilters = searchTerm !== '' || durationTypeFilter !== 'All' || destinationFilter !== 'All'
  const clearFilters = () => {
    setSearchTerm('')
    setDurationTypeFilter('All')
    setDestinationFilter('All')
  }

  const blocker = applicationBlocker(profile)

  return (
    <>
      <PageHeader title="Programs" subtitle="International mobility programs open for applications." />

      {blocker && (
        <Alert
          severity="warning"
          sx={{ mb: 2.5, ...stackedActionSx }}
          action={
            <Button color="inherit" size="small" onClick={() => navigate('/student/profile')} sx={{ whiteSpace: 'nowrap' }}>
              Update profile
            </Button>
          }
        >
          <AlertTitle>{blocker.title}</AlertTitle>
          {blocker.detail}
        </Alert>
      )}

      <Box
        role="search"
        data-tour="programs"
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '2fr 1fr 1fr' },
          gap: 1.5,
          mb: 1.5,
          '& > :first-of-type': { gridColumn: { sm: '1 / -1', md: 'auto' } },
        }}
      >
        <TextField
          fullWidth
          label="Search"
          placeholder="Program, university or country"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
        <TextField
          fullWidth
          select
          label="Duration"
          value={durationTypeFilter}
          onChange={e => setDurationTypeFilter(e.target.value)}
        >
          <MenuItem value="All">All durations</MenuItem>
          <MenuItem value="ShortTerm">Short term</MenuItem>
          <MenuItem value="LongTerm">Long term</MenuItem>
        </TextField>
        <TextField
          fullWidth
          select
          label="Destination"
          value={destinationFilter}
          onChange={e => setDestinationFilter(e.target.value)}
        >
          {destinations.map(d => (
            <MenuItem key={d} value={d}>{d === 'All' ? 'All destinations' : d}</MenuItem>
          ))}
        </TextField>
      </Box>

      <Typography variant="body2" aria-live="polite" sx={{ color: tokens.inkMuted, mb: 2 }}>
        {isLoading ? 'Loading programs…' : `${filteredPrograms.length} of ${programs.length} programs`}
      </Typography>

      {!isLoading && filteredPrograms.length === 0 && (
        <EmptyState
          icon={SearchOffOutlinedIcon}
          title={programs.length === 0 ? 'No programs are open right now' : 'No programs match these filters'}
          description={programs.length === 0 ? 'New programs appear here once TDHEP publishes them.' : 'Try a different search or clear the filters.'}
          action={hasFilters && <Button variant="outlined" onClick={clearFilters}>Clear filters</Button>}
        />
      )}

      <Grid container spacing={2.5}>
        {isLoading
          ? [0, 1, 2].map(i => (
            <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={i}><ProgramCardSkeleton /></Grid>
          ))
          : filteredPrograms.map(p => (
            <Grid size={{ xs: 12, sm: 6, lg: 4 }} key={p.id}>
              <ProgramCard
                program={p}
                onApply={(id) => applyMutation.mutate(id)}
                applying={applyMutation.isPending && applyMutation.variables === p.id}
                disabled={applyMutation.isPending || loadingApplications}
                applied={appliedProgramIds.has(p.id)}
              />
            </Grid>
          ))}
      </Grid>
    </>
  )
}

/* ----------------------------------------------------------------------------
 * Applications
 * ------------------------------------------------------------------------- */

function ApplicationsPage() {
  const navigate = useNavigate()
  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['myapplications'],
    queryFn: () => api.get('/applications').then(r => r.data),
  })

  const getStepperConfig = (app) => {
    const isLongTerm = app.durationType === 'LongTerm';
    if (isLongTerm) {
      const steps = ['Submitted', 'Advisor review', 'TDHEP review', app.status === 'Rejected' ? 'Rejected' : 'Approved'];
      let activeStep = 0;
      if (app.status === 'Pending_AcademicAdvisor') activeStep = 1;
      else if (app.status === 'Pending_TDHEP') activeStep = 2;
      else if (app.status === 'Approved') activeStep = 4;
      else if (app.status === 'Rejected') activeStep = 3;
      return { steps, activeStep };
    } else {
      const steps = ['Submitted', 'TDHEP review', app.status === 'Rejected' ? 'Rejected' : 'Approved'];
      let activeStep = 0;
      if (app.status === 'Pending_TDHEP') activeStep = 1;
      else if (app.status === 'Approved') activeStep = 3;
      else if (app.status === 'Rejected') activeStep = 2;
      return { steps, activeStep };
    }
  }

  const subtitle = isLoading
    ? 'Loading your applications…'
    : `${applications.length} application${applications.length !== 1 ? 's' : ''} submitted`

  return (
    <>
      <PageHeader title="My applications" subtitle={subtitle} />
      <Stack spacing={2.5} sx={{ maxWidth: 820 }}>
        {isLoading && [0, 1].map(i => (
          <Card key={i} aria-hidden>
            <CardContent>
              <Skeleton width="50%" height={24} />
              <Skeleton width="30%" />
              <Skeleton variant="rounded" height={56} sx={{ mt: 2 }} />
            </CardContent>
          </Card>
        ))}

        {!isLoading && applications.length === 0 && (
          <EmptyState
            icon={AssignmentOutlinedIcon}
            title="You have not applied to a program yet"
            description="Select a program to apply. Its approval progress will be shown here."
            action={<Button variant="contained" onClick={() => navigate('/student/programs')}>Browse programs</Button>}
          />
        )}

        {applications.map(app => {
          const { steps, activeStep } = getStepperConfig(app);
          const isRejected = app.status === 'Rejected';
          return (
            <Card component="article" key={app.id}>
              <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2.5 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h3" component="h2" sx={{ fontSize: 16 }}>{app.programName}</Typography>
                    <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25 }}>
                      {app.destinationCountry}, {durationLabel(app.durationType).toLowerCase()}
                    </Typography>
                    <Typography variant="caption" component="p">
                      Submitted {formatDate(app.submittedAt)}
                    </Typography>
                  </Box>
                  <StatusBadge status={app.status} />
                </Box>

                <Box sx={{ overflowX: 'auto', py: 1 }}>
                  <Stepper
                    activeStep={activeStep}
                    alternativeLabel
                    sx={{
                      minWidth: steps.length * 72,
                      '& .MuiStepLabel-label': { fontSize: { xs: 12.5, sm: 13.5 }, mt: { xs: 1 } },
                      '& .MuiStepConnector-root': { left: 'calc(-50% + 16px)', right: 'calc(50% + 16px)' },
                    }}
                  >
                    {steps.map((label, idx) => (
                      <Step key={label}>
                        <StepLabel error={idx === steps.length - 1 && isRejected}>{label}</StepLabel>
                      </Step>
                    ))}
                  </Stepper>
                </Box>

                <Typography variant="h4" component="h3" sx={{ fontSize: 14, mt: 3, mb: 1.25 }}>
                  Approval history
                </Typography>
                {app.approvalLogs?.length > 0 ? (
                  <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
                    {app.approvalLogs.map((log, i) => (
                      <Box
                        component="li"
                        key={i}
                        sx={{
                          borderLeft: '2px solid',
                          borderColor: log.toStatus === 'Rejected' ? 'error.main' : tokens.lineStrong,
                          pl: 1.75,
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                          {log.actorName} updated the status to {applicationStatusLabel(log.toStatus)}
                        </Typography>
                        {log.remark && (
                          <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25 }}>
                            “{remarkText(log.remark)}”
                          </Typography>
                        )}
                        <Typography variant="caption" component="p" sx={{ mt: 0.25 }}>
                          {formatDateTime(log.timestamp)}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                ) : (
                  <Typography variant="body2" sx={{ color: tokens.inkMuted }}>
                    No decisions have been recorded yet.
                  </Typography>
                )}

                {app.status === 'Approved' && (
                  <Alert severity="success" sx={{ mt: 3 }}>
                    <AlertTitle>Your application has been approved</AlertTitle>
                    Complete your pre-departure checklist, submit your honorarium claim and check in daily from the post-approval hub.
                    <Box sx={{ mt: 1.5 }}>
                      <Button
                        variant="contained"
                        component={RouterLink}
                        to={`/student/applications/${app.id}/post-approval`}
                        endIcon={<ArrowForwardIcon />}
                        sx={{ width: { xs: '100%', sm: 'auto' } }}
                      >
                        Open post-approval hub
                      </Button>
                    </Box>
                  </Alert>
                )}
              </CardContent>
            </Card>
          );
        })}
      </Stack>
    </>
  )
}
