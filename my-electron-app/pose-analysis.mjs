const EYE_TOO_CLOSE_RATIO = 1.15
const SHOULDERS_RAISED_RATIO = 0.78
const SHOULDERS_NARROWED_RATIO = 0.85

export function measurePose(landmarks) {
  const visible = (point) =>
    point &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    (point.visibility === undefined || point.visibility >= 0.55)
  const required = [landmarks[2], landmarks[5], landmarks[11], landmarks[12]]
  if (!required.every(visible)) return null

  const eyeSpan = Math.hypot(landmarks[2].x - landmarks[5].x, landmarks[2].y - landmarks[5].y)
  if (!Number.isFinite(eyeSpan) || eyeSpan <= 0) return null

  const eyeY = (landmarks[2].y + landmarks[5].y) / 2
  const shoulderY = (landmarks[11].y + landmarks[12].y) / 2
  const neckGap = (shoulderY - eyeY) / eyeSpan
  const shoulderSpan = Math.abs(landmarks[11].x - landmarks[12].x) / eyeSpan
  if (!Number.isFinite(neckGap) || !Number.isFinite(shoulderSpan) || shoulderSpan <= 0) return null

  return { eyeSpan, neckGap, shoulderSpan }
}

export function evaluatePose(metrics, calibration) {
  if (!metrics || !calibration) {
    return {
      posture: 'unknown',
      eyeTooClose: false,
      shouldersHunched: false,
      eyeRatio: null,
      shoulderRatio: null
    }
  }

  const eyeRatio = metrics.eyeSpan / calibration.eyeSpan
  const neckGapRatio = metrics.neckGap / calibration.neckGap
  const shoulderSpanRatio = metrics.shoulderSpan / calibration.shoulderSpan
  const eyeTooClose = eyeRatio > EYE_TOO_CLOSE_RATIO
  const shouldersHunched =
    neckGapRatio < SHOULDERS_RAISED_RATIO || shoulderSpanRatio < SHOULDERS_NARROWED_RATIO

  return {
    posture: eyeTooClose || shouldersHunched ? 'slouching' : 'upright',
    eyeTooClose,
    shouldersHunched,
    eyeRatio,
    shoulderRatio: Math.min(neckGapRatio, shoulderSpanRatio)
  }
}
