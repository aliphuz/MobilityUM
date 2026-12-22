import { useState } from 'react'
import { useNavigate, Link as RouterLink } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/axios'
import { Stack, TextField, Button, Alert, Link } from '@mui/material'
import AuthShell from '../../components/AuthShell'

export default function LoginPage() {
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
      setError('That email and password don’t match an account. Check them and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Sign in"
      subtitle="Use your MobilityUM account."
      footer={
        <>
          New to MobilityUM?{' '}
          <Link component={RouterLink} to="/register" fontWeight={500}>Create an account</Link>
        </>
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
