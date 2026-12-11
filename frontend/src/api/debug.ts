import {
  acceptTask,
  completeCosign,
  completeZoneBWriteoff,
  getCase,
  issueSheet,
  markBInvalid,
  queryCarbon,
  recheckLanded,
  resetCase,
  returnToApplication,
  submitCorrection,
  adoptZoneA,
  setCurrentActor,
  sheetDownload,
} from '@/api/proxy-service'
import { seedPerfSummaryRows } from '@/api/perf-seed'
import { signoffTimingRecords } from '@/domain/proxy-timing'

/**
 * 浏览器内调试/验收钩子：供仓外 Playwright 探针或手工控制台驱动、核对状态。
 * 仅挂只读/业务服务函数，不绕过任何领域规则。
 */
export function installDebugApi(): void {
  if (typeof window === 'undefined') return
  const w = window as unknown as Record<string, unknown>
  w.__ECO__ = {
    version: 1,
    getProxyCase: getCase,
    setActor: setCurrentActor,
    issueSheet,
    sheetDownload,
    queryCarbon,
    adoptZoneA,
    markBInvalid,
    acceptTask,
    submitCorrection,
    returnToApplication,
    recheckLanded,
    completeZoneBWriteoff,
    completeCosign,
    resetProxyCase: resetCase,
    seedPerfSummaryRows,
    signoffTiming: signoffTimingRecords,
  }
}
