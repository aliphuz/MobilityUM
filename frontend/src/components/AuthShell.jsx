import { Box, Typography } from '@mui/material'
import { tokens } from '../theme'

const roles = [
  ['Students', 'apply for programs and track each approval step'],
  ['Academic advisors', 'review supervised students and their files'],
  ['TDHEP admins', 'run programs, cohorts and reports'],
  ['Partner universities', 'see the students accepted to their programs'],
]

/** Two-column frame for sign-in and registration. The info panel hides below md. */
export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(360px, 5fr) 7fr' },
        bgcolor: 'background.default',
      }}
    >
      <Box
        component="aside"
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: 6,
          bgcolor: tokens.primary,
          color: '#fff',
        }}
      >
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: 20, letterSpacing: '-0.02em' }}>MobilityUM</Typography>
          <Typography sx={{ fontSize: 14, opacity: 0.75, mt: 0.5 }}>
            Faculty of Computer Science and Information Technology
          </Typography>
        </Box>

        <Box sx={{ maxWidth: 420 }}>
          <Typography
            component="p"
            sx={{ fontSize: 30, fontWeight: 600, lineHeight: 1.25, letterSpacing: '-0.02em', mb: 4 }}
          >
            One place for every step of a student exchange.
          </Typography>
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2 }}>
            {roles.map(([who, what]) => (
              <Box key={who} sx={{ borderTop: '1px solid rgba(255,255,255,0.18)', pt: 1.5 }}>
                <Typography component="dt" sx={{ fontSize: 14, fontWeight: 600 }}>{who}</Typography>
                <Typography component="dd" sx={{ m: 0, fontSize: 14, opacity: 0.78 }}>{what}</Typography>
              </Box>
            ))}
          </Box>
        </Box>

        <Box aria-hidden />
      </Box>

      <Box
        component="main"
        sx={{
          display: 'flex',
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'center',
          px: { xs: 2, sm: 4 },
          py: { xs: 4, md: 6 },
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 400 }}>
          <Box sx={{ display: { xs: 'block', md: 'none' }, mb: 4 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 18, letterSpacing: '-0.02em' }}>MobilityUM</Typography>
            <Typography sx={{ fontSize: 13, color: tokens.inkMuted }}>FSKTM student mobility</Typography>
          </Box>

          <Typography variant="h1" sx={{ fontSize: 24 }}>{title}</Typography>
          {subtitle && (
            <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.5 }}>{subtitle}</Typography>
          )}

          <Box sx={{ mt: 3 }}>{children}</Box>

          {footer && (
            <Typography component="div" variant="body2" sx={{ mt: 3, color: tokens.inkMuted }}>
              {footer}
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  )
}
