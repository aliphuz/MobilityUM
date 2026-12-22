import { Box, Card, CardContent, Grid, Skeleton } from '@mui/material'

/** Placeholder for a page header while data loads. */
export function HeaderSkeleton() {
  return (
    <Box sx={{ mb: 3 }} aria-hidden>
      <Skeleton width={240} height={36} />
      <Skeleton width={360} />
    </Box>
  )
}

/** Placeholder rows for a table. */
export function TableSkeleton({ rows = 5, columns = 4 }) {
  return (
    <Box aria-hidden sx={{ display: 'grid', gap: 1.25 }}>
      <Skeleton variant="rounded" height={36} />
      {Array.from({ length: rows }).map((_, r) => (
        <Box key={r} sx={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 2, px: 1 }}>
          {Array.from({ length: columns }).map((__, c) => <Skeleton key={c} height={24} />)}
        </Box>
      ))}
    </Box>
  )
}

/**
 * Whole-page placeholder: header, optional stat cards, then a content block.
 * Announces "Loading" once for screen readers.
 */
export function PageSkeleton({ stats = 0, blocks = 1 }) {
  return (
    <Box role="status" aria-label="Loading">
      <HeaderSkeleton />
      {stats > 0 && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {Array.from({ length: stats }).map((_, i) => (
            <Grid key={i} size={{ xs: 6, md: 12 / Math.min(stats, 4) }}>
              <Card aria-hidden>
                <CardContent>
                  <Skeleton width="60%" />
                  <Skeleton width={56} height={40} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
      {Array.from({ length: blocks }).map((_, i) => (
        <Card key={i} aria-hidden sx={{ mb: 2 }}>
          <CardContent>
            <Skeleton width={200} height={28} sx={{ mb: 2 }} />
            <TableSkeleton />
          </CardContent>
        </Card>
      ))}
    </Box>
  )
}
