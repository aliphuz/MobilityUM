const MB = 1024 * 1024

// Keep in step with Backend/Application/Services/UploadValidator.cs, which has the final say.
export const FILE_RULES = {
  document: { extensions: ['.pdf', '.jpg', '.jpeg', '.png'], label: 'PDF, JPG or PNG', maxMb: 10 },
  image: { extensions: ['.jpg', '.jpeg', '.png', '.webp'], label: 'JPG, PNG or WebP', maxMb: 5 },
  claim: { extensions: ['.pdf'], label: 'PDF', maxMb: 25 },
  report: { extensions: ['.pdf'], label: 'PDF', maxMb: 50 },
  schedule: { extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.tif', '.tiff', '.bmp'], label: 'PDF, JPG, PNG, TIFF or BMP', maxMb: 20 },
}

export const acceptFor = (rule) => rule.extensions.join(',')
export const fileHint = (rule) => `${rule.label}, up to ${rule.maxMb} MB`

/** Returns an error message, or an empty string when the file can be uploaded. */
export function validateFile(file, rule) {
  if (!file) return 'Please select a file to upload.'
  const name = file.name.toLowerCase()
  if (!rule.extensions.some((extension) => name.endsWith(extension))) {
    return `This file type is not supported. Please upload a ${rule.label} file.`
  }
  if (file.size === 0) return 'The selected file is empty. Please choose another file.'
  if (file.size > rule.maxMb * MB) return `The file exceeds the ${rule.maxMb} MB limit. Please upload a smaller file.`
  return ''
}

/** Reads the chosen file and clears the input, so choosing the same file again still registers. */
export function takeFile(event) {
  const file = event.target.files?.[0] ?? null
  event.target.value = ''
  return file
}
