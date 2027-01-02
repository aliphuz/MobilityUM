import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Button, Grid, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import api from '../../api/axios'
import { apiErrorText } from '../../utils/apiError'
import DetailsFormCard from './DetailsFormCard'

const score = { step: 0.01, min: 0, max: 4 }

export default function TranscriptDetailsForm({ profile, studentName, scrollIntoView, onSaved, onCancel }) {
  const [draft, setDraft] = useState(() => {
    const read = profile.transcriptOcrData ?? {}
    return {
      studentName: read.studentName || studentName || '',
      matricNumber: read.matricNumber || profile.matricNumber || '',
      cgpa: read.cgpa ?? '',
      semesters: (read.semesters ?? []).map((s) => ({ year: s.year ?? '', semester: s.semester ?? '', gpa: s.gpa ?? '' })),
    }
  })

  const mutation = useMutation({
    mutationFn: () => api.put('/profile/transcript', {
      ...draft,
      cgpa: Number(draft.cgpa),
      semesters: draft.semesters.map((s) => ({ ...s, gpa: Number(s.gpa) })),
    }),
    onSuccess: onSaved,
  })

  const set = (name) => (event) => setDraft((current) => ({ ...current, [name]: event.target.value }))
  const setSemester = (index, name) => (event) => setDraft((current) => ({
    ...current,
    semesters: current.semesters.map((s, i) => (i === index ? { ...s, [name]: event.target.value } : s)),
  }))

  return (
    <DetailsFormCard
      title="Confirm your transcript details"
      description="These details were read from your transcript. Please check each one and correct any errors. All fields are required."
      error={mutation.isError ? apiErrorText(mutation.error, 'Your transcript details could not be saved. Please try again.') : ''}
      submitLabel="Save transcript details"
      saving={mutation.isPending}
      onSubmit={() => mutation.mutate()}
      onCancel={onCancel}
      scrollIntoView={scrollIntoView}
    >
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth required label="Student name" value={draft.studentName} onChange={set('studentName')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth required label="Matric number" value={draft.matricNumber} onChange={set('matricNumber')} /></Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField fullWidth required label="CGPA" type="number" slotProps={{ htmlInput: score }} value={draft.cgpa} onChange={set('cgpa')} />
        </Grid>
      </Grid>

      <Typography variant="body2" sx={{ fontWeight: 500, mb: 1 }}>Semesters</Typography>
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" sx={{ minWidth: 480 }}>
          <TableHead>
            <TableRow>
              <TableCell>Year</TableCell>
              <TableCell>Semester</TableCell>
              <TableCell>GPA</TableCell>
              <TableCell sx={{ width: 80 }} align="center">Remove</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {draft.semesters.map((semester, index) => (
              <TableRow key={index}>
                <TableCell>
                  <TextField required placeholder="2025/2026" slotProps={{ htmlInput: { 'aria-label': `Semester ${index + 1} year` } }} value={semester.year} onChange={setSemester(index, 'year')} />
                </TableCell>
                <TableCell>
                  <TextField required placeholder="1" slotProps={{ htmlInput: { 'aria-label': `Semester ${index + 1} name` } }} value={semester.semester} onChange={setSemester(index, 'semester')} />
                </TableCell>
                <TableCell>
                  <TextField required type="number" slotProps={{ htmlInput: { ...score, 'aria-label': `Semester ${index + 1} GPA` } }} value={semester.gpa} onChange={setSemester(index, 'gpa')} />
                </TableCell>
                <TableCell align="center">
                  <IconButton
                    color="error" size="small" aria-label={`Remove semester ${index + 1}`}
                    onClick={() => setDraft((current) => ({ ...current, semesters: current.semesters.filter((_, i) => i !== index) }))}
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
        variant="outlined" color="inherit" size="small" startIcon={<AddIcon />} sx={{ mt: 1.5 }}
        onClick={() => setDraft((current) => ({ ...current, semesters: [...current.semesters, { year: '', semester: '', gpa: '' }] }))}
      >
        Add semester
      </Button>
    </DetailsFormCard>
  )
}
