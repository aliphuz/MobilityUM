import { Chip } from '@mui/material'
import { applicationStatusLabel } from '../utils/labels'

const colors = {
  Approved: 'success',
  Rejected: 'error',
  Pending_TDHEP: 'warning',
  Pending_AcademicAdvisor: 'info',
}

export default function StatusBadge({ status }) {
  return <Chip size="small" variant="outlined" color={colors[status] ?? 'default'} label={applicationStatusLabel(status)} />
}
