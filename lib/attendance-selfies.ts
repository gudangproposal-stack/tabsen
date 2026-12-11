export const ATTENDANCE_SELFIE_BUCKET = 'attendance-selfies'

export function getAttendanceSelfiePath(
  companyId: string,
  userId: string,
  date: string,
  event: 'in' | 'out',
  timestamp: number
): string {
  return `${companyId}/${userId}/${date}_${event}_${timestamp}.jpg`
}

export function getLegacyAttendanceSelfiePath(
  companyId: string,
  userId: string,
  date: string
): string {
  return `${companyId}/${userId}/${date}.jpg`
}