// Slides of the builder, in order:
//   0       the finished build (turntable, description, mini game) — shown first
//   1       the parts, all on the tray
//   2..N+1  action steps 1..N
// The URL's `step` parameter is the action step (0 = parts); no parameter
// means the finished build.

export const FINISHED = 0
export const PARTS = 1

/** Action step shown by a slide (0 = parts), or null for the finished build. */
export const stepOfSlide = (slide: number): number | null => (slide === FINISHED ? null : slide - 1)

/** Slide for an action step (null = finished build). */
export const slideOfStep = (step: number | null, stepCount: number): number =>
  step === null ? FINISHED : Math.max(0, Math.min(stepCount, Math.round(step))) + 1

/** How many action steps are built on a slide: everything on the finished build. */
export const builtSteps = (slide: number, stepCount: number): number => (slide === FINISHED ? stepCount : slide - 1)
