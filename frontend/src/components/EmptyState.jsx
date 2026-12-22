import { Box, Typography } from '@mui/material'
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined'
import { tokens } from '../theme'

/**
 * Shown when a list or table has nothing to show. Say what is missing and,
 * where possible, give the next step as `action`.
 */
export default function EmptyState({ icon: Icon = InboxOutlinedIcon, title, description, action, compact = false }) {
  return (
    <Box
      role="status"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 1,
        px: 3,
        py: compact ? 3 : 6,
        border: `1px dashed ${tokens.lineStrong}`,
        borderRadius: `${tokens.radius.card}px`,
        bgcolor: tokens.surface,
      }}
    >
      <Icon aria-hidden sx={{ fontSize: compact ? 28 : 36, color: tokens.inkSubtle, mb: 0.5 }} />
      <Typography variant="h6" component="p">{title}</Typography>
      {description && (
        <Typography variant="body2" sx={{ color: tokens.inkMuted, maxWidth: 440 }}>
          {description}
        </Typography>
      )}
      {action && <Box sx={{ mt: 1.5 }}>{action}</Box>}
    </Box>
  )
}
