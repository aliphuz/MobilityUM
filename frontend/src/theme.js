import { createTheme, alpha } from '@mui/material/styles'

// Design tokens. Every colour in the app should come from here.
export const tokens = {
  ink: '#1b2430',
  inkMuted: '#5b6675',
  inkSubtle: '#8a94a3',
  line: '#e2e6ec',
  lineStrong: '#cfd5de',
  canvas: '#f5f7fa',
  surface: '#ffffff',
  primary: '#1c3d6e',
  success: '#1f7a4d',
  warning: '#a15c07',
  error: '#b42318',
  info: '#1d5fa8',
  radius: { control: 6, card: 8, dialog: 12 },
  sidebarWidth: 240,
}

// Role colours: used only for the active nav item, its indicator and the role chip.
export const roleColors = {
  Student: '#1e40af',
  AcademicAdvisor: '#065f46',
  TdhepAdmin: '#4c1d95',
  MobilityUniversity: '#7c2d12',
}

export const roleLabels = {
  Student: 'Student',
  AcademicAdvisor: 'Academic advisor',
  TdhepAdmin: 'TDHEP admin',
  MobilityUniversity: 'Partner university',
}

const fontFamily =
  '"Public Sans", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

const heading = (size, weight, lineHeight) => ({
  fontSize: size,
  fontWeight: weight,
  lineHeight,
  letterSpacing: '-0.02em',
  color: tokens.ink,
})

const focusRing = {
  outline: `2px solid ${tokens.primary}`,
  outlineOffset: 2,
}

const theme = createTheme({
  cssVariables: true,
  palette: {
    mode: 'light',
    primary: { main: tokens.primary },
    secondary: { main: tokens.inkMuted },
    success: { main: tokens.success },
    warning: { main: tokens.warning },
    error: { main: tokens.error },
    info: { main: tokens.info },
    text: { primary: tokens.ink, secondary: tokens.inkMuted, disabled: tokens.inkSubtle },
    divider: tokens.line,
    background: { default: tokens.canvas, paper: tokens.surface },
  },
  shape: { borderRadius: tokens.radius.control },
  shadows: [
    'none',
    '0 1px 2px rgba(27, 36, 48, 0.06)',
    '0 2px 6px rgba(27, 36, 48, 0.08)',
    ...Array(5).fill('0 4px 12px rgba(27, 36, 48, 0.08)'),
    ...Array(17).fill('0 12px 32px rgba(27, 36, 48, 0.14)'),
  ],
  typography: {
    fontFamily,
    fontSize: 14,
    fontWeightRegular: 400,
    fontWeightMedium: 500,
    fontWeightBold: 700,
    h1: heading('1.75rem', 700, 1.25),
    h2: heading('1.375rem', 700, 1.3),
    h3: heading('1.125rem', 600, 1.35),
    h4: heading('1.125rem', 600, 1.35),
    h5: heading('1.25rem', 700, 1.3),
    h6: heading('1rem', 600, 1.4),
    subtitle1: { fontSize: '0.9375rem', fontWeight: 500, lineHeight: 1.5 },
    subtitle2: { fontSize: '0.875rem', fontWeight: 500, lineHeight: 1.5 },
    body1: { fontSize: '0.9375rem', fontWeight: 400, lineHeight: 1.6 },
    body2: { fontSize: '0.875rem', fontWeight: 400, lineHeight: 1.55 },
    caption: { fontSize: '0.78125rem', fontWeight: 400, lineHeight: 1.45, color: tokens.inkMuted },
    overline: { fontSize: '0.75rem', fontWeight: 500, letterSpacing: 0, textTransform: 'none' },
    button: { fontSize: '0.875rem', fontWeight: 500, textTransform: 'none', letterSpacing: 0 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { fontVariantNumeric: 'tabular-nums', WebkitFontSmoothing: 'antialiased' },
        ':focus-visible': focusRing,
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: true },
      styleOverrides: { root: { '&.Mui-focusVisible': focusRing } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: tokens.radius.control, fontWeight: 500, paddingInline: 14 },
        sizeLarge: { paddingBlock: 9, fontSize: '0.9375rem' },
        outlined: { borderColor: tokens.lineStrong },
        containedPrimary: { '&:hover': { backgroundColor: '#15305a' } },
      },
    },
    MuiIconButton: {
      styleOverrides: { root: { borderRadius: tokens.radius.control } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none' },
        rounded: { borderRadius: tokens.radius.card },
        outlined: { borderColor: tokens.line },
      },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: tokens.radius.card, borderColor: tokens.line } },
    },
    MuiCardContent: {
      styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } },
    },
    MuiCardActions: {
      styleOverrides: { root: { padding: '0 20px 20px' } },
    },
    MuiAlert: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: { borderRadius: tokens.radius.card, alignItems: 'flex-start', fontSize: '0.875rem' },
        message: { paddingBlock: 9 },
        outlinedSuccess: { backgroundColor: alpha(tokens.success, 0.05), borderColor: alpha(tokens.success, 0.35) },
        outlinedInfo: { backgroundColor: alpha(tokens.info, 0.05), borderColor: alpha(tokens.info, 0.3) },
        outlinedWarning: { backgroundColor: alpha(tokens.warning, 0.06), borderColor: alpha(tokens.warning, 0.35) },
        outlinedError: { backgroundColor: alpha(tokens.error, 0.05), borderColor: alpha(tokens.error, 0.35) },
      },
    },
    MuiAlertTitle: {
      styleOverrides: { root: { fontWeight: 600, marginBottom: 2 } },
    },
    MuiDialog: {
      defaultProps: { fullWidth: true, maxWidth: 'sm' },
      styleOverrides: {
        paper: { borderRadius: tokens.radius.dialog, boxShadow: '0 12px 32px rgba(27, 36, 48, 0.14)' },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: { fontSize: '1.125rem', fontWeight: 600, letterSpacing: '-0.02em', padding: '20px 24px 8px' },
      },
    },
    MuiDialogContent: { styleOverrides: { root: { padding: '8px 24px 16px' } } },
    MuiDialogActions: {
      styleOverrides: { root: { padding: '12px 24px 20px', gap: 8, '& > :not(style) ~ :not(style)': { marginLeft: 0 } } },
    },
    MuiBackdrop: {
      styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(27, 36, 48, 0.4)' } } },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: tokens.radius.control, fontWeight: 500 },
        sizeSmall: { height: 24, fontSize: '0.75rem' },
        outlined: { borderColor: tokens.line },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableCell-head': {
            backgroundColor: tokens.canvas,
            color: tokens.inkMuted,
            fontWeight: 500,
            fontSize: '0.8125rem',
            borderBottomColor: tokens.line,
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: { root: { borderBottomColor: tokens.line } },
    },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: tokens.surface,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: tokens.lineStrong },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: tokens.inkSubtle },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: tokens.ink, fontSize: '0.75rem', fontWeight: 400 } },
    },
    MuiMenu: { styleOverrides: { paper: { border: `1px solid ${tokens.line}`, boxShadow: '0 4px 12px rgba(27, 36, 48, 0.08)' } } },
    MuiPopover: { styleOverrides: { paper: { boxShadow: '0 4px 12px rgba(27, 36, 48, 0.08)' } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 500, minHeight: 44 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 44 } } },
    MuiSkeleton: { defaultProps: { animation: 'wave' }, styleOverrides: { rounded: { borderRadius: tokens.radius.card } } },
    MuiDataGrid: {
      styleOverrides: {
        root: {
          '--DataGrid-t-header-background-base': tokens.canvas,
          '--DataGrid-t-color-border-base': tokens.line,
          '--DataGrid-t-radius-base': `${tokens.radius.card}px`,
          borderColor: tokens.line,
          backgroundColor: tokens.surface,
          fontVariantNumeric: 'tabular-nums',
          '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 500, color: tokens.inkMuted, fontSize: '0.8125rem' },
        },
      },
    },
  },
})

export default theme
