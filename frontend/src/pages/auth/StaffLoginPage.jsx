import { useState } from 'react'
import { useNavigate, Link as RouterLink } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/axios'
import { Stack, TextField, Button, Alert, Link, Typography } from '@mui/material'
import AuthShell from '../../components/AuthShell'

export default function StaffLoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await api.post('/auth/login', form)
      login(res.data.token)
      const role = res.data.role
      if (role === 'Student') navigate('/student/programs')
      else if (role === 'AcademicAdvisor') navigate('/advisor')
      else if (role === 'MobilityUniversity') navigate('/mobility')
      else navigate('/admin')
    } catch {
      setError('The email address or password is incorrect. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Staff and partner sign in"
      subtitle="For academic advisors, TDHEP administrators and partner universities."
      footer={
        <Stack spacing={1}>
          <Typography variant="body2" color="inherit">
            <Link component={RouterLink} to="/register" fontWeight={500}>
              Register as a partner university
            </Link>
          </Typography>
          <Typography variant="body2" color="inherit">
            UM student?{' '}
            <Link component={RouterLink} to="/login" fontWeight={500}>
              Sign in with Google
            </Link>
          </Typography>
        </Stack>
      }
    >
      <form onSubmit={handleSubmit}>
        <Stack spacing={2}>
          {error && <Alert severity="error" role="alert">{error}</Alert>}
          <TextField
            fullWidth
            label="Email address"
            type="email"
            autoComplete="email"
            autoFocus
            value={form.email}
            onChange={e => setForm({ ...form, email: e.target.value })}
            required
          />
          <TextField
            fullWidth
            label="Password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={e => setForm({ ...form, password: e.target.value })}
            required
          />
          <Button fullWidth type="submit" variant="contained" size="large" loading={loading}>
            Sign in
          </Button>
        </Stack>
      </form>
    </AuthShell>
  )
}
