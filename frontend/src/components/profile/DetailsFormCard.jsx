import { useEffect, useRef } from 'react'
import { Alert, Button, Card, Stack, Typography } from '@mui/material'

/** Frame shared by the passport, visa and transcript detail forms. Scrolls into view when the student opens it, not on page load. */
export default function DetailsFormCard({ title, description, error, submitLabel, saving, onSubmit, onCancel, noValidate, scrollIntoView, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (scrollIntoView) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [scrollIntoView])

  return (
    <Card
      ref={ref}
      component="form"
      aria-label={title}
      noValidate={noValidate}
      onSubmit={(event) => { event.preventDefault(); onSubmit() }}
      sx={{ mt: 3, p: { xs: 2, sm: 3 }, borderColor: 'primary.main', scrollMarginTop: 72 }}
    >
      <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>{title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 2.5 }}>{description}</Typography>
      {error && <Alert severity="error" role="alert" sx={{ mb: 2.5 }}>{error}</Alert>}
      {children}
      <Stack direction="row" spacing={2} sx={{ mt: 3 }}>
        <Button type="submit" variant="contained" loading={saving}>{submitLabel}</Button>
        <Button variant="outlined" color="inherit" onClick={onCancel} disabled={saving}>Cancel</Button>
      </Stack>
    </Card>
  )
}
