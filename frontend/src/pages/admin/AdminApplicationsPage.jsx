import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../../api/axios'
import PassportOcrTable from '../../components/PassportOcrTable'
import TranscriptOcrTable from '../../components/TranscriptOcrTable'
import PageHeader from '../../components/PageHeader'
import StatusBadge from '../../components/StatusBadge'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import { PageSkeleton } from '../../components/Skeletons'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'
import {
  Box, Typography, Button, Table, TableBody, TableCell, TableHead,
  TableRow, Paper, TableContainer, IconButton, Collapse, Stack, Grid,
  MenuItem, TextField,
} from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined'

const apiErrorText = (err, fallback) => {
  const data = err?.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.message) return data.message
  return fallback
}

function ApplicationRow({ app, onApprove, onReject, onOverride }) {
  const [open, setOpen] = useState(false)
  const isPending = app.status === 'Pending_TDHEP'
  const detailsId = `app-details-${app.id}`

  return (
    <>
      <TableRow hover sx={{ '& > *': { borderBottom: open ? 'unset' : undefined } }}>
        <TableCell sx={{ fontWeight: 500 }}>{app.studentName}</TableCell>
        <TableCell sx={{ color: tokens.inkMuted }}>{app.studentEmail}</TableCell>
        <TableCell>{app.programName}</TableCell>
        <TableCell>{app.destinationCountry}</TableCell>
        <TableCell><StatusBadge status={app.status} /></TableCell>
        <TableCell sx={{ whiteSpace: 'nowrap' }}>
          {isPending ? (
            <Stack direction="row" spacing={1}>
              <Button variant="contained" size="small" onClick={() => onApprove(app)}>
                Approve
              </Button>
              <Button variant="outlined" color="error" size="small" onClick={() => onReject(app)}>
                Reject
              </Button>
            </Stack>
          ) : (
            <Button variant="outlined" color="inherit" size="small" onClick={() => onOverride(app.id)}>
              Override
            </Button>
          )}
        </TableCell>
        <TableCell align="right">
          <IconButton
            size="small"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={open ? `Hide document details for ${app.studentName}` : `Show document details for ${app.studentName}`}
          >
            {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell sx={{ py: 0, bgcolor: 'background.default' }} colSpan={7}>
          <Collapse in={open} timeout="auto" unmountOnExit id={detailsId}>
            <Box sx={{ my: 2 }}>
              <Typography variant="h4" component="h3" sx={{ fontSize: 14, mb: 1.5 }}>
                Details read from uploaded documents
              </Typography>

              {!app.studentPassportOcrData && !app.studentTranscriptOcrData && (
                <Typography variant="body2" color="text.secondary">
                  This student hasn’t uploaded a passport or transcript yet.
                </Typography>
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
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  )
}

export default function AdminApplicationsPage() {
  const queryClient = useQueryClient()
  const notify = useNotify()
  const [isOverrideOpen, setIsOverrideOpen] = useState(false)
  const [overrideAppId, setOverrideAppId] = useState(null)
  const [overrideForm, setOverrideForm] = useState({ approved: true, remark: '' })
  const [approveTarget, setApproveTarget] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectRemark, setRejectRemark] = useState('')

  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['adminapps'],
    queryFn: () => api.get('/applications').then(r => r.data),
  })

  const reviewMutation = useMutation({
    mutationFn: ({ id, approve, remark }) =>
      api.post(`/applications/${id}/review`, { approved: approve, remark }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries(['adminapps'])
      setApproveTarget(null)
      setRejectTarget(null)
      setRejectRemark('')
      notify(vars.approve ? 'Application approved.' : 'Application rejected.')
    },
    onError: (err) => notify(apiErrorText(err, 'The review wasn’t saved. Try again.'), 'error'),
  })

  const overrideMutation = useMutation({
    mutationFn: ({ id, approved, remark }) =>
      api.post(`/applications/${id}/override`, { approved, remark }),
    onSuccess: () => {
      queryClient.invalidateQueries(['adminapps'])
      setIsOverrideOpen(false)
      setOverrideForm({ approved: true, remark: '' })
      setOverrideAppId(null)
      notify('Override saved and added to the approval history.')
    },
    onError: (err) => notify(apiErrorText(err, 'The override wasn’t saved. Try again.'), 'error'),
  })

  if (isLoading) return <PageSkeleton />

  return (
    <>
      <PageHeader title="Applications" subtitle={`${applications.length} in total. Expand a row to see document details.`} />

      {applications.length === 0 ? (
        <EmptyState
          icon={AssignmentOutlinedIcon}
          title="No applications yet"
          description="Applications appear here as soon as students submit them."
        />
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" sx={{ minWidth: 880 }}>
            <TableHead>
              <TableRow>
                <TableCell>Student</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Program</TableCell>
                <TableCell>Destination</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Actions</TableCell>
                <TableCell sx={{ width: 50 }}><Box component="span" sx={visuallyHidden}>Details</Box></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {applications.map((app) => (
                <ApplicationRow
                  key={app.id}
                  app={app}
                  onApprove={setApproveTarget}
                  onReject={(a) => { setRejectRemark(''); setRejectTarget(a) }}
                  onOverride={(id) => {
                    setOverrideAppId(id)
                    setIsOverrideOpen(true)
                  }}
                />
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="Approve this application?"
        description={approveTarget && `${approveTarget.studentName}, ${approveTarget.programName}. The student will be told it’s approved.`}
        confirmLabel="Approve application"
        loading={reviewMutation.isPending}
        onClose={() => setApproveTarget(null)}
        onConfirm={() => reviewMutation.mutate({ id: approveTarget?.id, approve: true, remark: 'Approved by TDHEP.' })}
      />

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title="Reject this application?"
        description={rejectTarget && `${rejectTarget.studentName}, ${rejectTarget.programName}. The student will see your reason.`}
        confirmLabel="Reject application"
        destructive
        loading={reviewMutation.isPending}
        onClose={() => setRejectTarget(null)}
        confirmDisabled={!rejectRemark.trim()}
        onConfirm={() => reviewMutation.mutate({ id: rejectTarget?.id, approve: false, remark: rejectRemark.trim() })}
      >
        <TextField
          fullWidth
          multiline
          minRows={3}
          required
          autoFocus
          label="Reason for rejection"
          value={rejectRemark}
          onChange={(e) => setRejectRemark(e.target.value)}
          sx={{ mt: 2 }}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={isOverrideOpen}
        title="Override application status"
        description="This skips the normal approval steps and is recorded in the approval history."
        confirmLabel="Save override"
        loading={overrideMutation.isPending}
        onClose={() => setIsOverrideOpen(false)}
        confirmDisabled={!overrideForm.remark.trim()}
        onConfirm={() => overrideMutation.mutate({
          id: overrideAppId,
          approved: overrideForm.approved,
          remark: overrideForm.remark,
        })}
      >
        <Stack spacing={2} sx={{ mt: 2 }}>
          <TextField
            fullWidth
            select
            label="New status"
            value={overrideForm.approved ? 'true' : 'false'}
            onChange={(e) => setOverrideForm({ ...overrideForm, approved: e.target.value === 'true' })}
          >
            <MenuItem value="true">Approved</MenuItem>
            <MenuItem value="false">Rejected</MenuItem>
          </TextField>
          <TextField
            fullWidth
            multiline
            minRows={3}
            required
            label="Reason"
            value={overrideForm.remark}
            onChange={(e) => setOverrideForm({ ...overrideForm, remark: e.target.value })}
          />
        </Stack>
      </ConfirmDialog>
    </>
  )
}

const visuallyHidden = {
  position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, border: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
}
