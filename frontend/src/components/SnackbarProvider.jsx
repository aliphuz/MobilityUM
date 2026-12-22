import { createContext, useCallback, useContext, useState } from 'react'
import { Snackbar, Alert } from '@mui/material'

const NotifyContext = createContext(() => {})

/**
 * App-wide toast. Replaces window.alert().
 *   const notify = useNotify()
 *   notify('Application submitted')            // success
 *   notify('Upload failed. Try again.', 'error')
 */
export function SnackbarProvider({ children }) {
  const [queue, setQueue] = useState([])
  const current = queue[0]

  const notify = useCallback((message, severity = 'success') => {
    const text = typeof message === 'string' ? message : message?.message || String(message)
    setQueue(q => [...q, { key: Date.now() + Math.random(), message: text, severity }])
  }, [])

  const handleClose = (_, reason) => {
    if (reason === 'clickaway') return
    setQueue(q => q.slice(1))
  }


  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={current?.key}
        open={Boolean(current)}
        autoHideDuration={current?.severity === 'error' ? 8000 : 5000}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {current ? (
          <Alert
            onClose={handleClose}
            severity={current.severity}
            variant="filled"
            role={current.severity === 'error' ? 'alert' : 'status'}
            sx={{ width: '100%', maxWidth: 560, alignItems: 'center', boxShadow: 3 }}
          >
            {current.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </NotifyContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useNotify = () => useContext(NotifyContext)
