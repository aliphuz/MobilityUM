import { Table, TableBody, TableCell, TableContainer, TableRow, Paper } from '@mui/material'
import { tokens } from '../theme'

const formatDate = (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

export default function PassportOcrTable({ ocrData }) {
  if (!ocrData) return null

  const rows = [
    { label: 'First name', value: ocrData.firstName },
    { label: 'Last name', value: ocrData.lastName },
    { label: 'Document number', value: ocrData.documentNumber },
    { label: 'Date of birth', value: formatDate(ocrData.dateOfBirth) },
    { label: 'Expiry date', value: formatDate(ocrData.expiryDate) },
    { label: 'Country', value: ocrData.nationality },
    { label: 'Sex', value: ocrData.sex },
  ]

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.label}>
              <TableCell component="th" scope="row" sx={{ color: tokens.inkMuted, width: '42%' }}>
                {row.label}
              </TableCell>
              <TableCell sx={{ fontWeight: 500 }}>{row.value || '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
