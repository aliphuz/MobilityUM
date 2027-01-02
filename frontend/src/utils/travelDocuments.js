const text = (value) => String(value ?? '').trim()

/** Local calendar date as yyyy-mm-dd, comparable with date input values. */
export const todayIso = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Every passport field is required. Returns { field: message } for the fields that need attention. */
export function validatePassport(values) {
  const errors = {}
  const today = todayIso()
  if (!text(values.firstName)) errors.firstName = 'First name is required.'
  if (!text(values.lastName)) errors.lastName = 'Last name is required.'
  if (!text(values.passportNumber)) errors.passportNumber = 'Passport number is required.'
  else if (!/^[a-z0-9]{6,12}$/i.test(text(values.passportNumber))) errors.passportNumber = 'Passport number must be 6 to 12 letters and digits.'
  if (!text(values.passportNationality)) errors.passportNationality = 'Nationality is required.'
  if (!values.dateOfBirth) errors.dateOfBirth = 'Date of birth is required.'
  else if (values.dateOfBirth >= today || values.dateOfBirth < '1900-01-01') errors.dateOfBirth = 'Please enter a valid date of birth.'
  if (!values.passportExpiry) errors.passportExpiry = 'Expiry date is required.'
  else if (values.passportExpiry <= today) errors.passportExpiry = 'This passport has expired. Please upload a valid passport.'
  if (!text(values.sex)) errors.sex = 'Sex is required.'
  return errors
}

export const isPassportReady = (profile) => Boolean(
  profile?.passportUploaded && profile.passportOcrConfirmed
  && profile.passportNumber && profile.passportNationality && profile.passportExpiry,
)

export const isVisaReady = (profile) => Boolean(profile?.visaUploaded && profile.visaExpiry)

const isExpired = (date) => Boolean(date) && date.slice(0, 10) <= todayIso()

/** What stops this student from applying, or null when nothing does. Mirrors the checks in ApplicationController. */
export function applicationBlocker(profile) {
  if (!profile) return null
  if (!profile.passportUploaded && !profile.visaUploaded) {
    return { title: 'Upload your passport or visa before applying', detail: 'It must remain valid for at least 6 months after the program deadline.' }
  }
  if (profile.passportUploaded && !isPassportReady(profile)) {
    return { title: 'Review your passport details before applying', detail: 'All passport details must be completed and saved in your profile.' }
  }
  if (!profile.passportUploaded && !isVisaReady(profile)) {
    return { title: 'Enter your visa details before applying', detail: 'The visa type and expiry date must be completed in your profile.' }
  }
  if (isExpired(profile.passportExpiry) || isExpired(profile.visaExpiry)) {
    return { title: 'Your passport or visa has expired', detail: 'Please upload a valid document before applying.' }
  }
  return null
}
