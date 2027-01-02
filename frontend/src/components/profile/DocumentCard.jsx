import { useState } from 'react'
import { Alert, Box, Button, Card, CardContent, Chip, Link, Stack, Typography } from '@mui/material'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import { tokens } from '../../theme'
import { FILE_RULES, acceptFor, fileHint, takeFile, validateFile } from '../../utils/files'

const formatDate = (v) => new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Selects, checks and uploads one profile document. `onUpload` rejects with a message when the server refuses it. */
export default function DocumentCard({
  title, icon: Icon, hint, uploaded, needsReview, expiry, expiresSoon, fileUrl, onUpload, tourId,
}) {
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const name = title.toLowerCase()
  const rule = FILE_RULES.document

  const handleSelect = (event) => {
    const selected = takeFile(event)
    if (!selected) return
    const problem = validateFile(selected, rule)
    setError(problem)
    setFile(problem ? null : selected)
  }

  const handleUpload = async () => {
    setError('')
    setUploading(true)
    try {
      await onUpload(file)
    } catch (problem) {
      setError(problem.message)
    }
    setFile(null)
    setUploading(false)
  }

  const status = !uploaded
    ? { color: 'default', label: 'Not uploaded' }
    : needsReview
      ? { color: 'warning', label: 'Details required' }
      : { color: 'success', label: 'Uploaded' }

  return (
    <Card component="section" aria-label={title} data-tour={tourId} sx={{ height: '100%' }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Icon aria-hidden sx={{ fontSize: 20, color: tokens.inkMuted }} />
          <Typography variant="h3" sx={{ fontSize: 15 }}>{title}</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{hint}</Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2, flexWrap: 'wrap', rowGap: 0.5 }}>
          <Chip size="small" variant="outlined" color={status.color} label={status.label} />
          {expiry && (
            <Typography variant="caption" color={expiresSoon ? 'warning.main' : 'text.secondary'}>
              Expires {formatDate(expiry)}
            </Typography>
          )}
        </Stack>
        {expiresSoon && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            This document expires within 6 months. Please renew it before applying.
          </Alert>
        )}

        <Stack spacing={1}>
          <Button variant="outlined" color="inherit" component="label" startIcon={<UploadFileIcon />} disabled={uploading}>
            {file || uploaded ? `Choose a new ${name} file` : `Choose ${name} file`}
            <input type="file" hidden accept={acceptFor(rule)} aria-label={`${title} file`} onChange={handleSelect} />
          </Button>
          <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
            {file ? file.name : fileHint(rule)}
          </Typography>
          <Button variant="contained" disabled={!file} loading={uploading} onClick={handleUpload}>
            Upload {name}
          </Button>
          <Box aria-live="polite">
            {uploading && (
              <Typography variant="caption" color="text.secondary">
                Verifying your document. This may take up to a minute.
              </Typography>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Box>
        </Stack>

        {fileUrl && (
          <Link href={fileUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ display: 'inline-block', mt: 1.5 }}>
            View current file
          </Link>
        )}
      </CardContent>
    </Card>
  )
}
