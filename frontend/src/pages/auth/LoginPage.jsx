import { useState } from 'react'
import { useNavigate, Link as RouterLink } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'
import { Box, Card, CardContent, Typography, Alert, Link, Stack, Divider, CircularProgress } from '@mui/material'
import { useAuth } from '../../context/AuthContext'
import api from '../../api/axios'
import { tokens } from '../../theme'

const redirectByRole = (role, navigate) => {
  if (role === 'Student') navigate('/student/programs')
  else if (role === 'AcademicAdvisor') navigate('/advisor')
  else if (role === 'MobilityUniversity') navigate('/mobility')
  else navigate('/admin')
}

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const hasGoogleClientId = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)

  const handleGoogleSuccess = async (credentialResponse) => {
    const credential = credentialResponse?.credential
    if (!credential) {
      setError('Google did not return a valid sign-in credential. Please try again.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const res = await api.post('/auth/google', { credential })
      login(res.data.token)
      redirectByRole(res.data.role, navigate)
    } catch (err) {
      const data = err.response?.data
      if (err.response?.status === 403 && data?.code === 'DOMAIN_NOT_ALLOWED') {
        navigate('/not-allowed', { replace: true })
        return
      }
      setError(data?.message || 'Google sign-in failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleError = () => {
    setError('Google sign-in was cancelled or could not be completed. Please try again.')
  }

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        px: 2,
        py: 4,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 420 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={2.5} alignItems="center" textAlign="center">
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 22, letterSpacing: '-0.02em', color: tokens.primary }}>
                MobilityUM
              </Typography>
              <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25 }}>
                Faculty of Computer Science and Information Technology
              </Typography>
            </Box>

            <Box>
              <Typography variant="h1" sx={{ fontSize: 20 }}>
                Student Sign In
              </Typography>
              <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.75 }}>
                Only <strong>@siswa.um.edu.my</strong> Google accounts are allowed.
              </Typography>
            </Box>

            {error && (
              <Alert severity="error" role="alert" sx={{ width: '100%', textAlign: 'left' }}>
                {error}
              </Alert>
            )}

            {!hasGoogleClientId ? (
              <Alert severity="warning" sx={{ width: '100%', textAlign: 'left' }}>
                Google Sign-In is not configured. Set <code>VITE_GOOGLE_CLIENT_ID</code> and reload.
              </Alert>
            ) : loading ? (
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ py: 1 }}>
                <CircularProgress size={20} />
                <Typography variant="body2" sx={{ color: tokens.inkMuted }}>
                  Signing in...
                </Typography>
              </Stack>
            ) : (
              <Box sx={{ display: 'flex', justifyContent: 'center', width: '100%', py: 0.5 }}>
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  useOneTap={false}
                  ux_mode="popup"
                  theme="outline"
                  size="large"
                  shape="rectangular"
                  text="signin_with"
                  width="300"
                />
              </Box>
            )}

            <Divider sx={{ width: '100%' }} />

            <Typography variant="body2" sx={{ color: tokens.inkMuted, fontSize: 13 }}>
              <Link
                component={RouterLink}
                to="/staff-login"
                underline="hover"
                sx={{ color: tokens.inkMuted, fontWeight: 500 }}
              >
                Staff, Academic Advisor &amp; Partner University login
              </Link>
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}
