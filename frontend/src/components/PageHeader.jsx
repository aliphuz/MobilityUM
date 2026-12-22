import { Box, Typography } from '@mui/material'
import { tokens } from '../theme'

/**
 * Page title block. `actions` renders on the right on wide screens and
 * wraps under the title on narrow ones.
 */
export default function PageHeader({ title, subtitle, actions }) {
  return (
    <Box
      component="header"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        columnGap: 3,
        rowGap: 1.5,
        mb: 3,
      }}
    >
      <Box sx={{ minWidth: 0, maxWidth: 760 }}>
        <Typography variant="h1" component="h1" sx={{ fontSize: { xs: '1.375rem', md: '1.625rem' } }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, flexShrink: 0 }}>{actions}</Box>
      )}
    </Box>
  )
}
