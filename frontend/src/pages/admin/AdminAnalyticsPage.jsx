import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts'
import api from '../../api/axios'
import {
  Box, Typography, Grid, Alert, Table, TableBody, TableCell, TableHead,
  TableRow, Chip, Card, CardContent, TableContainer, Stack,
} from '@mui/material'
import AssignmentIcon from '@mui/icons-material/AssignmentOutlined'
import CheckCircleIcon from '@mui/icons-material/CheckCircleOutlined'
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty'
import CancelIcon from '@mui/icons-material/CancelOutlined'

import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import EmptyState from '../../components/EmptyState'
import { PageSkeleton } from '../../components/Skeletons'
import CreateAccountCard from '../../components/admin/CreateAccountCard'
import { tokens } from '../../theme'

const chartTick = { fontSize: 12, fill: tokens.inkMuted }
const tooltipStyle = {
  contentStyle: { borderRadius: 6, border: `1px solid ${tokens.line}`, fontSize: 13, boxShadow: 'none' },
  cursor: { fill: tokens.canvas },
}

function ChartCard({ title, children, height = 300 }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Typography variant="h3" component="h2" sx={{ fontSize: 15, mb: 2 }}>{title}</Typography>
        <Box sx={{ height }}>{children}</Box>
      </CardContent>
    </Card>
  )
}

export default function AdminAnalyticsPage() {
  const { data: applications = [], isLoading } = useQuery({
    queryKey: ['adminapps'],
    queryFn: () => api.get('/applications').then(r => r.data),
  })
  // Read the clock once per mount, not on every render.
  const [now] = useState(() => Date.now())

  const counts = applications.reduce((acc, a) => {
    acc[a.status] = (acc[a.status] || 0) + 1
    return acc
  }, {})

  const pieData = [
    { name: 'Approved', value: counts['Approved'] || 0, color: tokens.success },
    { name: 'Pending TDHEP review', value: counts['Pending_TDHEP'] || 0, color: tokens.warning },
    { name: 'Pending advisor review', value: counts['Pending_AcademicAdvisor'] || 0, color: tokens.info },
    { name: 'Rejected', value: counts['Rejected'] || 0, color: tokens.error },
  ].filter(d => d.value > 0)

  const countryData = Object.entries(
    applications.reduce((acc, a) => {
      acc[a.destinationCountry] = (acc[a.destinationCountry] || 0) + 1
      return acc
    }, {})
  ).map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const pendingApps = applications.filter(a => a.status === 'Pending_TDHEP')

  if (isLoading) return <PageSkeleton stats={4} />

  return (
    <>
      <PageHeader title="Analytics" subtitle="Applications across all mobility programs." />

      <Stack spacing={3}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Total applications" value={applications.length} icon={AssignmentIcon} />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Approved" value={counts['Approved'] || 0} accentColor="success.main" icon={CheckCircleIcon} />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Pending TDHEP" value={counts['Pending_TDHEP'] || 0} accentColor="warning.main" icon={HourglassEmptyIcon} />
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <StatCard label="Rejected" value={counts['Rejected'] || 0} accentColor="error.main" icon={CancelIcon} />
          </Grid>
        </Grid>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 5 }}>
            <ChartCard title="Applications by status">
              {pieData.length === 0 ? (
                <EmptyState compact title="No applications yet" />
              ) : (
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'center', height: '100%', gap: 2 }}>
                  <Box sx={{ flex: 1, width: '100%', height: { xs: 200, sm: '100%' } }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="90%" paddingAngle={1} stroke="none">
                          {pieData.map(entry => <Cell key={entry.name} fill={entry.color} />)}
                        </Pie>
                        <Tooltip {...tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                  </Box>
                  <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1, minWidth: 150 }}>
                    {pieData.map(d => (
                      <Box component="li" key={d.name} sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13.5 }}>
                        <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: d.color, flexShrink: 0 }} />
                        <Box component="span" sx={{ color: tokens.inkMuted, flex: 1 }}>{d.name}</Box>
                        <Box component="span" sx={{ fontWeight: 600 }}>{d.value}</Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              )}
            </ChartCard>
          </Grid>

          <Grid size={{ xs: 12, md: 7 }}>
            <ChartCard title="Top destinations">
              {countryData.length === 0 ? (
                <EmptyState compact title="No destinations yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={countryData} layout="vertical" margin={{ left: 0, right: 16, top: 0, bottom: 0 }} barCategoryGap="28%">
                    <CartesianGrid horizontal={false} stroke={tokens.line} />
                    <XAxis type="number" allowDecimals={false} tick={chartTick} axisLine={false} tickLine={false} />
                    <YAxis dataKey="name" type="category" tick={chartTick} width={100} axisLine={false} tickLine={false} />
                    <Tooltip {...tooltipStyle} />
                    <Bar dataKey="count" name="Applications" fill={tokens.primary} radius={[0, 3, 3, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
          </Grid>
        </Grid>

        {pendingApps.length === 0 ? (
          <Alert severity="success">No applications are awaiting TDHEP review.</Alert>
        ) : (
          <Card>
            <CardContent>
              <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>Awaiting TDHEP review</Typography>
              <Typography variant="body2" sx={{ color: tokens.inkMuted, mt: 0.25, mb: 2 }}>
                {pendingApps.length} application{pendingApps.length !== 1 ? 's' : ''}. Applications waiting more than 7 days are marked overdue.
              </Typography>
              <TableContainer sx={{ border: `1px solid ${tokens.line}`, borderRadius: '6px' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {['Student', 'Program', 'Destination', 'Submitted', 'Waiting'].map(h => (
                        <TableCell key={h}>{h}</TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pendingApps.map(a => {
                      const days = Math.floor((now - new Date(a.submittedAt)) / 86400000)
                      return (
                        <TableRow key={a.id} hover>
                          <TableCell sx={{ fontWeight: 500 }}>{a.studentName}</TableCell>
                          <TableCell>{a.programName}</TableCell>
                          <TableCell>{a.destinationCountry}</TableCell>
                          <TableCell>{new Date(a.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                          <TableCell>
                            <Chip
                              label={days > 7 ? `${days} days, overdue` : `${days} days`}
                              size="small"
                              variant="outlined"
                              color={days > 7 ? 'error' : days > 4 ? 'warning' : 'default'}
                            />
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        )}

        <CreateAccountCard />
      </Stack>
    </>
  )
}
