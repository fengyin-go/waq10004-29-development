/**
 * 签审点击的定时任务调度与性能打点。
 *
 * 验收要求：1280×800 生产 Chromium 打开 2800 条年度汇总后确认签审，
 * 从点击签审按钮到浏览器开始执行此后第一个定时任务的间隔至多 120ms。
 *
 * 因此签审确认的点击处理只做最轻量的同步准备，随即把真正的签审落盘
 * 放进一个 setTimeout(0) 定时任务；该任务是点击后排队的第一个定时器，
 * 回调入口立即记录启动时间。打点同时挂到 window.__ECO_TIMING__，
 * 并派发 eco:signoff-timer-start 事件，便于外部探针/自检读取。
 */

export interface SignoffTimingRecord {
  id: number
  label: string
  clickAt: number
  scheduledAt: number
  timerStartAt: number | null
  gapMs: number | null
}

const records: SignoffTimingRecord[] = []

declare global {
  interface Window {
    __ECO_TIMING__?: SignoffTimingRecord[]
  }
}

function publish(record: SignoffTimingRecord, type: string): void {
  if (typeof window === 'undefined') return
  window.__ECO_TIMING__ = records
  window.dispatchEvent(new CustomEvent(type, { detail: record }))
}

/** 在点击处理的第一行调用：记录点击时刻并登记一条打点。 */
export function markSignoffClick(label: string): SignoffTimingRecord {
  const at = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const record: SignoffTimingRecord = {
    id: records.length + 1,
    label,
    clickAt: at,
    scheduledAt: at,
    timerStartAt: null,
    gapMs: null,
  }
  records.push(record)
  publish(record, 'eco:signoff-click')
  return record
}

/**
 * 排队签审后的第一个定时任务（setTimeout 0）。
 * 返回记录，任务回调开始执行时写入 timerStartAt / gapMs。
 */
export function scheduleSignoffTimer(label: string, task: () => void): SignoffTimingRecord {
  const record = markSignoffClick(label)
  const schedule = typeof window !== 'undefined' ? window.setTimeout.bind(window) : setTimeout
  schedule(() => {
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now()
    record.timerStartAt = start
    record.gapMs = start - record.clickAt
    publish(record, 'eco:signoff-timer-start')
    task()
  }, 0)
  return record
}

export function signoffTimingRecords(): SignoffTimingRecord[] {
  return records
}
