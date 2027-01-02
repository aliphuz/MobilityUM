import { useState } from 'react'
import { useNavigate, Link as RouterLink } from 'react-router-dom'
import api from '../../api/axios'
import { Stack, TextField, Button, Alert, Link } from '@mui/material'
import AuthShell from '../../components/AuthShell'

const errorText = (err) => {
  const data = err.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.message) return data.message
  return 'The account could not be created. Please check the details and try again.'
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/register', { ...form, role: 'MobilityUniversity' })
      navigate('/staff-login')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Partner university registration"
      subtitle="Create a partner university account to view accepted mobility students."
      footer={
        <>
          Already have an account?{' '}
          <Link component={RouterLink} to="/staff-login" fontWeight={500}>Sign in</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        <Stack spacing={2}>
          {error && <Alert severity="error" role="alert">{error}</Alert>}
          <TextField
            fullWidth
            label="University or contact name"
            autoComplete="name"
            autoFocus
            value={form.fullName}
            onChange={e => setForm({ ...form, fullName: e.target.value })}
            required
          />
          <TextField
            fullWidth
            label="Email address"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })}
            required
          />
          <TextField
            fullWidth
            label="Password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })}
            required
          />
          <Button fullWidth type="submit" variant="contained" size="large" loading={loading}>
            Register partner account
          </Button>
        </Stack>
      </form>
    </AuthShell>
  )
}
