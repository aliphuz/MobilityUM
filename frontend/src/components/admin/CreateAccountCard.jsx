import { useState } from 'react'
import {
  Card, CardContent, Typography, Grid, TextField, MenuItem, Button, Alert, Stack,
} from '@mui/material'
import api from '../../api/axios'
import { useNotify } from '../SnackbarProvider'
import { tokens } from '../../theme'
import { apiErrorText } from '../../utils/apiError'
import { userRoleLabel } from '../../utils/labels'

const initialForm = {
  fullName: '',
  email: '',
  password: '',
  role: 'AcademicAdvisor',
}

export default function CreateAccountCard() {
  const notify = useNotify()
  const [form, setForm] = useState(initialForm)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await api.post('/admin/users', form)
      notify(`${userRoleLabel(res.data.role)} account created for ${res.data.email}.`)
      setForm(initialForm)
    } catch (err) {
      setError(apiErrorText(err, 'The account could not be created. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardContent>
        <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>
          Create account
        </Typography>
        <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25, mb: 2 }}>
          Create an account for an academic advisor, a TDHEP administrator or a partner university.
        </Typography>

        <form onSubmit={handleSubmit}>
          <Stack spacing={2}>
            {error && <Alert severity="error" role="alert">{error}</Alert>}
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  label="Full name"
                  value={form.fullName}
                  onChange={e => setForm({ ...form, fullName: e.target.value })}
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  label="Email address"
                  type="email"
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                <TextField
                  fullWidth
                  label="Password"
                  type="password"
                  slotProps={{ htmlInput: { minLength: 8 } }}
                  value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
                <TextField
                  fullWidth
                  select
                  label="Role"
                  value={form.role}
                  onChange={e => setForm({ ...form, role: e.target.value })}
                  required
                >
                  <MenuItem value="AcademicAdvisor">Academic advisor</MenuItem>
                  <MenuItem value="TdhepAdmin">TDHEP administrator</MenuItem>
                  <MenuItem value="MobilityUniversity">Partner university</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, md: 1.5 }}>
                <Button
                  fullWidth
                  type="submit"
                  variant="contained"
                  loading={loading}
                  sx={{ height: 40 }}
                >
                  Create
                </Button>
              </Grid>
            </Grid>
          </Stack>
        </form>
      </CardContent>
    </Card>
  )
}
