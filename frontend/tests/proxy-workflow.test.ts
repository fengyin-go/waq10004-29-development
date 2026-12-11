import { beforeEach, describe, expect, it } from 'vitest'

import {
  acceptTask,
  adoptZoneA,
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
} from '@/api/proxy-service'
import { resetRows } from '@/data/local-store'
import { SEED_ROWS } from '@/data/seed'
import { ANNUAL_SUMMARY_NO, CARBON_POOL_NO } from '@/domain/proxy-signoff'
import { scheduleSignoffTimer, signoffTimingRecords } from '@/domain/proxy-timing'

describe('年度代理签审 + 碳储量分区核销链路', () => {
  beforeEach(() => {
    resetCase()
    resetRows('summary')
  })

  it('SUMM-0001 预置负责人为接收甲班', () => {
    const first = SEED_ROWS.summary[0]
    expect(first['登记编号']).toBe(ANNUAL_SUMMARY_NO)
    expect(first['负责人']).toBe('接收甲班')
  })

  it('用年度原登记号查碳储量：初始没有分区核销接件回执', () => {
    const result = queryCarbon(ANNUAL_SUMMARY_NO)
    expect(result.pool?.poolNo).toBe(CARBON_POOL_NO)
    expect(result.pool?.plots.map((p) => `${p.zone}:${p.tons}`)).toEqual(['A:12', 'B:8'])
    expect(result.receipts).toHaveLength(0)
    expect(result.tasks).toHaveLength(0)
  })

  it('签审单只覆盖所选范围的具名代理与分区', () => {
    const aOnly = issueSheet({ scope: 'A', summaryNo: ANNUAL_SUMMARY_NO, year: '2026' })
    expect(aOnly.ok).toBe(true)
    expect(aOnly.sheet?.scopeLabel).toBe('甲区单独估算')
    expect(aOnly.sheet?.grants.map((g) => g.zone)).toEqual(['A'])
    expect(aOnly.sheet?.grants[0].agentName).toBe('甲区代办')

    const bOnly = issueSheet({ scope: 'B', summaryNo: ANNUAL_SUMMARY_NO, year: '2026' })
    expect(bOnly.sheet?.grants.map((g) => g.zone)).toEqual(['B'])
    expect(bOnly.sheet?.grants[0].agentName).toBe('乙区具名人')

    const ab = issueSheet({ scope: 'AB', summaryNo: ANNUAL_SUMMARY_NO, year: '2026' })
    expect(ab.sheet?.scopeLabel).toBe('跨两区估算')
    expect(ab.sheet?.grants.map((g) => g.zone)).toEqual(['A', 'B'])
    expect(ab.sheet?.period).toBe('2026年度')
  })

  it('范围越权被拦截：甲区单不能办乙区，乙区单不能办甲区，无单不能核销', () => {
    const aSheet = issueSheet({ scope: 'A' }).sheet!
    const bSheet = issueSheet({ scope: 'B' }).sheet!

    const bWithASheet = markBInvalid({ poolNo: CARBON_POOL_NO, sheetNo: aSheet.sheetNo })
    expect(bWithASheet.ok).toBe(false)
    expect(bWithASheet.message).toContain('未覆盖乙区')

    const aWithBSheet = adoptZoneA({ poolNo: CARBON_POOL_NO, sheetNo: bSheet.sheetNo, route: 'partition' })
    expect(aWithBSheet.ok).toBe(false)
    expect(aWithBSheet.message).toContain('未覆盖甲区')

    const noSheet = adoptZoneA({ poolNo: CARBON_POOL_NO, sheetNo: 'APS-NOPE', route: 'partition' })
    expect(noSheet.ok).toBe(false)
    expect(noSheet.message).toContain('必须凭有效的年度代理签审单')
  })

  it('分区路径：甲区独立核销 → 乙区退补具名续办（只核乙区份额）→ 接件更正 → 核对 → 乙区签章核销', () => {
    const sheet = issueSheet({ scope: 'AB' }).sheet!

    // 甲区先独立核销
    const a = adoptZoneA({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo, route: 'partition' })
    expect(a.ok).toBe(true)
    const stateAfterA = getCase()
    const aReceipt = stateAfterA.receipts.find((r) => r.zone === 'A')
    expect(aReceipt?.formal).toBe(true)
    expect(aReceipt?.tons).toBe(12)
    expect(aReceipt?.actualZone).toBe('甲区')
    expect(aReceipt?.plotNo).toBe('QUAD-JIA-2026-01')
    expect(aReceipt?.signerName).toBe('甲区代办')
    expect(a.message).toContain('甲区实收 12 吨')
    expect(a.message).toContain('乙区')

    // 乙区判定资料无效 → 实际发出具名续办，分区路径只核 8 吨份额
    const invalid = markBInvalid({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo, route: 'partition' })
    expect(invalid.ok).toBe(true)
    const task = invalid.task!
    expect(task.status).toBe('待接件')
    expect(task.assigneeName).toBe('乙区具名人')
    expect(task.path).toBe('partition')
    expect(task.scopeText).toContain('只核乙区待补份额')
    expect(task.scopeText).toContain('8 吨')

    // 未接件不能提交更正
    const submitBeforeAccept = submitCorrection(task.taskNo, { note: 'x' })
    expect(submitBeforeAccept.ok).toBe(false)

    // 乙区经办人通过待办接件
    const accepted = acceptTask(task.taskNo)
    expect(accepted.ok).toBe(true)
    expect(getCase().actors.find((a) => a.zone === 'B')?.accepted).toBe(true)

    // 提交更正并返回原申请
    const corrected = submitCorrection(task.taskNo, { note: '资料已补正', correctedTons: 8 })
    expect(corrected.ok).toBe(true)
    const returned = returnToApplication(task.taskNo)
    expect(returned.ok).toBe(true)

    // 未双方核对前不能终局核销
    const earlyB = completeZoneBWriteoff({ poolNo: CARBON_POOL_NO })
    expect(earlyB.ok).toBe(false)
    expect(earlyB.message).toContain('双方尚未再核对')

    const rechecked = recheckLanded({ poolNo: CARBON_POOL_NO })
    expect(rechecked.ok).toBe(true)
    expect(rechecked.message).toContain('甲区落地 12 吨')
    expect(rechecked.message).toContain('乙区落地 8 吨')

    // 会签终局动作在分区路径下被拒绝
    const wrongRoute = completeCosign({ poolNo: CARBON_POOL_NO })
    expect(wrongRoute.ok).toBe(false)

    const done = completeZoneBWriteoff({ poolNo: CARBON_POOL_NO })
    expect(done.ok).toBe(true)
    const finalState = getCase()
    const bReceipt = finalState.receipts.find((r) => r.zone === 'B' && r.formal)
    expect(bReceipt?.tons).toBe(8)
    expect(bReceipt?.actualZone).toBe('乙区')
    expect(bReceipt?.plotNo).toBe('QUAD-YI-2026-01')
    expect(bReceipt?.signerName).toContain('乙区具名人')
    expect(finalState.tasks[0].status).toBe('已办结')

    // 脉络可从原碳库号查清，且不是跨区全部已办的虚假状态
    const traced = queryCarbon(CARBON_POOL_NO)
    expect(traced.receipts.filter((r) => r.formal)).toHaveLength(2)
    expect(traced.tasks[0].events.length).toBeGreaterThanOrEqual(4)
  })

  it('会签路径：甲区仅核对无正式收据 → 乙区续办核完整跨区卷（20 吨）→ 双方会签出合件回执', () => {
    const sheet = issueSheet({ scope: 'AB' }).sheet!

    const aVerify = adoptZoneA({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo, route: 'cosign' })
    expect(aVerify.ok).toBe(true)
    expect(aVerify.message).toContain('甲区也没有正式销账的收据')
    const stateAfterA = getCase()
    const aRecord = stateAfterA.receipts.find((r) => r.kind === 'verify-record')
    expect(aRecord?.formal).toBe(false)
    expect(stateAfterA.receipts.some((r) => r.kind === 'zone-writeoff')).toBe(false)

    const invalid = markBInvalid({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo, route: 'cosign' })
    const task = invalid.task!
    expect(task.path).toBe('cosign')
    expect(task.scopeText).toContain('完整跨区卷')
    expect(task.scopeText).toContain('20 吨')

    acceptTask(task.taskNo)
    submitCorrection(task.taskNo, { note: '跨区卷资料补正', correctedTons: 8 })
    returnToApplication(task.taskNo)
    recheckLanded({ poolNo: CARBON_POOL_NO })

    // 分区单独终局在会签路径被拒绝
    const partitionFinish = completeZoneBWriteoff({ poolNo: CARBON_POOL_NO })
    expect(partitionFinish.ok).toBe(false)

    const done = completeCosign({ poolNo: CARBON_POOL_NO })
    expect(done.ok).toBe(true)
    const combined = getCase().receipts.find((r) => r.kind === 'combined-writeoff')
    expect(combined?.status).toBe('合件已完件')
    expect(combined?.lines).toHaveLength(2)
    expect(combined?.lines?.map((l) => `${l.actualZone}=${l.tons}`)).toEqual(['甲区=12', '乙区=8'])
    expect(combined?.lines?.[0].signerName).toContain('甲区代办')
    expect(combined?.lines?.[1].signerName).toContain('乙区具名人')
    // 早前甲区核对记录保留并标注被替代，脉络不丢
    expect(getCase().receipts.find((r) => r.kind === 'verify-record')?.supersededBy).toBe(combined?.receiptNo)
    expect(getCase().tasks[0].status).toBe('已办结')
  })

  it('重复退补发件幂等：始终只有一件可领取续办', () => {
    const sheet = issueSheet({ scope: 'AB' }).sheet!
    adoptZoneA({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo, route: 'partition' })
    const first = markBInvalid({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo })
    const second = markBInvalid({ poolNo: CARBON_POOL_NO, sheetNo: sheet.sheetNo })
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(getCase().tasks).toHaveLength(1)
    expect(second.code).toBe('TASK_ALREADY_OPEN')
  })

  it('签审定任务打点的回调间隔远小于 120ms', async () => {
    await new Promise<void>((resolve) => {
      scheduleSignoffTimer('unit-probe', () => resolve())
    })
    const records = signoffTimingRecords()
    const last = records[records.length - 1]
    expect(last?.gapMs).not.toBeNull()
    expect(last?.gapMs ?? 999).toBeLessThanOrEqual(120)
  })
})
