import { useState } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Layout from '../../components/Layout'
import api from '../../api/axios'
import {
  Box, Typography, Card, CardContent, Grid, Button,
  Chip, TextField, MenuItem, Paper, Skeleton, InputAdornment,
} from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import PeopleAltIcon from '@mui/icons-material/PeopleAlt'
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import DownloadIcon from '@mui/icons-material/Download'
import PeopleIcon from '@mui/icons-material/PeopleOutlined'
import { DataGrid, GridToolbarContainer, GridToolbarExport } from '@mui/x-data-grid'

import PageHeader from '../../components/PageHeader'
import StatCard from '../../components/StatCard'
import EmptyState from '../../components/EmptyState'
import { useNotify } from '../../components/SnackbarProvider'
import { tokens } from '../../theme'

const formatDate = (v) => new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function MobilityDashboard() {
  return (
    <Layout>
      <Routes>
        <Route index element={<AcceptedStudentsPage />} />
      </Routes>
    </Layout>
  )
}

function CustomToolbar() {
  return (
    <GridToolbarContainer sx={{ px: 1.5, py: 1, borderBottom: `1px solid ${tokens.line}` }}>
      <GridToolbarExport />
    </GridToolbarContainer>
  )
}

function AcceptedStudentsPage() {
  const [selectedProgram, setSelectedProgram] = useState(null)
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState(false)
  const notify = useNotify()

  const { data: programs = [], isLoading: loadingPrograms } = useQuery({
    queryKey: ['programs'],
    queryFn: () => api.get('/programs').then(r => r.data),
  })

  const { data: programDetails, isLoading: loadingDetails } = useQuery({
    queryKey: ['program-students', selectedProgram],
    queryFn: () => api.get(`/programs/${selectedProgram}/students`).then(r => r.data),
    enabled: !!selectedProgram,
  })

  const handleExport = async () => {
    if (!selectedProgram) return;
    try {
      setExporting(true)
      const response = await api.get(`/programs/${selectedProgram}/export`, {
        responseType: 'blob'
      })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      const contentDisposition = response.headers['content-disposition'] || ''
      const fileNameMatch = contentDisposition.match(/filename="?(.*?)"?$/)
      link.setAttribute('download', fileNameMatch?.[1] || 'accepted-students.xlsx')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      notify('The export could not be downloaded. Please try again.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const filteredStudents = programDetails?.students?.filter(s =>
    s.studentName.toLowerCase().includes(search.toLowerCase()) ||
    s.studentEmail.toLowerCase().includes(search.toLowerCase()) ||
    (s.matricNumber || '').toLowerCase().includes(search.toLowerCase())
  ) || []

  const rows = filteredStudents.map((s, index) => ({
    id: s.applicationId || index,
    ...s
  }))

  const sixMonths = 6 * 30 * 24 * 60 * 60 * 1000

  const columns = [
    {
      field: 'rowNo',
      headerName: 'No.',
      width: 60,
      sortable: false,
      filterable: false,
      renderCell: (params) => params.api.getAllRowIds().indexOf(params.id) + 1,
    },
    { field: 'studentName', headerName: 'Name', width: 180 },
    { field: 'studentEmail', headerName: 'Email', width: 200 },
    { field: 'matricNumber', headerName: 'Matric number', width: 120 },
    { field: 'faculty', headerName: 'Faculty', width: 150 },
    { field: 'programme', headerName: 'Programme of study', width: 180 },
    { field: 'phoneNumber', headerName: 'Phone', width: 130 },
    { field: 'passportNumber', headerName: 'Passport number', width: 130 },
    {
      field: 'passportExpiry',
      headerName: 'Passport expiry',
      width: 160,
      renderCell: (params) => {
        if (!params.value) return '—'
        const date = new Date(params.value)
        const isNearExpiry = date - new Date() < sixMonths
        return (
          <Chip
            label={formatDate(date)}
            size="small"
            variant="outlined"
            color={isNearExpiry ? 'error' : 'default'}
          />
        )
      }
    },
    {
      field: 'visaExpiry',
      headerName: 'Visa expiry',
      width: 160,
      renderCell: (params) => {
        if (!params.value) return '—'
        const date = new Date(params.value)
        const isNearExpiry = date - new Date() < sixMonths
        return (
          <Chip
            label={formatDate(date)}
            size="small"
            variant="outlined"
            color={isNearExpiry ? 'error' : 'default'}
          />
        )
      }
    }
  ]

  return (
    <>
      <PageHeader
        title="Accepted students"
        subtitle="Students accepted to your university’s mobility programs."
      />
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <TextField
          select
          data-tour="partner-program"
          label="Program"
          value={selectedProgram ?? ''}
          onChange={(e) => setSelectedProgram(e.target.value)}
          disabled={loadingPrograms || programs.length === 0}
          helperText={loadingPrograms ? 'Loading programs…' : undefined}
          sx={{ width: { xs: '100%', sm: 420 } }}
        >
          {programs.map(p => (
            <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
          ))}
        </TextField>

        {selectedProgram && programDetails && (
          <>
            <Grid container spacing={2}>
              <Grid size={{ xs: 6, sm: 4 }}>
                <StatCard
                  label="Accepted"
                  value={programDetails.totalAccepted}
                  icon={PeopleAltIcon}
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }}>
                <StatCard
                  label="Places"
                  value={programDetails.program?.quota || 0}
                  icon={FormatListNumberedIcon}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <StatCard
                  label="Places left"
                  value={Math.max(0, (programDetails.program?.quota || 0) - programDetails.totalAccepted)}
                  accentColor="warning.main"
                  icon={EventAvailableIcon}
                />
              </Grid>
            </Grid>

            {/* Students DataGrid Card */}
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1.5 }}>
                  <Typography variant="h3" component="h2" sx={{ fontSize: 15 }}>
                    Students ({filteredStudents.length})
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', sm: 'auto' } }}>
                    <TextField
                      placeholder="Name, email or matric number"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      slotProps={{
                        htmlInput: { 'aria-label': 'Search students' },
                        input: { startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18 }} /></InputAdornment> },
                      }}
                      sx={{ width: { xs: '100%', sm: 280 } }}
                    />
                    <Button
                      variant="outlined"
                      color="inherit"
                      startIcon={<DownloadIcon />}
                      onClick={handleExport}
                      loading={exporting}
                    >
                      Export to Excel
                    </Button>
                  </Box>
                </Box>

                {!loadingDetails && rows.length === 0 && (
                  <EmptyState
                    compact
                    title={search ? 'No students match this search' : 'No students accepted yet'}
                    description={search ? 'Try a different name, email or matric number.' : 'Accepted students appear here once TDHEP approves them.'}
                  />
                )}

                {!loadingDetails && rows.length > 0 && (
                  <Paper variant="outlined" sx={{ height: 500, width: '100%', overflow: 'hidden' }}>
                    <DataGrid
                      rows={rows}
                      columns={columns}
                      initialState={{
                        pagination: {
                          paginationModel: { page: 0, pageSize: 10 },
                        },
                      }}
                      pageSizeOptions={[10, 20]}
                      disableRowSelectionOnClick
                      slots={{ toolbar: CustomToolbar }}
                      sx={{ border: 'none' }}
                    />
                  </Paper>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {selectedProgram && loadingDetails && (
          <Box aria-hidden>
            <Skeleton variant="rounded" height={96} sx={{ mb: 2 }} />
            <Skeleton variant="rounded" height={360} />
          </Box>
        )}

        {!selectedProgram && !loadingPrograms && (
          <EmptyState
            icon={PeopleIcon}
            title={programs.length === 0 ? 'No programs yet' : 'Select a program'}
            description={programs.length === 0 ? 'Programs appear here once TDHEP publishes them.' : 'Select a program above to see its accepted students.'}
          />
        )}
      </Box>
    </>
  )
}