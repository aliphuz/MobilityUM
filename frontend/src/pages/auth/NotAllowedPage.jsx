import { useNavigate } from 'react-router-dom'
import { googleLogout } from '@react-oauth/google'
import { Box, Card, CardContent, Typography, Button, Stack } from '@mui/material'
import BlockIcon from '@mui/icons-material/BlockOutlined'
import { tokens } from '../../theme'

export default function NotAllowedPage() {
  const navigate = useNavigate()

  const handleTryAnotherAccount = () => {
    googleLogout()
    navigate('/login', { replace: true })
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
          <Stack spacing={2.5} sx={{ alignItems: 'center', textAlign: 'center' }}>
            <BlockIcon sx={{ fontSize: 40, color: tokens.error }} />

            <Box>
              <Typography variant="h1" sx={{ fontSize: 20 }}>
                Account not allowed
              </Typography>
              <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 1 }}>
                Only <strong>@siswa.um.edu.my</strong> Google accounts can sign in to the student portal.
              </Typography>
            </Box>

            <Button
              variant="contained"
              fullWidth
              size="large"
              onClick={handleTryAnotherAccount}
            >
              Try another account
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}
