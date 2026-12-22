import { Card, CardContent, Box, Typography } from '@mui/material'
import { tokens } from '../theme'

export default function StatCard({ icon: Icon, value, label, accentColor = tokens.inkMuted }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ color: tokens.inkMuted, fontWeight: 500 }}>
            {label}
          </Typography>
          <Typography
            component="p"
            sx={{ fontSize: typeof value === 'string' ? 20 : 28, fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em', color: tokens.ink, mt: 0.75 }}
          >
            {value}
          </Typography>
        </Box>
        {Icon && <Icon aria-hidden sx={{ fontSize: 22, color: accentColor, flexShrink: 0, mt: 0.25 }} />}
      </CardContent>
    </Card>
  )
}
