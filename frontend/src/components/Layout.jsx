import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, useNavigate, Outlet, useLocation, Link as RouterLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  Box, Drawer, List, ListItemButton, ListItemText, ListItemIcon,
  Avatar, Typography, Button, AppBar, Toolbar, Breadcrumbs, Link as MuiLink,
  IconButton, useMediaQuery,
} from '@mui/material'
import { useTheme, alpha } from '@mui/material/styles'
import BarChartIcon from '@mui/icons-material/BarChartOutlined'
import AssignmentIcon from '@mui/icons-material/AssignmentOutlined'
import SchoolIcon from '@mui/icons-material/SchoolOutlined'
import PersonIcon from '@mui/icons-material/PersonOutlined'
import DashboardIcon from '@mui/icons-material/SpaceDashboardOutlined'
import NavigateNextIcon from '@mui/icons-material/NavigateNext'
import TaskAltIcon from '@mui/icons-material/TaskAlt'
import LocationOnIcon from '@mui/icons-material/LocationOnOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import LogoutIcon from '@mui/icons-material/Logout'
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined'
import api from '../api/axios'
import GuidedTour from './GuidedTour'
import { tourSteps } from './tourSteps'
import { tokens, roleColors } from '../theme'
import { userRoleLabel } from '../utils/labels'

const navItems = {
  Student: [
    { to: '/student/programs', label: 'Programs', icon: <SchoolIcon /> },
    { to: '/student/applications', label: 'My applications', icon: <AssignmentIcon /> },
    { to: '/student/profile', label: 'My profile', icon: <PersonIcon /> },
  ],
  AcademicAdvisor: [
    { to: '/advisor', label: 'Dashboard', icon: <DashboardIcon /> },
  ],
  TdhepAdmin: [
    { to: '/admin/analytics', label: 'Analytics', icon: <BarChartIcon /> },
    { to: '/admin/applications', label: 'Applications', icon: <AssignmentIcon /> },
    { to: '/admin/programs', label: 'Programs', icon: <SchoolIcon /> },
    { to: '/admin/post-approval', label: 'Post-approval', icon: <TaskAltIcon /> },
    { to: '/admin/tracking-reports', label: 'Tracking and reports', icon: <LocationOnIcon /> },
  ],
  MobilityUniversity: [
    { to: '/mobility', label: 'Dashboard', icon: <DashboardIcon /> },
  ],
}

const crumbLabels = {
  student: 'Student',
  programs: 'Programs',
  applications: 'Applications',
  profile: 'Profile',
  advisor: 'Advisor',
  admin: 'Admin',
  analytics: 'Analytics',
  'post-approval': 'Post-approval',
  'tracking-reports': 'Tracking and reports',
  mobility: 'Partner',
}

const crumbLabel = (segment) =>
  crumbLabels[segment] || segment.charAt(0).toUpperCase() + segment.slice(1)

function SidebarContent({ user, items, onNavigate, onLogout }) {
  const displayName = user?.name || user?.fullName || 'User'
  const initials = displayName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U'

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
        <Typography component="div" sx={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em', color: tokens.ink }}>
          MobilityUM
        </Typography>
        <Typography component="div" sx={{ fontSize: 12.5, color: tokens.inkMuted, mt: 0.25 }}>
          FSKTM student mobility
        </Typography>
      </Box>

      <Box component="nav" aria-label="Main" sx={{ flex: 1, overflowY: 'auto' }}>
        <List disablePadding sx={{ px: 1.5, py: 1 }}>
          {items.map(item => (
            <ListItemButton
              key={item.to}
              component={NavLink}
              to={item.to}
              data-tour={`nav-${item.to}`}
              onClick={onNavigate}
              sx={{
                position: 'relative',
                mb: 0.25,
                py: 0.875,
                px: 1.5,
                borderRadius: `${tokens.radius.control}px`,
                color: tokens.inkMuted,
                '& .MuiListItemIcon-root': { color: 'inherit', minWidth: 34 },
                '& .MuiSvgIcon-root': { fontSize: 20 },
                '&:hover': { bgcolor: tokens.canvas, color: tokens.ink },
                '&.active': {
                  color: 'var(--role-accent)',
                  bgcolor: 'var(--role-accent-soft)',
                  '& .MuiListItemText-primary': { fontWeight: 600 },
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    left: -12,
                    top: 8,
                    bottom: 8,
                    width: 3,
                    borderRadius: '0 3px 3px 0',
                    bgcolor: 'var(--role-accent)',
                  },
                },
              }}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText
                primary={item.label}
                slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 500 } } }}
              />
            </ListItemButton>
          ))}
        </List>
      </Box>

      <Box sx={{ borderTop: `1px solid ${tokens.line}`, p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1.5, minWidth: 0 }}>
          <Avatar
            sx={{ width: 36, height: 36, fontSize: 13, fontWeight: 600, bgcolor: tokens.canvas, color: tokens.ink, border: `1px solid ${tokens.line}` }}
          >
            {initials}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: tokens.ink }} noWrap title={displayName}>
              {displayName}
            </Typography>
            <Typography sx={{ fontSize: 12, color: tokens.inkMuted }} noWrap title={user?.email}>
              {user?.email}
            </Typography>
            <Box
              component="span"
              sx={{
                display: 'inline-block',
                mt: 0.75,
                px: 0.75,
                py: 0.125,
                fontSize: 11.5,
                fontWeight: 500,
                lineHeight: 1.6,
                borderRadius: '4px',
                color: 'var(--role-accent)',
                bgcolor: 'var(--role-accent-soft)',
              }}
            >
              {userRoleLabel(user?.role)}
            </Box>
          </Box>
        </Box>
        <Button
          fullWidth
          size="small"
          color="inherit"
          startIcon={<LogoutIcon sx={{ fontSize: 18 }} />}
          onClick={onLogout}
          sx={{ color: tokens.inkMuted, justifyContent: 'flex-start', px: 1, '&:hover': { color: tokens.ink, bgcolor: tokens.canvas } }}
        >
          Sign out
        </Button>
      </Box>
    </Box>
  )
}

/** Starts the tour the first time a user signs in, on any device. It can be replayed at any time. */
function useGuidedTour(userId) {
  const queryClient = useQueryClient()
  const queryKey = ['tutorial', userId]
  const [replaying, setReplaying] = useState(false)
  // If this request fails the tour simply does not start by itself.
  const { data } = useQuery({
    queryKey,
    queryFn: () => api.get('/auth/tutorial').then(r => r.data),
    enabled: Boolean(userId),
    staleTime: Infinity,
    retry: false,
  })
  const isFirstVisit = data?.seen === false

  useEffect(() => {
    if (isFirstVisit) api.post('/auth/tutorial/seen').catch(() => {})
  }, [isFirstVisit])

  return {
    open: replaying || isFirstVisit,
    start: () => setReplaying(true),
    close: () => {
      setReplaying(false)
      queryClient.setQueryData(queryKey, { seen: true })
    },
  }
}

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const theme = useTheme()
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'))
  const [mobileOpen, setMobileOpen] = useState(false)
  const tour = useGuidedTour(user?.userId)
  const steps = tourSteps[user?.role]

  const items = navItems[user?.role] || []
  const accent = roleColors[user?.role] || tokens.primary
  const homePath = items[0]?.to || '/'
  // The first segment is the role area (/student, /admin…), which "Home" already covers.
  const segments = location.pathname.split('/').filter(Boolean)
  const pathnames = segments.slice(1)
  const crumbBase = segments[0] ? `/${segments[0]}` : ''

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const sidebar = (
    <SidebarContent
      user={user}
      items={items}
      onNavigate={() => setMobileOpen(false)}
      onLogout={handleLogout}
    />
  )

  // Set on the drawer paper too: the mobile drawer renders in a portal outside this tree.
  const accentVars = {
    '--role-accent': accent,
    '--role-accent-soft': alpha(accent, 0.08),
  }

  const paperSx = {
    ...accentVars,
    width: tokens.sidebarWidth,
    boxSizing: 'border-box',
    bgcolor: tokens.surface,
    borderRight: `1px solid ${tokens.line}`,
  }

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100vh',
        bgcolor: 'background.default',
        ...accentVars,
      }}
    >
      <MuiLink
        href="#main-content"
        sx={{
          position: 'absolute',
          left: 8,
          top: -48,
          zIndex: theme.zIndex.tooltip,
          px: 1.5,
          py: 1,
          bgcolor: tokens.surface,
          border: `1px solid ${tokens.line}`,
          borderRadius: 1,
          '&:focus': { top: 8 },
        }}
      >
        Skip to content
      </MuiLink>

      <Box component="aside" sx={{ width: { md: tokens.sidebarWidth }, flexShrink: { md: 0 } }}>
        {isDesktop ? (
          <Drawer variant="permanent" open slotProps={{ paper: { sx: paperSx } }}>
            {sidebar}
          </Drawer>
        ) : (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            slotProps={{ paper: { sx: { ...paperSx, borderRight: 'none' } } }}
          >
            {sidebar}
          </Drawer>
        )}
      </Box>

      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{ bgcolor: tokens.surface, borderBottom: `1px solid ${tokens.line}` }}
        >
          <Toolbar sx={{ minHeight: { xs: 56 }, px: { xs: 1, sm: 2, md: 4 }, gap: 1 }}>
            {!isDesktop && (
              <IconButton
                edge="start"
                aria-label="Open navigation"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                sx={{ color: tokens.ink }}
              >
                <MenuIcon />
              </IconButton>
            )}
            {!isDesktop && (
              <Typography sx={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.02em', mr: 1 }}>
                MobilityUM
              </Typography>
            )}
            <Breadcrumbs
              aria-label="Breadcrumb"
              separator={<NavigateNextIcon sx={{ fontSize: 16, color: tokens.inkSubtle }} />}
              sx={{
                fontSize: 13,
                minWidth: 0,
                display: { xs: 'none', sm: 'flex' },
                '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' },
              }}
            >
              {pathnames.length === 0 ? (
                <Typography aria-current="page" sx={{ fontSize: 13, fontWeight: 500, color: tokens.ink }}>
                  Home
                </Typography>
              ) : (
                <MuiLink component={RouterLink} to={homePath} underline="hover" color={tokens.inkMuted}>
                  Home
                </MuiLink>
              )}
              {pathnames.map((value, index) => {
                // Record IDs stay in the address but are not shown.
                if (/\d/.test(value)) return null
                const last = index === pathnames.length - 1
                const to = `${crumbBase}/${pathnames.slice(0, index + 1).join('/')}`
                return last ? (
                  <Typography key={to} aria-current="page" noWrap sx={{ fontSize: 13, fontWeight: 500, color: tokens.ink }}>
                    {crumbLabel(value)}
                  </Typography>
                ) : (
                  <MuiLink key={to} component={RouterLink} to={to} underline="hover" color={tokens.inkMuted} noWrap>
                    {crumbLabel(value)}
                  </MuiLink>
                )
              })}
            </Breadcrumbs>
            {steps && (
              <Button
                size="small"
                color="inherit"
                data-tour="replay"
                startIcon={<HelpOutlineIcon />}
                onClick={tour.start}
                sx={{ ml: 'auto', flexShrink: 0, color: tokens.inkMuted }}
              >
                Guided tour
              </Button>
            )}
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          id="main-content"
          tabIndex={-1}
          sx={{
            flex: 1,
            width: '100%',
            maxWidth: 1360,
            mx: 'auto',
            px: { xs: 2, sm: 3, md: 4 },
            py: { xs: 2.5, md: 3 },
            '&:focus': { outline: 'none' },
          }}
        >
          {children ?? <Outlet />}
        </Box>
      </Box>
      {tour.open && steps && <GuidedTour steps={steps} onClose={tour.close} />}
    </Box>
  )
}
