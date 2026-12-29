import { setup } from './stage.js'

// One shared WebGL context for the live timer, the practice dialog and the reel.
const canvas = document.createElement('canvas')
let stage,
  loading,
  failed = false
const defaults = (id) =>
  [2, 3, 5, 6, 27, 4, 37, 36, 32].includes(id) ? 90 : [10, 39].includes(id) ? 0 : 45
function load() {
  if (loading || failed) return
  loading = setup(canvas)
    .then((s) => {
      stage = s
      stage.resize(900, 600)
      window.dispatchEvent(new Event('trainerready'))
    })
    .catch(disable)
}
function disable() {
  failed = true
  stage = null
  window.dispatchEvent(new Event('trainerready'))
}
canvas.addEventListener('webglcontextlost', disable)
function render(ctx, pose, guide, angle) {
  if (!stage) {
    load()
    return false
  }
  try {
    const { id, progress, right, entry } = pose
    const pitch = [2, 3, 4, 5, 6, 27, 38].includes(id) ? 13 : 8
    const view = angle ?? defaults(id)
    stage.draw(id, progress, id === 3 && !right ? -view : view, pitch, 1, guide, right, entry)
    const gradient = ctx.createLinearGradient(0, 0, 0, 400)
    gradient.addColorStop(0, '#eff3f3')
    gradient.addColorStop(1, '#bccbc9')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 600, 400)
    ctx.drawImage(canvas, 0, 0, 600, 400)
    return true
  } catch {
    disable()
    return false
  }
}
window.trainer = {
  render,
  load,
  defaults,
  get ready() {
    return !!stage
  },
  get failed() {
    return failed
  },
}
