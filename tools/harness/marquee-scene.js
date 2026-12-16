/**
 * 走马灯场景的检查脚本（index.html 先加载，harness.js 在启动后调用）。
 * 只在 ?scene=marquee 与 ?scene=marquee-interact 时执行。
 */
window.harnessMarqueeScene = async ({ scene, waitFor, tick, harness }) => {
  const result = { scene, steps: [] }
  const read = (step) => {
    const tabs = [...document.querySelectorAll('.dsh-stabs--chrome .dsh-stabs__tab')].map((tab) => {
      const label = tab.querySelector('.dsh-stabs__label')
      const text = label === null ? null : label.querySelector('.dsh-stabs__labelText')
      const style = text === null ? null : getComputedStyle(text)
      return {
        title: tab.getAttribute('title'),
        active: tab.getAttribute('data-active') === 'true',
        marquee: label === null ? null : label.getAttribute('data-marquee'),
        ghosts: label === null ? 0 : label.querySelectorAll('.dsh-stabs__labelGhost').length,
        clientWidth: label === null ? null : label.clientWidth,
        textWidth: text === null ? null : (label.getAttribute('data-marquee') === '1' ? text.offsetWidth : text.scrollWidth),
        textOverflow: style === null ? null : style.textOverflow,
        animationName: style === null ? null : style.animationName,
        animationDuration: style === null ? null : style.animationDuration,
        transform: style === null ? null : style.transform,
      }
    })
    result.steps.push({
      step,
      currentId: window.__DSH_SESSION_TABS__?.snapshot()?.currentId ?? null,
      tabs,
      opened: [...harness.opened],
    })
  }
  try {
    await waitFor('.dsh-stabs--chrome .dsh-stabs__tab')
    await tick(320)
    read('initial')
    if (scene === 'marquee') {
      const text = document.querySelector('.dsh-stabs--chrome .dsh-stabs__tab[data-active="true"] .dsh-stabs__labelText')
      const animation = text === null ? null : (text.getAnimations()[0] ?? null)
      if (animation !== null && animation !== undefined) {
        animation.pause()
        const duration = Number(animation.effect.getComputedTiming().duration)
        const samples = []
        for (const fraction of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99]) {
          animation.currentTime = duration * fraction
          await tick(20)
          samples.push({ fraction, transform: getComputedStyle(text).transform })
        }
        animation.play()
        result.animation = {
          durationMs: duration,
          samples,
          keyframes: animation.effect.getKeyframes().map((frame) => ({ at: frame.offset, transform: frame.transform })),
        }
      }
    } else {
      harness.selectSession('s-short-running')
      await tick(320)
      read('shortSelected')
      harness.selectSession('s-long-active')
      await tick(320)
      read('longSelectedAgain')
    }
    result.ok = true
  } catch (error) {
    result.ok = false
    result.error = String(error?.stack ?? error)
  }
  const pre = document.createElement('pre')
  pre.id = 'script-result'
  pre.textContent = JSON.stringify(result, null, 2)
  document.body.append(pre)
  try {
    await fetch('/report', { method: 'POST', body: JSON.stringify(result, null, 2) })
  } catch {
    /* 忽略 */
  }
  return result
}
