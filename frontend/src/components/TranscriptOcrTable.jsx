import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Typography } from '@mui/material'
import { tokens } from '../theme'

export default function TranscriptOcrTable({ ocrData }) {
  if (!ocrData) return null

  return (
    <Box>
      {(ocrData.studentName || ocrData.matricNumber) && (
        <Typography variant="body2" sx={{ color: tokens.inkMuted, mb: 1 }}>
          {[ocrData.studentName, ocrData.matricNumber].filter(Boolean).join(', ')}
        </Typography>
      )}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Year</TableCell>
              <TableCell>Semester</TableCell>
              <TableCell align="right">GPA</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {ocrData.semesters && ocrData.semesters.length > 0 ? (
              ocrData.semesters.map((sem, index) => (
                <TableRow key={index} hover>
                  <TableCell>{sem.year}</TableCell>
                  <TableCell>{sem.semester}</TableCell>
                  <TableCell align="right">{sem.gpa != null ? sem.gpa.toFixed(2) : '—'}</TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={3} sx={{ color: 'text.secondary' }}>
                  No semesters were read from the transcript.
                </TableCell>
              </TableRow>
            )}
            {ocrData.cgpa != null && (
              <TableRow>
                <TableCell colSpan={2} component="th" scope="row" sx={{ fontWeight: 600, borderBottom: 0 }}>
                  CGPA
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 600, borderBottom: 0 }}>
                  {ocrData.cgpa.toFixed(2)}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  )
}
