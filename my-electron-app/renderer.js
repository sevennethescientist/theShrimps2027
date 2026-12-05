import { FilesetResolver, PoseLandmarker } from './node_modules/@mediapipe/tasks-vision/vision_bundle.mjs'
import { evaluatePose, measurePose } from './pose-analysis.mjs'

const petView = document.querySelector('#pet-view')
const dashboardView = document.querySelector('#dashboard-view')
const petImage = document.querySelector('#pet-image')
const dashboardPetImage = document.querySelector('#dashboard-pet-image')
const cameraVideo = document.querySelector('#camera-video')
const poseCanvas = document.querySelector('#pose-canvas')
const poseContext = poseCanvas.getContext('2d')
const videoPlaceholder = document.querySelector('#video-placeholder')
const cameraToggle = document.querySelector('#camera-toggle')
const calibrateButton = document.querySelector('#calibrate-posture')
const cameraBadge = document.querySelector('#camera-badge')
const cameraMessage = document.querySelector('#camera-message')
const calibrationStatus = document.querySelector('#calibration-status')
const poseMetrics = document.querySelector('#pose-metrics')
const eyeMetric = document.querySelector('#eye-metric')
const eyeDistanceValue = document.querySelector('#eye-distance-value')
const shoulderMetric = document.querySelector('#shoulder-metric')
const shoulderValue = document.querySelector('#shoulder-value')
const poseIndicator = document.querySelector('#pose-indicator')
const poseLabel = document.querySelector('#pose-label')

const tips = [
  'Remember to take a short break every 20 minutes.',
  'Let your shoulders soften away from your ears.',
  'A little movement between tasks can help you reset.',
  'Keep your screen at a comfortable, eye-level height.',
  'Give your eyes a rest by looking into the distance now and then.',
  'Place both feet somewhere comfortable and supported.'
]

const today = new Date()
let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1)
let activity = readActivity()
let calibration = readCalibration()
let stream = null
let landmarker = null
let animationFrame = 0
let lastDetectionAt = 0
let lastLoggedAt = Date.now()
let pendingPostureSeconds = 0
let lastChartRefreshAt = 0
let calibrationActive = false
let calibrationDeadline = 0
let calibrationSamples = []

const dateKey = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function readActivity() {
  const saved = localStorage.getItem('posture-pal-activity')
  if (!saved) return {}

  try {
    const parsed = JSON.parse(saved)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch (error) {
    console.error('Could not read saved posture activity.', error)
  }

  return {}
}

function readCalibration() {
  const saved = localStorage.getItem('posture-pal-calibration')
  if (!saved) return null

  try {
    const parsed = JSON.parse(saved)
    if (
      parsed &&
      Number.isFinite(parsed.eyeSpan) &&
      parsed.eyeSpan > 0 &&
      Number.isFinite(parsed.neckGap) &&
      parsed.neckGap > 0 &&
      Number.isFinite(parsed.shoulderSpan) &&
      parsed.shoulderSpan > 0
    ) {
      return parsed
    }
  } catch (error) {
    console.error('Could not read posture calibration.', error)
  }

  return null
}

function setView(view) {
  const isDashboard = view === 'dashboard'
  petView.hidden = isDashboard
  dashboardView.hidden = !isDashboard
  document.body.classList.toggle('is-dashboard', isDashboard)
}

window.posturePal.onViewChanged(setView)

document.querySelector('#open-dashboard').addEventListener('click', () => {
  window.posturePal.setView('dashboard')
})

document.querySelector('#back-to-pet').addEventListener('click', () => {
  window.posturePal.setView('pet')
})

cameraToggle.addEventListener('click', async () => {
  if (stream) {
    stopMonitoring()
  } else {
    await startMonitoring()
  }
})

calibrateButton.addEventListener('click', startCalibration)

document.querySelector('#previous-month').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
  renderCalendar()
})

document.querySelector('#next-month').addEventListener('click', () => {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
  renderCalendar()
})

document.querySelector('#daily-tip').textContent = tips[Math.floor(Math.random() * tips.length)]
if (calibration) calibrateButton.textContent = 'Recalibrate posture'
calibrationStatus.textContent = calibration
  ? 'Personalized posture checks are ready. Recalibrate whenever you like.'
  : 'Start the camera, sit comfortably upright, then calibrate your checks.'
renderCalendar()
renderChart()

function renderCalendar() {
  const monthLabel = calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  document.querySelector('#calendar-month').textContent = monthLabel

  const daysContainer = document.querySelector('#calendar-days')
  daysContainer.replaceChildren()

  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)
  const dayCount = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate()
  const mondayOffset = (firstDay.getDay() + 6) % 7

  for (let index = 0; index < mondayOffset; index += 1) {
    const blankDay = document.createElement('span')
    blankDay.className = 'calendar-day is-empty'
    blankDay.setAttribute('aria-hidden', 'true')
    daysContainer.append(blankDay)
  }

  for (let day = 1; day <= dayCount; day += 1) {
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day)
    const key = dateKey(date)
    const dayData = activity[key]
    const totalSeconds = dayData ? (dayData.upright || 0) + (dayData.slouch || 0) : 0
    const dayElement = document.createElement('span')
    dayElement.className = 'calendar-day'
    dayElement.textContent = String(day)
    dayElement.setAttribute('aria-label', `${monthLabel} ${day}${totalSeconds ? `, ${Math.floor(totalSeconds / 60)} minutes of posture activity` : ', no posture activity'}`)
    if (totalSeconds > 0) {
      dayElement.classList.add('has-activity')
      dayElement.title = `${Math.floor(totalSeconds / 60)} minutes tracked`
    }
    if (key === dateKey(today)) dayElement.classList.add('is-today')
    daysContainer.append(dayElement)
  }
}

function renderChart() {
  const chart = document.querySelector('#posture-chart')
  chart.replaceChildren()
  const days = []

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
    const dayData = activity[dateKey(date)] || { upright: 0, slouch: 0 }
    const upright = Number(dayData.upright) || 0
    const slouch = Number(dayData.slouch) || 0
    const total = upright + slouch
    const percent = total ? Math.round((upright / total) * 100) : 0
    days.push({ date, total, percent })

    const day = document.createElement('div')
    day.className = 'chart-day'
    day.setAttribute('aria-label', `${date.toLocaleDateString(undefined, { weekday: 'long' })}: ${total ? `${percent}% upright` : 'no data'}`)

    const track = document.createElement('div')
    track.className = 'chart-track'
    const bar = document.createElement('div')
    bar.className = 'chart-bar'
    bar.style.height = `${percent}%`
    track.append(bar)

    const label = document.createElement('span')
    label.className = 'chart-day-label'
    label.textContent = date.toLocaleDateString(undefined, { weekday: 'short' })
    day.append(track, label)
    chart.append(day)
  }

  const recordedDays = days.filter((day) => day.total > 0)
  const summary = document.querySelector('#weekly-summary')
  if (!recordedDays.length) {
    summary.textContent = 'Start a posture check to build your history.'
  } else {
    const total = recordedDays.reduce((sum, day) => sum + day.total, 0)
    const upright = recordedDays.reduce((sum, day) => sum + (day.total * day.percent / 100), 0)
    summary.textContent = `${Math.round((upright / total) * 100)}% upright across ${recordedDays.length} active ${recordedDays.length === 1 ? 'day' : 'days'}`
  }
}

function updatePosture(posture, message) {
  const isUpright = posture === 'upright'
  const isSlouching = posture === 'slouching'
  const image = isSlouching ? 'assets/shrimp_mockup.svg' : 'assets/seahorse_mockup.svg'
  petImage.src = image
  petImage.alt = isSlouching ? 'Your shrimp companion, reminding you to reset your posture' : 'Your seahorse companion'
  dashboardPetImage.src = image
  poseLabel.textContent = message
  poseIndicator.classList.toggle('is-warning', isSlouching)

  const companionCopy = document.querySelector('#companion-copy')
  if (isUpright) {
    companionCopy.textContent = 'Looking comfortable. Keep taking little breaks as you work.'
  } else if (isSlouching) {
    companionCopy.textContent = 'Your shrimp is here as a gentle reminder to sit comfortably and reset.'
  } else if (message === 'Calibrate posture' || !calibration) {
    companionCopy.textContent = 'Sit comfortably upright, then calibrate in the camera panel to personalize your checks.'
  } else if (message === 'Ready when you are') {
    companionCopy.textContent = 'Start the camera check whenever you are ready.'
  } else {
    companionCopy.textContent = 'Move your head and shoulders into view so your pal can check in.'
  }
}

function updatePoseIndicators(metrics, evaluation) {
  if (!metrics) {
    eyeDistanceValue.textContent = 'Not detected'
    shoulderValue.textContent = 'Not detected'
    eyeMetric.classList.remove('is-good', 'is-warning')
    shoulderMetric.classList.remove('is-good', 'is-warning')
    return
  }

  if (!calibration) {
    eyeDistanceValue.textContent = 'Calibrate'
    shoulderValue.textContent = 'Calibrate'
    eyeMetric.classList.remove('is-good', 'is-warning')
    shoulderMetric.classList.remove('is-good', 'is-warning')
    return
  }

  const eyePercent = Math.round(evaluation.eyeRatio * 100)
  eyeDistanceValue.textContent = evaluation.eyeTooClose
    ? `Too close · ${eyePercent}%`
    : `${eyePercent}% baseline`
  shoulderValue.textContent = evaluation.shouldersHunched ? 'Hunched' : 'Relaxed'
  eyeMetric.classList.toggle('is-warning', evaluation.eyeTooClose)
  eyeMetric.classList.toggle('is-good', !evaluation.eyeTooClose)
  shoulderMetric.classList.toggle('is-warning', evaluation.shouldersHunched)
  shoulderMetric.classList.toggle('is-good', !evaluation.shouldersHunched)
}

function drawPoseOverlay(landmarks, evaluation) {
  const width = cameraVideo.videoWidth
  const height = cameraVideo.videoHeight
  if (!width || !height) return

  if (poseCanvas.width !== width || poseCanvas.height !== height) {
    poseCanvas.width = width
    poseCanvas.height = height
  }
  poseContext.clearRect(0, 0, width, height)
  if (!landmarks) return

  const point = (index) => ({
    x: (1 - landmarks[index].x) * width,
    y: landmarks[index].y * height
  })
  const eyeLeft = point(2)
  const eyeRight = point(5)
  const shoulderLeft = point(11)
  const shoulderRight = point(12)
  const lineWidth = Math.max(2, width / 320)
  const drawLine = (first, second, color, dashed = false) => {
    poseContext.beginPath()
    poseContext.setLineDash(dashed ? [lineWidth * 2, lineWidth * 2] : [])
    poseContext.moveTo(first.x, first.y)
    poseContext.lineTo(second.x, second.y)
    poseContext.strokeStyle = color
    poseContext.lineWidth = lineWidth
    poseContext.stroke()
  }
  const drawPoint = (position, color) => {
    poseContext.beginPath()
    poseContext.arc(position.x, position.y, lineWidth * 2.4, 0, Math.PI * 2)
    poseContext.fillStyle = 'rgba(5, 23, 34, 0.88)'
    poseContext.fill()
    poseContext.strokeStyle = color
    poseContext.lineWidth = lineWidth
    poseContext.stroke()
  }

  const eyeColor = evaluation.eyeTooClose ? '#f0bf77' : '#73e1d0'
  const shoulderColor = evaluation.shouldersHunched ? '#f0bf77' : '#73e1d0'
  const eyeCenter = { x: (eyeLeft.x + eyeRight.x) / 2, y: (eyeLeft.y + eyeRight.y) / 2 }
  const shoulderCenter = { x: (shoulderLeft.x + shoulderRight.x) / 2, y: (shoulderLeft.y + shoulderRight.y) / 2 }

  drawLine(eyeLeft, eyeRight, eyeColor)
  drawLine(shoulderLeft, shoulderRight, shoulderColor)
  drawLine(eyeCenter, shoulderCenter, 'rgba(224, 245, 245, 0.7)', true)
  ;[eyeLeft, eyeRight].forEach((position) => drawPoint(position, eyeColor))
  ;[shoulderLeft, shoulderRight].forEach((position) => drawPoint(position, shoulderColor))
}

function startCalibration() {
  if (!stream || !landmarker || calibrationActive) return

  calibrationSamples = []
  calibrationActive = true
  calibrationDeadline = Date.now() + 3000
  calibrateButton.disabled = true
  calibrateButton.textContent = 'Calibrating…'
  calibrationStatus.textContent = 'Sit upright, face the camera, and hold still for 3 seconds.'
}

function collectCalibrationSample(metrics) {
  if (!calibrationActive) return
  if (metrics) calibrationSamples.push(metrics)
  if (Date.now() >= calibrationDeadline) finishCalibration()
}

function finishCalibration() {
  calibrationActive = false
  calibrateButton.disabled = false
  calibrateButton.textContent = calibration ? 'Recalibrate posture' : 'Calibrate posture'

  if (calibrationSamples.length < 8) {
    calibrationStatus.textContent = 'Could not see your eyes and shoulders clearly. Adjust the camera and try again.'
    calibrationSamples = []
    return
  }

  const median = (values) => {
    const sorted = values.slice().sort((first, second) => first - second)
    return sorted[Math.floor(sorted.length / 2)]
  }
  const nextCalibration = {
    eyeSpan: median(calibrationSamples.map((sample) => sample.eyeSpan)),
    neckGap: median(calibrationSamples.map((sample) => sample.neckGap)),
    shoulderSpan: median(calibrationSamples.map((sample) => sample.shoulderSpan)),
    calibratedAt: new Date().toISOString()
  }
  calibrationSamples = []

  if (nextCalibration.neckGap <= 0) {
    calibrationStatus.textContent = 'Keep your shoulders below your eyes and try calibrating again.'
    return
  }

  try {
    localStorage.setItem('posture-pal-calibration', JSON.stringify(nextCalibration))
  } catch (error) {
    console.error('Could not save posture calibration.', error)
    calibrationStatus.textContent = 'Could not save calibration on this device. Please try again.'
    return
  }

  calibration = nextCalibration
  calibrateButton.textContent = 'Recalibrate posture'
  calibrationStatus.textContent = 'Calibration saved. Eye distance and shoulder position will be checked against this posture.'
}

async function startMonitoring() {
  if (stream) return

  cameraToggle.disabled = true
  cameraMessage.textContent = 'Requesting camera access…'
  cameraBadge.textContent = 'Starting…'
  cameraBadge.classList.remove('is-active')

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access is not available in this environment.')
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
    })

    cameraVideo.srcObject = stream
    await cameraVideo.play()
    videoPlaceholder.hidden = true
    cameraVideo.classList.add('is-visible')
    cameraMessage.textContent = 'Loading the on-device posture model…'

    const vision = await FilesetResolver.forVisionTasks(
      new URL('./node_modules/@mediapipe/tasks-vision/wasm/', window.location.href).href
    )
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: new URL('./assets/pose_landmarker_lite.task', window.location.href).href,
        delegate: 'CPU'
      },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5
    })

    cameraToggle.textContent = 'Stop camera'
    cameraBadge.textContent = 'Monitoring'
    cameraBadge.classList.add('is-active')
    cameraMessage.textContent = 'Keep your eyes and both shoulders visible for accurate tracking.'
    calibrateButton.disabled = false
    poseMetrics.hidden = false
    lastLoggedAt = Date.now()
    pendingPostureSeconds = 0
    animationFrame = requestAnimationFrame(detectPose)
  } catch (error) {
    stopCameraTracks()
    calibrateButton.disabled = true
    updatePoseIndicators(null, null)
    cameraMessage.textContent = getCameraErrorMessage(error)
    cameraBadge.textContent = 'Camera unavailable'
    poseLabel.textContent = 'Not monitoring'
    console.error('Could not start the posture camera.', error)
  } finally {
    cameraToggle.disabled = false
  }
}

function detectPose(timestamp) {
  if (!stream || !landmarker) return

  if (timestamp - lastDetectionAt >= 180 && cameraVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
    lastDetectionAt = timestamp
    try {
      const result = landmarker.detectForVideo(cameraVideo, timestamp)
      const landmarks = result.landmarks[0]
      if (!landmarks) {
        drawPoseOverlay(null, null)
        updatePoseIndicators(null, null)
        collectCalibrationSample(null)
        updatePosture('unknown', 'Move into view')
        recordPosture('unknown')
      } else {
        const metrics = measurePose(landmarks)
        const evaluation = evaluatePose(metrics, calibration)
        drawPoseOverlay(metrics ? landmarks : null, evaluation)
        updatePoseIndicators(metrics, evaluation)
        collectCalibrationSample(metrics)

        if (!metrics) {
          updatePosture('unknown', 'Move into view')
        } else if (!calibration) {
          updatePosture('unknown', 'Calibrate posture')
        } else {
          const issues = []
          if (evaluation.eyeTooClose) issues.push('Eyes too close')
          if (evaluation.shouldersHunched) issues.push('Shoulders hunched')
          updatePosture(evaluation.posture, issues.length ? issues.join(' · ') : 'Posture looks good')
        }
        recordPosture(evaluation.posture)
      }
    } catch (error) {
      calibrationActive = false
      calibrateButton.disabled = true
      calibrateButton.textContent = calibration ? 'Recalibrate posture' : 'Calibrate posture'
      calibrationStatus.textContent = 'Calibration stopped because pose detection failed.'
      console.error('Pose detection failed.', error)
      cameraMessage.textContent = 'Pose detection stopped. Please stop and restart the camera.'
      cameraBadge.textContent = 'Detection error'
      return
    }
  }

  animationFrame = requestAnimationFrame(detectPose)
}

function recordPosture(posture) {
  const now = Date.now()
  pendingPostureSeconds += Math.min(now - lastLoggedAt, 1000) / 1000
  lastLoggedAt = now

  if (posture !== 'upright' && posture !== 'slouching') {
    pendingPostureSeconds = 0
    return
  }

  const seconds = Math.floor(pendingPostureSeconds)
  if (seconds < 1) return
  pendingPostureSeconds -= seconds

  const key = dateKey(new Date())
  if (!activity[key]) activity[key] = { upright: 0, slouch: 0 }
  const bucket = posture === 'upright' ? 'upright' : 'slouch'
  activity[key][bucket] = (Number(activity[key][bucket]) || 0) + seconds
  localStorage.setItem('posture-pal-activity', JSON.stringify(activity))

  if (now - lastChartRefreshAt >= 60000) {
    renderCalendar()
    renderChart()
    lastChartRefreshAt = now
  }
}

function stopCameraTracks() {
  if (stream) {
    stream.getTracks().forEach((track) => track.stop())
    stream = null
  }
  cameraVideo.pause()
  cameraVideo.srcObject = null
  cameraVideo.classList.remove('is-visible')
  videoPlaceholder.hidden = false
  poseMetrics.hidden = true
  poseContext.clearRect(0, 0, poseCanvas.width, poseCanvas.height)
}

function stopMonitoring() {
  cancelAnimationFrame(animationFrame)
  animationFrame = 0
  if (landmarker) {
    landmarker.close()
    landmarker = null
  }
  calibrationActive = false
  calibrationSamples = []
  calibrateButton.disabled = true
  calibrateButton.textContent = calibration ? 'Recalibrate posture' : 'Calibrate posture'
  stopCameraTracks()
  cameraToggle.textContent = 'Start camera'
  cameraBadge.textContent = 'Camera off'
  cameraBadge.classList.remove('is-active')
  cameraMessage.textContent = 'Start the camera to calibrate your position and begin tracking.'
  calibrationStatus.textContent = calibration
    ? 'Personalized posture checks are ready. Recalibrate whenever you like.'
    : 'Start the camera, sit comfortably upright, then calibrate your checks.'
  poseLabel.textContent = 'Not monitoring'
  updatePoseIndicators(null, null)
  updatePosture('unknown', 'Ready when you are')
}

function getCameraErrorMessage(error) {
  if (error && error.name === 'NotAllowedError') {
    return 'Camera permission was denied. Allow camera access in system settings, then try again.'
  }
  if (error && error.name === 'NotFoundError') {
    return 'No camera was found. Connect a camera and try again.'
  }
  if (error && error.name === 'NotReadableError') {
    return 'The camera is busy in another app. Close that app and try again.'
  }
  return error instanceof Error ? error.message : 'Camera setup failed. Please try again.'
}
