import { Chip } from '@mui/material'

const config = {
  Approved:                { color: 'success', label: 'Approved' },
  Rejected:                { color: 'error', label: 'Rejected' },
  Pending_TDHEP:           { color: 'warning', label: 'Pending TDHEP' },
  Pending_AcademicAdvisor: { color: 'info', label: 'Pending advisor' },
  Draft:                   { color: 'default', label: 'Draft' },
}

export default function StatusBadge({ status }) {
  const s = config[status] || config.Draft
  return <Chip size="small" variant="outlined" color={s.color} label={s.label} />
}
