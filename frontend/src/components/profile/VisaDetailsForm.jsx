import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Grid, TextField } from '@mui/material'
import api from '../../api/axios'
import { apiErrorText } from '../../utils/apiError'
import { todayIso } from '../../utils/travelDocuments'
import DetailsFormCard from './DetailsFormCard'

export default function VisaDetailsForm({ profile, scrollIntoView, onSaved, onCancel }) {
  const [visaType, setVisaType] = useState(profile.visaType ?? '')
  const [visaExpiry, setVisaExpiry] = useState(profile.visaExpiry?.split('T')[0] ?? '')
  const mutation = useMutation({
    mutationFn: () => api.put('/profile/visa', { visaType: visaType.trim(), visaExpiry }),
    onSuccess: onSaved,
  })

  return (
    <DetailsFormCard
      title="Enter your visa details"
      description="Please copy these details from your visa. All fields are required."
      error={mutation.isError ? apiErrorText(mutation.error, 'Your visa details could not be saved. Please try again.') : ''}
      submitLabel="Save visa details"
      saving={mutation.isPending}
      onSubmit={() => mutation.mutate()}
      onCancel={onCancel}
      scrollIntoView={scrollIntoView}
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField fullWidth required label="Visa type" placeholder="For example, Student" value={visaType} onChange={(e) => setVisaType(e.target.value)} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth required type="date" label="Visa expiry date" value={visaExpiry}
            onChange={(e) => setVisaExpiry(e.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: todayIso() } }}
          />
        </Grid>
      </Grid>
    </DetailsFormCard>
  )
}
