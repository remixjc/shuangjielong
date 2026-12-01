import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-900-italic.css'
import './style.css'

const labels = {
  download: '正在下载角色模型',
  decode: '正在解码角色模型',
  stage: '正在准备战斗场景'
}
const view = document.getElementById('view')
const cabinet = document.getElementById('cabinet')
const status = document.getElementById('boot-status')
const phaseLabel = document.getElementById('boot-phase')
const meter = document.getElementById('boot-progress')
const percent = document.getElementById('boot-percent')
const failure = document.getElementById('boot-failure')
const message = document.getElementById('boot-message')

function report(phase, transfer) {
  const measured = transfer?.lengthComputable && transfer.total > 0
  const value = measured && transfer.loaded < transfer.total
    ? Math.floor(transfer.loaded / transfer.total * 100)
    : null
  const label = labels[measured && value === null ? 'decode' : phase]
  if (phaseLabel.textContent !== label) phaseLabel.textContent = label
  if (value === null) {
    meter.removeAttribute('aria-valuenow')
    percent.textContent = ''
  } else if (meter.getAttribute('aria-valuenow') !== String(value)) {
    meter.setAttribute('aria-valuenow', value)
    meter.style.setProperty('--boot-progress', value / 100)
    percent.textContent = `${value}%`
  }
}

function showFailure(text) {
  status.hidden = true
  failure.hidden = false
  message.textContent = text
}

async function boot() {
  let phase = 'engine'
  const contextLost = () => showFailure('3D 画面已中断，请重新加载。')
  view.addEventListener('webglcontextlost', contextLost)
  try {
    const { createGame } = await import('./main.js')
    phase = 'graphics'
    const hasModels = await createGame((next, transfer) => {
      phase = next
      report(next, transfer)
    })
    if (!failure.hidden) return
    status.hidden = true
    document.getElementById('boot-note').hidden = hasModels
    document.getElementById('intro-ready').hidden = false
    document.getElementById('start').disabled = false
    delete cabinet.dataset.boot
  } catch (error) {
    console.error(error)
    if (failure.hidden) {
      showFailure(phase === 'graphics'
        ? '无法启动 3D 画面，请使用支持 WebGL 2 的浏览器。'
        : '游戏启动失败，请检查网络连接后重试。')
    }
  } finally {
    view.removeEventListener('webglcontextlost', contextLost)
  }
}

boot()
