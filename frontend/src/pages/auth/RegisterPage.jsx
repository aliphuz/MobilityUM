import { useState } from 'react'
import { useNavigate, Link as RouterLink } from 'react-router-dom'
import api from '../../api/axios'
import { Stack, TextField, Button, Alert, MenuItem, Link } from '@mui/material'
import AuthShell from '../../components/AuthShell'

const errorText = (err) => {
  const data = err.response?.data
  if (typeof data === 'string' && data) return data
  if (data?.message) return data.message
  return 'We couldn’t create the account. Check the details and try again.'
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'Student' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/register', form)
      navigate('/login')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Create an account"
      subtitle="Students and partner universities can register here."
      footer={
        <>
          Already have an account?{' '}
          <Link component={RouterLink} to="/login" fontWeight={500}>Sign in</Link>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        <Stack spacing={2}>
          {error && <Alert severity="error" role="alert">{error}</Alert>}
          <TextField
            fullWidth
            label="Full name"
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
          <TextField
            fullWidth
            select
            label="I am registering as"
            value={form.role}
            onChange={e => setForm({ ...form, role: e.target.value })}
          >
            <MenuItem value="Student">Student</MenuItem>
            <MenuItem value="MobilityUniversity">Partner university</MenuItem>
          </TextField>
          <Button fullWidth type="submit" variant="contained" size="large" loading={loading}>
            Create account
          </Button>
        </Stack>
      </form>
    </AuthShell>
  )
}
