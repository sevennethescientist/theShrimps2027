import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluatePose, measurePose } from '../pose-analysis.mjs'

function makeLandmarks() {
  const landmarks = Array.from({ length: 13 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }))
  landmarks[2] = { x: 0.45, y: 0.25, visibility: 1 }
  landmarks[5] = { x: 0.55, y: 0.25, visibility: 1 }
  landmarks[11] = { x: 0.4, y: 0.5, visibility: 1 }
  landmarks[12] = { x: 0.6, y: 0.5, visibility: 1 }
  return landmarks
}

test('measures eye span and neck gap from visible eye and shoulder landmarks', () => {
  const metrics = measurePose(makeLandmarks())

  assert.ok(metrics)
  assert.ok(metrics.eyeSpan > 0)
  assert.ok(metrics.neckGap > 0)
  assert.ok(metrics.shoulderSpan > 0)
})

test('reports eyes too close when eye span exceeds the calibrated baseline', () => {
  const baseline = { eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 2 }
  const result = evaluatePose({ eyeSpan: 0.12, neckGap: 3, shoulderSpan: 2 }, baseline)

  assert.equal(result.eyeTooClose, true)
  assert.equal(result.shouldersHunched, false)
  assert.equal(result.posture, 'slouching')
})

test('accepts a measured pose that matches the saved baseline', () => {
  const baseline = { eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 2 }
  const result = evaluatePose(baseline, baseline)

  assert.equal(result.posture, 'upright')
  assert.equal(result.eyeTooClose, false)
  assert.equal(result.shouldersHunched, false)
})

test('reports hunched shoulders when eye-to-shoulder gap shrinks from calibration', () => {
  const baseline = { eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 2 }
  const result = evaluatePose({ eyeSpan: 0.1, neckGap: 1.8, shoulderSpan: 2 }, baseline)

  assert.equal(result.eyeTooClose, false)
  assert.equal(result.shouldersHunched, true)
  assert.equal(result.posture, 'slouching')
})

test('reports hunched shoulders when shoulder span narrows from calibration', () => {
  const baseline = { eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 2 }
  const result = evaluatePose({ eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 1.6 }, baseline)

  assert.equal(result.shouldersHunched, true)
  assert.equal(result.posture, 'slouching')
})

test('does not classify a pose before calibration or when landmarks are unclear', () => {
  const landmarks = makeLandmarks()
  landmarks[2].visibility = 0.2

  assert.equal(measurePose(landmarks), null)
  assert.equal(evaluatePose({ eyeSpan: 0.1, neckGap: 2.5, shoulderSpan: 2 }, null).posture, 'unknown')
})
