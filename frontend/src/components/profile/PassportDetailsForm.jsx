import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Grid, MenuItem, TextField } from '@mui/material'
import api from '../../api/axios'
import { apiErrorText, apiFieldErrors } from '../../utils/apiError'
import { todayIso, validatePassport } from '../../utils/travelDocuments'
import DetailsFormCard from './DetailsFormCard'

const datePart = (value) => (value ? value.split('T')[0] : '')

const initialValues = (profile) => {
  const read = profile.passportOcrData ?? {}
  return {
    firstName: read.firstName ?? '',
    lastName: read.lastName ?? '',
    passportNumber: profile.passportNumber ?? read.documentNumber ?? '',
    passportNationality: profile.passportNationality ?? read.nationality ?? '',
    dateOfBirth: datePart(read.dateOfBirth),
    passportExpiry: datePart(profile.passportExpiry) || datePart(read.expiryDate),
    sex: ['M', 'F', 'X'].includes(read.sex) ? read.sex : '',
  }
}

const shrink = { inputLabel: { shrink: true } }

export default function PassportDetailsForm({ profile, scrollIntoView, onSaved, onCancel }) {
  const [values, setValues] = useState(() => initialValues(profile))
  const [errors, setErrors] = useState({})

  const mutation = useMutation({
    mutationFn: (data) => api.put('/profile/passport', data),
    onSuccess: onSaved,
    onError: (error) => setErrors(apiFieldErrors(error)),
  })

  const handleSubmit = () => {
    const found = validatePassport(values)
    setErrors(found)
    if (Object.keys(found).length === 0) mutation.mutate(values)
  }

  const field = (name, label, helperText) => ({
    fullWidth: true,
    required: true,
    label,
    value: values[name],
    error: Boolean(errors[name]),
    helperText: errors[name] || helperText,
    onChange: (event) => {
      setValues((current) => ({ ...current, [name]: event.target.value }))
      setErrors((current) => ({ ...current, [name]: undefined }))
    },
  })

  const hasErrors = Object.values(errors).some(Boolean)
  const error = hasErrors
    ? 'Please correct the highlighted fields.'
    : mutation.isError ? apiErrorText(mutation.error, 'Your passport details could not be saved. Please try again.') : ''

  return (
    <DetailsFormCard
      title="Confirm your passport details"
      description="These details were read from your passport. Please check each one against the document. All fields are required."
      error={error}
      submitLabel="Save passport details"
      saving={mutation.isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      scrollIntoView={scrollIntoView}
      noValidate
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}><TextField {...field('firstName', 'First name')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField {...field('lastName', 'Last name', 'If your passport shows a single name, enter it in both name fields.')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}><TextField {...field('passportNumber', 'Passport number')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><TextField {...field('passportNationality', 'Nationality')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField {...field('dateOfBirth', 'Date of birth')} type="date" slotProps={{ ...shrink, htmlInput: { max: todayIso() } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField {...field('passportExpiry', 'Expiry date')} type="date" slotProps={shrink} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField {...field('sex', 'Sex')} select>
            <MenuItem value="M">Male</MenuItem>
            <MenuItem value="F">Female</MenuItem>
            <MenuItem value="X">Unspecified (X)</MenuItem>
          </TextField>
        </Grid>
      </Grid>
    </DetailsFormCard>
  )
}
