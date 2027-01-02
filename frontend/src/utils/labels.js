// Display wording for values the API returns as codes. Never render those codes directly.

const applicationStatuses = {
  Draft: 'Draft',
  Pending_AcademicAdvisor: 'Pending advisor review',
  Pending_TDHEP: 'Pending TDHEP review',
  Approved: 'Approved',
  Rejected: 'Rejected',
}

const honorariumStatuses = {
  NotSubmitted: 'Not submitted',
  Submitted: 'Submitted for review',
  Approved: 'Approved',
  PendingBendahariApproval: 'Pending Bendahari approval',
  Succeeded: 'Disbursed',
  Rejected: 'Rejected',
}

export const PROGRAM_ROLES = [
  { value: 'Leader', label: 'Student leader' },
  { value: 'Multimedia', label: 'Multimedia and documentation' },
  { value: 'FlagBearer', label: 'Flag bearer' },
  { value: 'PlaqueBringer', label: 'Plaque and gift presenter' },
  { value: 'ReportWriter', label: 'Report writer' },
  { value: 'Member', label: 'Delegate' },
]

const userRoles = {
  Student: 'Student',
  AcademicAdvisor: 'Academic advisor',
  TdhepAdmin: 'TDHEP administrator',
  MobilityUniversity: 'Partner university',
}

const checkInTypes = {
  MANUAL: 'Submitted by student',
  OUT_OF_BOUNDS_AUTO: 'Recorded automatically',
}

/** Last resort for a code without its own label: "Pending_NewStage" becomes "Pending new stage". */
const humanize = (code) => {
  const words = String(code ?? '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const labelFrom = (labels) => (code) => labels[code] ?? humanize(code)

export const applicationStatusLabel = labelFrom(applicationStatuses)
export const honorariumStatusLabel = labelFrom(honorariumStatuses)
export const userRoleLabel = labelFrom(userRoles)
export const checkInTypeLabel = labelFrom(checkInTypes)
export const programRoleLabel = labelFrom(Object.fromEntries(PROGRAM_ROLES.map((r) => [r.value, r.label])))

/** Older history entries were saved with a bracketed prefix. */
export const remarkText = (remark) => String(remark ?? '').replace(/^\[MANUAL OVERRIDE\]\s*/, 'Manual override: ')
