import { useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../api/axios'
import PassportOcrTable from '../../components/PassportOcrTable'
import TranscriptOcrTable from '../../components/TranscriptOcrTable'

import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import Layout from '../../components/Layout'
import EmptyState from '../../components/EmptyState'
import ConfirmDialog from '../../components/ConfirmDialog'
import StatusBadge from '../../components/StatusBadge'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import { apiErrorText } from '../../utils/apiError'
import { applicationStatusLabel, remarkText, userRoleLabel } from '../../utils/labels'
import {
  Box, Typography, Grid, Paper, Card, CardContent, Tabs, Tab,
  TextField, Button, Avatar, Chip, Alert, Skeleton,
  Collapse, Stack, Divider, Link, Stepper, Step, StepLabel,
} from '@mui/material'
import SchoolIcon from '@mui/icons-material/SchoolOutlined'
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1Outlined'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined'
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined'
import CheckIcon from '@mui/icons-material/Check'

const initialsOf = (name = '') => name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
const formatDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const formatDateTime = (v) =>
  v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
function SectionTitle({ children, sx }) {
  return <Typography variant="h3" component="h2" sx={{ fontSize: 15, ...sx }}>{children}</Typography>
}

/** Approval history, newest decisions last. */
function ApprovalLogList({ logs }) {
  if (!logs || logs.length === 0) {
    return <Typography variant="body2" color="text.secondary">No decisions yet.</Typography>
  }
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
      {logs.map((log) => (
        <Box
          component="li"
          key={log.id}
          sx={{
            pl: 1.75,
            borderLeft: '2px solid',
            borderColor: log.toStatus === 'Rejected' ? 'error.main' : log.toStatus === 'Approved' ? 'success.main' : tokens.lineStrong,
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>{log.actorName}</Typography>
            <Typography variant="caption">{userRoleLabel(log.actorRole)}</Typography>
            <Typography variant="caption" sx={{ ml: 'auto' }}>{formatDateTime(log.timestamp)}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {applicationStatusLabel(log.fromStatus)} → {applicationStatusLabel(log.toStatus)}
          </Typography>
          {log.remark && (
            <Typography variant="body2" sx={{ mt: 0.25 }}>“{remarkText(log.remark)}”</Typography>
          )}
        </Box>
      ))}
    </Box>
  )
}

function StudentApplicationHistory({ studentId }) {
  const { data: studentApps = [], isLoading } = useQuery({
    queryKey: ['studentApplicationHistory', studentId],
    queryFn: () => api.get('/applications').then(r => r.data.filter(a => a.studentId === studentId))
  });

  if (isLoading) return <Skeleton variant="rounded" height={96} />;

  if (studentApps.length === 0) {
    return <Typography color="text.secondary" variant="body2">This student has not applied to a program yet.</Typography>;
  }

  const getActiveStep = (status) => {
    switch (status) {
      case 'Draft': return 0;
      case 'Pending_AcademicAdvisor': return 1;
      case 'Pending_TDHEP': return 2;
      case 'Approved':
      case 'Rejected':
        return 4;
      default: return 1;
    }
  };

  const steps = ['Submitted', 'Advisor review', 'TDHEP review', 'Outcome'];

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {studentApps.map((app) => {
        const activeStep = getActiveStep(app.status);
        const isRejected = app.status === 'Rejected';
        return (
          <Paper key={app.id} variant="outlined" sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {app.programName}, {app.destinationCountry}
              </Typography>
              <StatusBadge status={app.status} />
            </Box>

            <Box sx={{ overflowX: 'auto', mb: 2 }}>
              <Stepper activeStep={activeStep} alternativeLabel sx={{ minWidth: 300 }}>
                {steps.map((label, index) => (
                  <Step key={label}>
                    <StepLabel error={index === 3 && isRejected}>{index === 3 && isRejected ? 'Rejected' : label}</StepLabel>
                  </Step>
                ))}
              </Stepper>
            </Box>

            <Typography variant="body2" sx={{ fontWeight: 500, mb: 1 }}>Approval history</Typography>
            <ApprovalLogList logs={app.approvalLogs} />
          </Paper>
        );
      })}
    </Box>
  );
}

function DocumentPanel({ title, href, linkLabel, children }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{title}</Typography>
        <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ fontSize: 13.5, fontWeight: 500 }}>
          {linkLabel}
        </Link>
      </Stack>
      {children}
    </Paper>
  )
}

function ExpiryLine({ valid, expiry }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5, flexWrap: 'wrap' }}>
      <Chip
        label={valid ? 'Valid for 6+ months' : 'Expires within 6 months'}
        color={valid ? 'success' : 'error'}
        size="small"
        variant="outlined"
      />
      {expiry && <Typography variant="caption">Expires {formatDate(expiry)}</Typography>}
    </Stack>
  )
}

function DocChip({ label, uploaded }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={uploaded ? 'success' : 'default'}
      icon={uploaded ? <CheckIcon sx={{ fontSize: 16 }} /> : undefined}
      label={uploaded ? label : `No ${label.toLowerCase()}`}
    />
  )
}

function StudentCard({ student, onAccept, acceptMutation }) {
  const [open, setOpen] = useState(false)
  const isPending = student.advisorStatus === 'Pending'
  const detailsId = `student-details-${student.studentId}`

  const sixMonths = 6 * 30 * 24 * 60 * 60 * 1000
  const isPassportValid = student.passportExpiry && (new Date(student.passportExpiry) - new Date() > sixMonths)
  const isVisaValid = student.visaExpiry && (new Date(student.visaExpiry) - new Date() > sixMonths)

  const profileRows = [
    ['Matric number', student.matricNumber],
    ['Faculty', student.faculty],
    ['Programme of study', student.programme],
    ['Current year', student.currentYear],
    ['Phone', student.phoneNumber],
  ]

  return (
    <Card component="article">
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <Avatar
            src={student.profilePhotoUrl || undefined}
            alt=""
            sx={{ width: 44, height: 44, bgcolor: 'background.default', color: 'text.primary', border: `1px solid ${tokens.line}`, fontWeight: 600, fontSize: 14 }}
          >
            {initialsOf(student.studentName)}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: '1 1 220px' }}>
            <Typography sx={{ fontWeight: 600 }}>{student.studentName}</Typography>
            <Typography variant="body2" color="text.secondary">{student.studentEmail}</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <DocChip label="Passport" uploaded={student.passportUploaded} />
            <DocChip label="Visa" uploaded={student.visaUploaded} />
            <DocChip label="Transcript" uploaded={student.transcriptUploaded} />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: { md: 'auto' } }}>
            {isPending ? (
              <Button
                variant="contained"
                size="small"
                onClick={() => onAccept(student.studentId)}
                loading={acceptMutation.isPending && acceptMutation.variables === student.studentId}
                disabled={acceptMutation.isPending}
              >
                Accept supervision
              </Button>
            ) : (
              <Chip label="Supervising" size="small" variant="outlined" color="success" />
            )}
            <Button
              size="small"
              color="inherit"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-controls={detailsId}
            >
              {open ? 'Hide details' : 'View details'}
            </Button>
          </Box>
        </Box>

        <Collapse in={open} id={detailsId} unmountOnExit>
          <Divider sx={{ my: 2.5 }} />
          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 5 }}>
              <SectionTitle sx={{ fontSize: 14, mb: 1.5 }}>Profile</SectionTitle>
              <Box
                component="dl"
                sx={{
                  m: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 2, rowGap: 1, fontSize: 14,
                  '& dt': { color: tokens.inkMuted }, '& dd': { m: 0 },
                }}
              >
                {profileRows.map(([k, v]) => (
                  <Box key={k} sx={{ display: 'contents' }}>
                    <dt>{k}</dt>
                    <dd>{v || '—'}</dd>
                  </Box>
                ))}
              </Box>
            </Grid>

            <Grid size={{ xs: 12, md: 7 }}>
              <SectionTitle sx={{ fontSize: 14, mb: 1.5 }}>Documents</SectionTitle>
              <Stack spacing={1.5}>
                {student.passportUploaded ? (
                  <DocumentPanel title="Passport" href={student.passportBlobUrl} linkLabel="Open passport">
                    <ExpiryLine valid={isPassportValid} expiry={student.passportExpiry} />
                    {student.passportOcrConfirmed && student.passportOcrData ? (
                      <PassportOcrTable ocrData={student.passportOcrData} />
                    ) : (
                      <Typography variant="caption" component="p">The student has not confirmed the details read from this passport.</Typography>
                    )}
                  </DocumentPanel>
                ) : (
                  <Alert severity="warning">No passport uploaded.</Alert>
                )}

                {student.visaUploaded ? (
                  <DocumentPanel title="Visa" href={student.visaBlobUrl} linkLabel="Open visa">
                    <Typography variant="body2" sx={{ mb: 1 }}>Type: {student.visaType || '—'}</Typography>
                    <ExpiryLine valid={isVisaValid} expiry={student.visaExpiry} />
                  </DocumentPanel>
                ) : (
                  <Alert severity="warning">No visa uploaded.</Alert>
                )}

                {student.transcriptUploaded ? (
                  <DocumentPanel title="Academic transcript" href={student.transcriptBlobUrl} linkLabel="Open transcript">
                    {student.transcriptOcrConfirmed && student.transcriptOcrData ? (
                      <TranscriptOcrTable ocrData={student.transcriptOcrData} />
                    ) : (
                      <Typography variant="caption" component="p">The student has not confirmed the details read from this transcript.</Typography>
                    )}
                  </DocumentPanel>
                ) : (
                  <Alert severity="warning">No transcript uploaded.</Alert>
                )}
              </Stack>
            </Grid>
          </Grid>

          <Divider sx={{ my: 2.5 }} />
          <SectionTitle sx={{ fontSize: 14, mb: 1.5 }}>Applications</SectionTitle>
          <StudentApplicationHistory studentId={student.studentId} />
        </Collapse>
      </CardContent>
    </Card>
  )
}

function ListSkeleton() {
  return (
    <Stack spacing={1.5} aria-hidden>
      {[0, 1].map(i => <Skeleton key={i} variant="rounded" height={84} />)}
    </Stack>
  )
}

function AdvisorDashboardContent() {
  const queryClient = useQueryClient()
  const notify = useNotify()
  const [activeTab, setActiveTab] = useState(0)
  const [studentEmail, setStudentEmail] = useState('')
  const [selectedAppId, setSelectedAppId] = useState(null)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [rejectRemark, setRejectRemark] = useState('')
  const [expandedApps, setExpandedApps] = useState({})

  // 1. Fetch Students
  const { data: students = [], isLoading: studentsLoading } = useQuery({
    queryKey: ['advisorstudents'],
    queryFn: () => api.get('/advisor/students').then(r => r.data),
  })

  // 2. Fetch Requests Count
  const { data: requestsData = 0 } = useQuery({
    queryKey: ['advisorrequests'],
    queryFn: () => api.get('/advisor/requests').then(r => r.data),
  })
  const reqCount = typeof requestsData === 'number' ? requestsData : (requestsData?.count || 0)

  // 3. Fetch Pending Applications
  const { data: pendingApplications = [], isLoading: appsLoading } = useQuery({
    queryKey: ['advisorpendingapplications'],
    queryFn: () => api.get('/advisor/applications/pending').then(r => r.data),
  })

  // 4. Add Student Supervision
  const addStudentMutation = useMutation({
    mutationFn: (email) => api.post('/advisor/students/add', { studentEmail: email }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advisorstudents'] })
      queryClient.invalidateQueries({ queryKey: ['advisorrequests'] })
      setStudentEmail('')
      notify('Supervision request sent. The student will appear once the request is accepted.')
    },
    onError: (err) => notify(apiErrorText(err, 'The request could not be sent. Please check the email address and try again.'), 'error'),
  })

  // 5. Accept Supervision
  const acceptSupervisionMutation = useMutation({
    mutationFn: (studentId) => api.post(`/advisor/students/${studentId}/accept`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advisorstudents'] })
      queryClient.invalidateQueries({ queryKey: ['advisorrequests'] })
      notify('Supervision accepted.')
    },
    onError: () => notify('The supervision request could not be accepted. Please try again.', 'error'),
  })

  // 6. Review Application
  const reviewMutation = useMutation({
    mutationFn: ({ id, approved, remark }) =>
      api.post(`/applications/${id}/review`, { approved, remark }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['advisorpendingapplications'] })
      setRejectDialogOpen(false)
      setRejectRemark('')
      setSelectedAppId(null)
      notify(vars.approved ? 'Application approved and sent to TDHEP.' : 'Application rejected.')
    },
    onError: (err) => notify(apiErrorText(err, 'The review could not be saved. Please try again.'), 'error'),
  })

  const toggleAppDetails = (appId) => {
    setExpandedApps(prev => ({
      ...prev,
      [appId]: !prev[appId]
    }))
  }

  return (
    <>
      <PageHeader
        title="Supervised students"
        subtitle="Accept supervision requests, check student documents and review applications."
      />

      <Grid container spacing={2} sx={{ mb: 3 }} data-tour="advisor-summary">
        <Grid size={{ xs: 6, md: 4 }}>
          <StatCard
            label="Supervising"
            value={students.filter(s => s.advisorStatus === 'Accepted').length}
            icon={SchoolIcon}
          />
        </Grid>
        <Grid size={{ xs: 6, md: 4 }}>
          <StatCard
            label="Supervision requests"
            value={reqCount}
            accentColor="warning.main"
            icon={PersonAddAlt1Icon}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <StatCard
            label="Applications to review"
            value={pendingApplications.length}
            accentColor="info.main"
            icon={HourglassEmptyIcon}
          />
        </Grid>
      </Grid>

      <Tabs
        data-tour="advisor-tabs"
        value={activeTab}
        onChange={(e, val) => setActiveTab(val)}
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab label="My students" id="advisor-tab-0" aria-controls="advisor-panel-0" />
        <Tab label={`Applications to review (${pendingApplications.length})`} id="advisor-tab-1" aria-controls="advisor-panel-1" />
      </Tabs>

      {activeTab === 0 && (
        <Stack spacing={3} role="tabpanel" id="advisor-panel-0" aria-labelledby="advisor-tab-0">
          <Card component="section" aria-labelledby="add-student-heading">
            <CardContent>
              <SectionTitle sx={{ mb: 0.25 }}><span id="add-student-heading">Add a student</span></SectionTitle>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Enter the student’s email to send them a supervision request.
              </Typography>
              <Box
                component="form"
                onSubmit={(e) => { e.preventDefault(); if (studentEmail.trim()) addStudentMutation.mutate(studentEmail) }}
                sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}
              >
                <TextField
                  label="Student email"
                  type="email"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  sx={{ flex: '1 1 260px' }}
                />
                <Button
                  type="submit"
                  variant="contained"
                  loading={addStudentMutation.isPending}
                  disabled={!studentEmail.trim()}
                  startIcon={<PersonAddAlt1Icon />}
                >
                  Send request
                </Button>
              </Box>
            </CardContent>
          </Card>

          <Box component="section">
            <SectionTitle sx={{ mb: 1.5 }}>Students ({students.length})</SectionTitle>
            {studentsLoading ? (
              <ListSkeleton />
            ) : students.length === 0 ? (
              <EmptyState
                icon={GroupsOutlinedIcon}
                title="You are not supervising any students yet"
                description="Add a student by email above. They appear here once the request is sent."
              />
            ) : (
              <Stack spacing={1.5}>
                {students.map((student) => (
                  <StudentCard
                    key={student.studentId}
                    student={student}
                    onAccept={acceptSupervisionMutation.mutate}
                    acceptMutation={acceptSupervisionMutation}
                  />
                ))}
              </Stack>
            )}
          </Box>
        </Stack>
      )}

      {activeTab === 1 && (
        <Box role="tabpanel" id="advisor-panel-1" aria-labelledby="advisor-tab-1">
          {appsLoading ? (
            <ListSkeleton />
          ) : pendingApplications.length === 0 ? (
            <EmptyState
              icon={InboxOutlinedIcon}
              title="Nothing to review"
              description="Long-term applications from your students appear here before they go to TDHEP."
            />
          ) : (
            <Stack spacing={2}>
              {pendingApplications.map((app) => {
                const open = Boolean(expandedApps[app.id])
                return (
                  <Card component="article" key={app.id}>
                    <CardContent>
                      <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <Box sx={{ flex: 1, minWidth: 220 }}>
                          <Typography sx={{ fontWeight: 600 }}>{app.studentName}</Typography>
                          <Typography variant="body2" color="text.secondary">{app.studentEmail}</Typography>
                        </Box>
                        <StatusBadge status="Pending_AcademicAdvisor" />
                      </Box>

                      <Box
                        component="dl"
                        sx={{
                          m: 0, mt: 2, display: 'grid', gap: 1.5,
                          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                          '& dt': { fontSize: 12.5, color: tokens.inkMuted }, '& dd': { m: 0, fontSize: 14 },
                        }}
                      >
                        <div><dt>Program</dt><dd>{app.programName}</dd></div>
                        <div><dt>Destination</dt><dd>{app.destinationCountry}</dd></div>
                        <div><dt>Submitted</dt><dd>{formatDate(app.submittedAt)}</dd></div>
                      </Box>

                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mt: 2.5, flexWrap: 'wrap', rowGap: 1 }}>
                        <Button
                          variant="contained"
                          onClick={() => reviewMutation.mutate({ id: app.id, approved: true, remark: '' })}
                          loading={reviewMutation.isPending && reviewMutation.variables?.id === app.id && reviewMutation.variables?.approved}
                          disabled={reviewMutation.isPending}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="outlined"
                          color="error"
                          onClick={() => {
                            setSelectedAppId(app.id);
                            setRejectDialogOpen(true);
                          }}
                          disabled={reviewMutation.isPending}
                        >
                          Reject
                        </Button>
                        <Button
                          color="inherit"
                          onClick={() => toggleAppDetails(app.id)}
                          aria-expanded={open}
                          sx={{ ml: { sm: 'auto !important' } }}
                        >
                          {open ? 'Hide document details' : 'Show document details'}
                        </Button>
                      </Stack>

                      <Collapse in={open} unmountOnExit>
                        <Divider sx={{ my: 2.5 }} />
                        <SectionTitle sx={{ fontSize: 14, mb: 1.5 }}>Details read from uploaded documents</SectionTitle>
                        {!app.studentPassportOcrData && !app.studentTranscriptOcrData && (
                          <Typography variant="body2" color="text.secondary">No passport or transcript details available.</Typography>
                        )}
                        <Grid container spacing={3}>
                          {app.studentPassportOcrData && (
                            <Grid size={{ xs: 12, md: 6 }}>
                              <Typography variant="body2" sx={{ fontWeight: 500, color: tokens.inkMuted, mb: 0.75 }}>Passport</Typography>
                              <PassportOcrTable ocrData={app.studentPassportOcrData} />
                            </Grid>
                          )}
                          {app.studentTranscriptOcrData && (
                            <Grid size={{ xs: 12, md: 6 }}>
                              <Typography variant="body2" sx={{ fontWeight: 500, color: tokens.inkMuted, mb: 0.75 }}>Transcript</Typography>
                              <TranscriptOcrTable ocrData={app.studentTranscriptOcrData} />
                            </Grid>
                          )}
                        </Grid>
                      </Collapse>

                      <Divider sx={{ my: 2.5 }} />
                      <Typography variant="body2" sx={{ fontWeight: 500, mb: 1 }}>Approval history</Typography>
                      <ApprovalLogList logs={app.approvalLogs} />
                    </CardContent>
                  </Card>
                )
              })}
            </Stack>
          )}
        </Box>
      )}

      <ConfirmDialog
        open={rejectDialogOpen}
        title="Reject this application?"
        description="The student will receive your reason by email. Please state what needs to be corrected."
        confirmLabel="Reject application"
        confirmDisabled={!rejectRemark.trim()}
        destructive
        loading={reviewMutation.isPending}
        onClose={() => setRejectDialogOpen(false)}
        onConfirm={() => reviewMutation.mutate({ id: selectedAppId, approved: false, remark: rejectRemark })}
      >
        <TextField
          fullWidth
          multiline
          minRows={3}
          autoFocus
          required
          label="Reason for rejection"
          placeholder="For example: the matric number on the transcript does not match the profile."
          value={rejectRemark}
          onChange={(e) => setRejectRemark(e.target.value)}
          sx={{ mt: 2 }}
        />
      </ConfirmDialog>
    </>
  )
}

export default function AdvisorDashboard() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<AdvisorDashboardContent />} />
      </Routes>
    </Layout>
  )
}
