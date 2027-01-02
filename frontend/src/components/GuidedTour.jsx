import { useEffect, useId, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Box, Button, Paper, Portal, Stack, Typography } from '@mui/material'
import TrapFocus from '@mui/material/Unstable_TrapFocus'
import { tokens } from '../theme'

const CARD_WIDTH = 360
const CARD_HEIGHT = 230
const GAP = 14
const TRACK_MS = 120

const findTarget = (name) => {
  const element = name ? document.querySelector(`[data-tour="${name}"]`) : null
  if (!element) return null
  const rect = element.getBoundingClientRect()
  const visible = rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth
    && getComputedStyle(element).visibility !== 'hidden'
  return visible ? { element, rect } : null
}

/** Beside the target when there is room, then below, then above, otherwise at the bottom of the screen. */
const cardPosition = (box) => {
  if (!box) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
  const { innerWidth: width, innerHeight: height } = window
  const left = Math.max(GAP, Math.min(box.left, width - CARD_WIDTH - GAP))
  const top = Math.max(GAP, Math.min(box.top, height - CARD_HEIGHT - GAP))
  if (box.left + box.width + GAP + CARD_WIDTH < width) return { top, left: box.left + box.width + GAP }
  if (box.top + box.height + GAP + CARD_HEIGHT < height) return { top: box.top + box.height + GAP, left }
  if (box.top - GAP - CARD_HEIGHT > 0) return { bottom: height - box.top + GAP, left }
  return { bottom: GAP, left: Math.max(GAP, (width - CARD_WIDTH) / 2) }
}

/** Mount to start the tour. `onClose` is called when it is finished or skipped. */
export default function GuidedTour({ steps, onClose }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const titleId = useId()
  const bodyId = useId()
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState(null)
  const step = steps[index]
  const isLast = index === steps.length - 1

  useEffect(() => {
    if (step.route && step.route !== pathname) navigate(step.route)
  }, [step, pathname, navigate])

  // Pages load their content after navigation, so keep following the target while the step is shown.
  useEffect(() => {
    let scrolled = false
    const track = () => {
      const target = findTarget(step.target)
      if (target && !scrolled) {
        scrolled = true
        target.element.scrollIntoView({ block: 'center' })
      }
      const rect = target?.element.getBoundingClientRect()
      const next = rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null
      setBox((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    const timer = window.setInterval(track, TRACK_MS)
    return () => window.clearInterval(timer)
  }, [step])

  return (
    <Portal>
      <Box
        sx={{ position: 'fixed', inset: 0, zIndex: 'tooltip', bgcolor: box ? 'transparent' : 'rgba(27, 36, 48, 0.55)' }}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}
      >
        {box && (
          <Box
            aria-hidden
            sx={{
              position: 'fixed',
              borderRadius: `${tokens.radius.card}px`,
              boxShadow: '0 0 0 200vmax rgba(27, 36, 48, 0.55)',
              pointerEvents: 'none',
              transition: 'all 160ms ease-out',
              '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
            style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }}
          />
        )}
        <TrapFocus open>
          <Paper
            key={index}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            tabIndex={-1}
            sx={{ position: 'fixed', width: CARD_WIDTH, maxWidth: 'calc(100vw - 28px)', p: 2.5, boxShadow: 8, '&:focus': { outline: 'none' } }}
            style={cardPosition(box)}
          >
            <Typography variant="caption" component="p">Step {index + 1} of {steps.length}</Typography>
            <Typography id={titleId} variant="h3" component="h2" sx={{ mt: 0.5 }}>{step.title}</Typography>
            <Typography id={bodyId} variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2.5 }}>{step.body}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              {!isLast && <Button color="inherit" onClick={onClose} sx={{ color: 'text.secondary', ml: -1 }}>Skip tour</Button>}
              <Box sx={{ flex: 1 }} />
              {index > 0 && <Button variant="outlined" color="inherit" onClick={() => setIndex(index - 1)}>Back</Button>}
              <Button variant="contained" onClick={() => (isLast ? onClose() : setIndex(index + 1))}>
                {isLast ? 'Finish' : index === 0 ? 'Start tour' : 'Next'}
              </Button>
            </Stack>
          </Paper>
        </TrapFocus>
      </Box>
    </Portal>
  )
}
