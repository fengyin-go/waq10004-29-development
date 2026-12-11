import {
  ANNUAL_CLERK,
  ANNUAL_SUMMARY_NO,
  CARBON_POOL_NO,
  ZONE_LABEL,
  agentsByZone,
  buildSheetNo,
  createSeedCase,
  grantsForScope,
  nowIso,
  receiptSeq,
  renderSheetText,
  scopeZones,
  taskSeq,
  type CarbonPool,
  type FollowUpTask,
  type OpResult,
  type ProxyCaseState,
  type ProxySheet,
  type RouteCode,
  type ScopeCode,
  type WriteoffReceipt,
} from '@/domain/proxy-signoff'
import { loadProxyCase, resetProxyCase, saveProxyCase } from '@/data/proxy-store'

export function getCase(): ProxyCaseState {
  return loadProxyCase()
}

export function resetCase(): ProxyCaseState {
  return resetProxyCase()
}

function persist(state: ProxyCaseState): ProxyCaseState {
  saveProxyCase(state)
  return state
}

function addEvent(
  state: ProxyCaseState,
  actor: string,
  action: string,
  detail: string,
  at: string = nowIso(),
): void {
  state.events.push({ at, actor, action, detail })
}

export function setCurrentActor(actorId: ProxyCaseState['currentActorId']): ProxyCaseState {
  const state = loadProxyCase()
  state.currentActorId = actorId
  return persist(state)
}

function findPool(state: ProxyCaseState, poolNo: string): CarbonPool | undefined {
  return state.pools.find((pool) => pool.poolNo === poolNo)
}

function findSheet(state: ProxyCaseState, sheetNo: string): ProxySheet | undefined {
  return state.sheets.find((sheet) => sheet.sheetNo === sheetNo)
}

/**
 * 年度汇总选择代理范围后签出年度代理签审单。
 * 单据只覆盖所选范围的具名代理、对应分区与年报期间。
 */
export function issueSheet(input: {
  scope: ScopeCode
  summaryNo?: string
  year?: string
  issuedBy?: string
}): OpResult & { sheet?: ProxySheet } {
  const state = loadProxyCase()
  const summaryNo = (input.summaryNo?.trim() || ANNUAL_SUMMARY_NO).toUpperCase()
  const year = (input.year?.trim() || state.period.year).slice(0, 4) || state.period.year
  const scope = input.scope
  const scopeLabel = scope === 'A' ? '甲区单独估算' : scope === 'B' ? '乙区单独估算' : '跨两区估算'
  const sameScopeCount = state.sheets.filter(
    (sheet) => sheet.summaryNo === summaryNo && sheet.scope === scope,
  ).length
  const sheetNo = buildSheetNo(summaryNo, year, scope, sameScopeCount + 1)
  const period = `${year}年度`
  const sheet: ProxySheet = {
    sheetNo,
    summaryNo,
    year,
    period,
    periodStart: `${year}-01-01`,
    periodEnd: `${year}-12-31`,
    scope,
    scopeLabel,
    issuedBy: input.issuedBy?.trim() || ANNUAL_CLERK,
    issuedAt: nowIso(),
    grants: grantsForScope(state, scope),
    status: '已签出',
    clerkSignature: ANNUAL_CLERK,
  }
  state.sheets.push(sheet)
  addEvent(
    state,
    sheet.issuedBy,
    '签出年度代理签审单',
    `${sheetNo}｜年度原登记号 ${summaryNo}｜年报期间 ${period}｜代理范围 ${scopeLabel}｜覆盖 ${sheet.grants
      .map((grant) => `${grant.zoneLabel}·${grant.agentName}`)
      .join('、')}。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'SHEET_ISSUED',
    message: `已签出年度代理签审单 ${sheetNo}（${scopeLabel}），可下载单据并凭单到碳储量办理分区核销。`,
    sheet,
  }
}

/** 组装签审单下载内容（txt 单据）。 */
export function sheetDownload(sheetNo: string): { filename: string; content: string } | OpResult {
  const state = loadProxyCase()
  const sheet = findSheet(state, sheetNo)
  if (!sheet) return { ok: false, message: `没有找到签审单 ${sheetNo}` }
  return {
    filename: `年度代理签审单_${sheet.sheetNo}.txt`,
    content: renderSheetText(sheet, state),
  }
}

/**
 * 碳储量查询：按原碳库号或年度原登记号（也支持样方号/回执号/签名）
 * 找回碳库原单、签审单、回执与续办待办。初始（未办理）时回执为空。
 */
export function queryCarbon(keyword: string): {
  keyword: string
  pool: CarbonPool | null
  sheets: ProxySheet[]
  receipts: WriteoffReceipt[]
  tasks: FollowUpTask[]
} {
  const state = loadProxyCase()
  const kw = keyword.trim()
  if (!kw) {
    return { keyword: kw, pool: null, sheets: [], receipts: [], tasks: [] }
  }
  const pool =
    state.pools.find(
      (item) =>
        item.poolNo.includes(kw) ||
        item.summaryNo.toUpperCase().includes(kw.toUpperCase()) ||
        item.plots.some((plot) => plot.plotNo.includes(kw) || plot.plotLabel.includes(kw)),
    ) ?? null
  const poolNo = pool?.poolNo
  const receipts = poolNo
    ? state.receipts.filter((receipt) => receipt.poolNo === poolNo)
    : state.receipts.filter(
        (receipt) =>
          receipt.receiptNo.includes(kw) ||
          (receipt.signerName ?? '').includes(kw) ||
          (receipt.plotNo ?? '').includes(kw),
      )
  const tasks = poolNo ? state.tasks.filter((task) => task.poolNo === poolNo) : state.tasks
  const sheets = pool ? state.sheets.filter((sheet) => sheet.summaryNo === pool.summaryNo) : state.sheets
  return { keyword: kw, pool, sheets, receipts, tasks }
}

function requireSheetForZone(
  state: ProxyCaseState,
  sheetNo: string,
  zone: 'A' | 'B',
): { sheet?: ProxySheet; error?: OpResult } {
  const sheet = findSheet(state, sheetNo)
  if (!sheet) {
    return {
      error: { ok: false, message: `碳储量办理必须凭有效的年度代理签审单；未找到签审单 ${sheetNo}。` },
    }
  }
  const grant = sheet.grants.find((item) => item.zone === zone)
  if (!grant) {
    const covered = sheet.grants.map((item) => item.zoneLabel).join('、') || '无'
    return {
      error: {
        ok: false,
        code: 'SHEET_SCOPE_DENIED',
        message: `签审单 ${sheet.sheetNo} 的代理范围是「${sheet.scopeLabel}」，只覆盖 ${covered}，未覆盖${ZONE_LABEL[zone]}具名代理，不能在${ZONE_LABEL[zone]}办实际采用或核销。`,
      },
    }
  }
  const pool = state.pools[0]
  if (pool && sheet.period !== pool.period) {
    return {
      error: {
        ok: false,
        code: 'PERIOD_MISMATCH',
        message: `签审单年报期间为 ${sheet.period}，与碳库交接期间 ${pool.period} 不一致；签审单只覆盖对应年报期间。`,
      },
    }
  }
  return { sheet }
}

/**
 * 甲区办理：
 * - partition（按区先办）：甲区代办凭单独立核销，出具正式分区核销回执（甲区实收 12 吨）；
 * - cosign（跨区合件待会签）：只核对经过核对的甲区材料，留核对记录，不出甲区正式销账收据。
 */
export function adoptZoneA(input: { poolNo: string; sheetNo: string; route: RouteCode }): OpResult {
  const state = loadProxyCase()
  const pool = findPool(state, input.poolNo)
  if (!pool) return { ok: false, message: `碳储量中没有原碳库号 ${input.poolNo} 的原单。` }
  const check = requireSheetForZone(state, input.sheetNo, 'A')
  if (check.error || !check.sheet) return check.error!
  const sheet = check.sheet
  const agentA = agentsByZone(state, 'A')
  if (!agentA.accepted) {
    return { ok: false, message: '甲区具名代办尚未接件，不能在甲区办实际采用。' }
  }
  const plotA = pool.plots.find((plot) => plot.zone === 'A')
  if (!plotA) return { ok: false, message: '原碳库单缺少甲区样方。' }
  const route = input.route ?? state.route ?? 'partition'
  state.route = route
  plotA.verifiedTons = plotA.tons
  plotA.verifiedAt = nowIso()
  sheet.status = '已用于核销'

  if (route === 'partition') {
    const seq = receiptSeq(state, 'HC-JIA')
    const receiptNo = `HC-JIA-2026-${String(seq).padStart(3, '0')}`
    const receipt: WriteoffReceipt = {
      receiptNo,
      kind: 'zone-writeoff',
      status: '已核销',
      poolNo: pool.poolNo,
      summaryNo: pool.summaryNo,
      sheetNo: sheet.sheetNo,
      route,
      zone: 'A',
      actualZone: ZONE_LABEL.A,
      plotNo: plotA.plotNo,
      tons: plotA.tons,
      signerName: agentA.name,
      formal: true,
      createdAt: nowIso(),
      note: `甲区具名代办 ${agentA.name} 凭 ${sheet.sheetNo} 在甲区办实际采用并独立核销；甲区实收 ${plotA.tons} 吨。`,
    }
    state.receipts.push(receipt)
    addEvent(
      state,
      agentA.name,
      '甲区已独立核销',
      `原碳库编号 ${pool.poolNo}｜实际分区 ${ZONE_LABEL.A}｜样方 ${plotA.plotNo}｜采用量 ${plotA.tons} 吨｜对应签名 ${agentA.name}｜分区核销接件回执 ${receiptNo}。`,
    )
    persist(state)
    return {
      ok: true,
      code: 'A_WRITEOFF',
      message: `甲区已独立核销：甲区实收 ${plotA.tons} 吨，正式回执 ${receiptNo}（留原碳库编号、实际分区、样方与签名）；乙区 ${pool.plots.find((p) => p.zone === 'B')?.tons ?? 8} 吨仍待乙区具名人办理。`,
    }
  }

  const seq = receiptSeq(state, 'HD-JIA')
  const recordNo = `HD-JIA-2026-${String(seq).padStart(3, '0')}`
  const record: WriteoffReceipt = {
    receiptNo: recordNo,
    kind: 'verify-record',
    status: '核对记录（非正式销账）',
    poolNo: pool.poolNo,
    summaryNo: pool.summaryNo,
    sheetNo: sheet.sheetNo,
    route,
    zone: 'A',
    actualZone: ZONE_LABEL.A,
    plotNo: plotA.plotNo,
    tons: plotA.tons,
    signerName: agentA.name,
    formal: false,
    createdAt: nowIso(),
    note: `跨区合件继续待会签：仅核对经过核对的甲区材料 ${plotA.tons} 吨并署名 ${agentA.name}；甲区没有正式销账的收据。`,
  }
  state.receipts.push(record)
  addEvent(
    state,
    agentA.name,
    '甲区材料已核对（跨区合件待会签）',
    `仅显示经过核对的甲区材料：${plotA.plotNo} ${plotA.tons} 吨，署名 ${agentA.name}；核对记录 ${recordNo} 不是销账收据，甲区暂无正式销账回执。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'A_VERIFY_ONLY',
    message: `跨区合件继续待会签：只显示经过核对的甲区材料 ${plotA.tons} 吨（署名 ${agentA.name}）；甲区也没有正式销账的收据，乙区 ${pool.plots.find((p) => p.zone === 'B')?.tons ?? 8} 吨待具名人核对。`,
  }
}

/**
 * 乙区具名人在样方核对时认为资料无效：
 * 实际发出一件指派给乙区具名人的具名续办待办，
 * 待办核对范围由路径决定（分区只核乙区份额 / 会签核完整跨区卷）。
 */
export function markBInvalid(input: {
  poolNo: string
  sheetNo: string
  route?: RouteCode
  reason?: string
}): OpResult & { task?: FollowUpTask } {
  const state = loadProxyCase()
  const pool = findPool(state, input.poolNo)
  if (!pool) return { ok: false, message: `碳储量中没有原碳库号 ${input.poolNo} 的原单。` }
  const check = requireSheetForZone(state, input.sheetNo, 'B')
  if (check.error || !check.sheet) return check.error!
  const sheet = check.sheet
  const agentB = agentsByZone(state, 'B')
  const plotB = pool.plots.find((plot) => plot.zone === 'B')
  if (!plotB) return { ok: false, message: '原碳库单缺少乙区样方。' }

  const existing = state.tasks.find((task) => task.poolNo === pool.poolNo && task.status !== '已办结')
  if (existing) {
    return {
      ok: true,
      code: 'TASK_ALREADY_OPEN',
      message: `乙区退补具名续办 ${existing.taskNo} 已实际发出并在待办中（${existing.status}），无需重复发件；请乙区经办人在待办中接件。`,
      task: existing,
    }
  }

  const route: RouteCode = input.route ?? state.route ?? 'partition'
  state.route = route
  state.bInvalid = true
  plotB.invalid = true
  plotB.verifyNote = input.reason?.trim() || '乙区具名人在样方核对时认为资料无效'

  const aPlot = pool.plots.find((plot) => plot.zone === 'A')
  const taskNo = `XB-YI-2026-${String(taskSeq(state)).padStart(3, '0')}`
  const scopeText =
    route === 'partition'
      ? `分区路径：只核乙区待补份额（乙区样方 ${plotB.plotNo}，${plotB.tons} 吨）`
      : `待会签路径：需核完整跨区卷（甲区样方 ${aPlot?.plotNo ?? ''} ${aPlot?.tons ?? 12} 吨 + 乙区样方 ${plotB.plotNo} ${plotB.tons} 吨，合计 ${(aPlot?.tons ?? 12) + plotB.tons} 吨）`
  const task: FollowUpTask = {
    taskNo,
    title: route === 'partition' ? '乙区退补具名续办（分区路径）' : '乙区退补具名续办（跨区卷会签路径）',
    kind: route === 'partition' ? 'zone-supplement' : 'cosign-volume-check',
    assigneeAgentId: agentB.id,
    assigneeName: agentB.name,
    assigneeRoleText: agentB.roleText,
    zone: 'B',
    path: route,
    scopeText,
    poolNo: pool.poolNo,
    summaryNo: pool.summaryNo,
    sheetNo: sheet.sheetNo,
    reason: plotB.verifyNote,
    status: '待接件',
    createdAt: nowIso(),
    events: [
      {
        at: nowIso(),
        actor: '碳储量·乙区核对',
        action: '乙区退补发件',
        detail: `样方核对认为资料无效；实际发出具名续办 ${taskNo}，指派 ${agentB.name}（乙区经办人）；${scopeText}。`,
      },
    ],
  }
  state.tasks.push(task)
  addEvent(
    state,
    agentB.name,
    '乙区退补，实际发出具名续办',
    `${taskNo}｜受件人 ${agentB.name}（乙区经办人）｜路径 ${route === 'partition' ? '分区路径' : '待会签路径'}｜${scopeText}｜原因：${plotB.verifyNote}。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'FOLLOWUP_ISSUED',
    message: `已实际发出一件具名续办 ${taskNo}：受件人 ${agentB.name}（乙区经办人），${scopeText}。该待办可领取接件；仅显示整单待签无法办完本次核销。`,
    task,
  }
}

/** 乙区经办人通过此待办接件。 */
export function acceptTask(taskNo: string): OpResult & { task?: FollowUpTask } {
  const state = loadProxyCase()
  const task = state.tasks.find((item) => item.taskNo === taskNo)
  if (!task) return { ok: false, message: `没有找到待办 ${taskNo}` }
  if (task.status === '待接件') {
    task.status = '已接件'
    task.acceptedAt = nowIso()
    const agentB = state.actors.find((agent) => agent.id === task.assigneeAgentId)
    if (agentB) {
      agentB.accepted = true
      agentB.acceptedAt = task.acceptedAt
    }
    task.events.push({
      at: task.acceptedAt,
      actor: task.assigneeName,
      action: '待办接件',
      detail: `乙区经办人 ${task.assigneeName} 通过具名续办待办 ${task.taskNo} 接件，领取核对范围：${task.scopeText}。`,
    })
    addEvent(
      state,
      task.assigneeName,
      '乙区经办人接件',
      `${task.taskNo} 已由 ${task.assigneeName}（乙区经办人）接件；乙区具名人完成具名接件，可提交更正。`,
    )
    persist(state)
    return { ok: true, code: 'TASK_ACCEPTED', message: `乙区经办人已接件 ${taskNo}，请提交更正材料。`, task }
  }
  return { ok: true, code: 'TASK_ALREADY_ACCEPTED', message: `待办 ${taskNo} 当前状态为「${task.status}」。`, task }
}

/** 乙区经办人提交更正。 */
export function submitCorrection(
  taskNo: string,
  input: { note?: string; correctedTons?: number },
): OpResult & { task?: FollowUpTask } {
  const state = loadProxyCase()
  const task = state.tasks.find((item) => item.taskNo === taskNo)
  if (!task) return { ok: false, message: `没有找到待办 ${taskNo}` }
  if (task.status !== '已接件') {
    return { ok: false, message: `待办 ${taskNo} 状态为「${task.status}」，需先接件才能提交更正。` }
  }
  const pool = findPool(state, task.poolNo)
  const plotB = pool?.plots.find((plot) => plot.zone === 'B')
  const fallbackTons = plotB?.tons ?? 8
  const correctedTons =
    Number.isFinite(Number(input.correctedTons)) && Number(input.correctedTons) > 0
      ? Number(input.correctedTons)
      : fallbackTons
  const note = input.note?.trim() || '乙区样方资料已补正，重新提交核对（样方记录、位置与实测数量一致）。'
  const submittedAt = nowIso()
  task.correction = { note, correctedTons, submittedAt }
  task.status = '更正已提交'
  if (plotB) plotB.correctedTons = correctedTons
  task.events.push({
    at: submittedAt,
    actor: task.assigneeName,
    action: '提交更正',
    detail: `更正说明：${note}；更正后采用量 ${correctedTons} 吨。`,
  })
  addEvent(
    state,
    task.assigneeName,
    '乙区提交更正',
    `${task.taskNo}：${note}；更正后乙区采用量 ${correctedTons} 吨。`,
  )
  persist(state)
  return { ok: true, code: 'CORRECTION_SUBMITTED', message: `更正已提交（乙区采用量 ${correctedTons} 吨），可返回原申请续办。`, task }
}

/** 提交更正后返回原申请续办。 */
export function returnToApplication(taskNo: string): OpResult & { task?: FollowUpTask } {
  const state = loadProxyCase()
  const task = state.tasks.find((item) => item.taskNo === taskNo)
  if (!task) return { ok: false, message: `没有找到待办 ${taskNo}` }
  if (task.status !== '更正已提交') {
    return { ok: false, message: `待办 ${taskNo} 状态为「${task.status}」，需先提交更正。` }
  }
  task.status = '已返回续办'
  task.returnedAt = nowIso()
  task.events.push({
    at: task.returnedAt,
    actor: task.assigneeName,
    action: '返回原申请续办',
    detail: `更正已带回碳储量原申请 ${task.poolNo}（签审单 ${task.sheetNo}）继续办理。`,
  })
  addEvent(
    state,
    task.assigneeName,
    '返回原申请续办',
    `${task.taskNo} 已返回碳储量原碳库单 ${task.poolNo} 续办，等待双方再核对已落地的数量与署名。`,
  )
  persist(state)
  return { ok: true, code: 'RETURNED', message: `已返回原申请 ${task.poolNo} 续办，请双方核对已落地的数量与署名。`, task }
}

/** 双方再核对已落地的数量与署名。 */
export function recheckLanded(input: { poolNo: string }): OpResult {
  const state = loadProxyCase()
  const pool = findPool(state, input.poolNo)
  if (!pool) return { ok: false, message: `碳储量中没有原碳库号 ${input.poolNo} 的原单。` }
  const task = state.tasks.find((item) => item.poolNo === pool.poolNo && item.status === '已返回续办')
  if (!task) {
    return { ok: false, message: '乙区续办尚未返回到原申请，不能进行双方核对。' }
  }
  const plotA = pool.plots.find((plot) => plot.zone === 'A')
  const plotB = pool.plots.find((plot) => plot.zone === 'B')
  const agentA = agentsByZone(state, 'A')
  const agentB = agentsByZone(state, 'B')
  const aTons = plotA?.verifiedTons ?? plotA?.tons ?? 12
  const bTons = task.correction?.correctedTons ?? plotB?.correctedTons ?? plotB?.tons ?? 8
  state.bothRechecked = true
  task.events.push({
    at: nowIso(),
    actor: '甲区代办 / 乙区具名人',
    action: '双方核对数量与署名',
    detail: `甲区落地 ${aTons} 吨（${plotA?.plotNo}，署名 ${agentA.name}）；乙区落地 ${bTons} 吨（${plotB?.plotNo}，更正后，署名待签章 ${agentB.name}）。`,
  })
  addEvent(
    state,
    '双方经办人',
    '双方再核对已落地数量与署名',
    `原碳库号 ${pool.poolNo}：甲区 ${aTons} 吨 / 样方 ${plotA?.plotNo} / 署名 ${agentA.name}；乙区 ${bTons} 吨 / 样方 ${plotB?.plotNo} / 具名人 ${agentB.name} 待签章。核对一致，进入签章/会签。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'RECHECKED',
    message: `双方已核对：甲区落地 ${aTons} 吨（署名 ${agentA.name}），乙区落地 ${bTons} 吨（${agentB.name}）；请完成乙区签章核销或跨区会签完件。`,
  }
}

/** 分区路径终局：乙区具名人签章，乙区份额正式核销，出具乙区回执。 */
export function completeZoneBWriteoff(input: { poolNo: string }): OpResult & { receipt?: WriteoffReceipt; task?: FollowUpTask } {
  const state = loadProxyCase()
  const pool = findPool(state, input.poolNo)
  if (!pool) return { ok: false, message: `碳储量中没有原碳库号 ${input.poolNo} 的原单。` }
  const existingB = state.receipts.find((r) => r.kind === 'zone-writeoff' && r.zone === 'B' && r.poolNo === pool.poolNo)
  if (existingB) {
    return { ok: true, code: 'B_ALREADY_WRITEOFF', message: `乙区已签章核销，回执 ${existingB.receiptNo}。`, receipt: existingB }
  }
  if (state.route !== 'partition') {
    return { ok: false, message: '当前为本轮跨区合件待会签路径，应执行「双方会签，跨区合件完件」，不能按分区单独销账。' }
  }
  if (!state.bothRechecked) {
    return { ok: false, message: '双方尚未再核对已落地的数量与署名，乙区不能签章核销。' }
  }
  const task = state.tasks.find((item) => item.poolNo === pool.poolNo && item.status === '已返回续办')
  if (!task) return { ok: false, message: '缺少乙区具名续办且已返回原申请的待办，无法办完这次核销。' }
  const plotB = pool.plots.find((plot) => plot.zone === 'B')
  const agentB = agentsByZone(state, 'B')
  const tons = task.correction?.correctedTons ?? plotB?.correctedTons ?? plotB?.tons ?? 8
  agentB.accepted = true
  agentB.signature = `${agentB.name}（签章）`
  if (plotB) plotB.verifiedTons = tons
  const seq = receiptSeq(state, 'HC-YI')
  const receiptNo = `HC-YI-2026-${String(seq).padStart(3, '0')}`
  const receipt: WriteoffReceipt = {
    receiptNo,
    kind: 'zone-writeoff',
    status: '已核销',
    poolNo: pool.poolNo,
    summaryNo: pool.summaryNo,
    sheetNo: task.sheetNo,
    route: 'partition',
    zone: 'B',
    actualZone: ZONE_LABEL.B,
    plotNo: plotB?.plotNo,
    tons,
    signerName: agentB.signature,
    formal: true,
    createdAt: nowIso(),
    note: `乙区具名人 ${agentB.name} 凭具名续办更正并双方核对后签章核销；乙区实收 ${tons} 吨。`,
  }
  state.receipts.push(receipt)
  task.status = '已办结'
  task.completedAt = nowIso()
  task.events.push({
    at: task.completedAt,
    actor: agentB.name,
    action: '乙区签章核销',
    detail: `乙区样方 ${plotB?.plotNo} ${tons} 吨正式核销，签名 ${agentB.signature}，回执 ${receiptNo}；具名续办办结。`,
  })
  addEvent(
    state,
    agentB.name,
    '乙区已独立核销（分区路径完结）',
    `原碳库编号 ${pool.poolNo}｜实际分区 ${ZONE_LABEL.B}｜样方 ${plotB?.plotNo}｜采用量 ${tons} 吨｜对应签名 ${agentB.signature}｜回执 ${receiptNo}。甲区 ${state.receipts.find((r) => r.zone === 'A' && r.formal)?.receiptNo ?? '—'} 与乙区均已落地。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'B_WRITEOFF_DONE',
    message: `乙区已签章核销：乙区实收 ${tons} 吨，正式回执 ${receiptNo}。按区先办路径完成：甲区 12 吨、乙区 ${tons} 吨均有原碳库编号、实际分区、样方与对应签名。`,
    receipt,
    task,
  }
}

/** 会签路径终局：双方完件，出具跨区合件回执（逐区保留原碳库号/分区/样方/签名）。 */
export function completeCosign(input: { poolNo: string }): OpResult & { receipt?: WriteoffReceipt; task?: FollowUpTask } {
  const state = loadProxyCase()
  const pool = findPool(state, input.poolNo)
  if (!pool) return { ok: false, message: `碳储量中没有原碳库号 ${input.poolNo} 的原单。` }
  const existing = state.receipts.find((r) => r.kind === 'combined-writeoff' && r.poolNo === pool.poolNo)
  if (existing) return { ok: true, code: 'COMBINED_DONE', message: `跨区合件已双方完件，合件回执 ${existing.receiptNo}。`, receipt: existing }
  if (state.route !== 'cosign') {
    return { ok: false, message: '当前为按区先办（分区路径），请分别办理甲区、乙区分区核销。' }
  }
  if (!state.bothRechecked) {
    return { ok: false, message: '双方尚未再核对已落地的数量与署名，跨区合件不能完件。' }
  }
  const task = state.tasks.find((item) => item.poolNo === pool.poolNo && item.status === '已返回续办')
  if (!task) return { ok: false, message: '缺少乙区具名续办且已返回原申请的待办，无法办完跨区合件。' }
  const plotA = pool.plots.find((plot) => plot.zone === 'A')
  const plotB = pool.plots.find((plot) => plot.zone === 'B')
  const agentA = agentsByZone(state, 'A')
  const agentB = agentsByZone(state, 'B')
  const aTons = plotA?.verifiedTons ?? plotA?.tons ?? 12
  const bTons = task.correction?.correctedTons ?? plotB?.correctedTons ?? plotB?.tons ?? 8
  agentA.signature = `${agentA.name}（签章）`
  agentB.accepted = true
  agentB.signature = `${agentB.name}（签章）`
  if (plotB) plotB.verifiedTons = bTons

  const seq = receiptSeq(state, 'HC-HE')
  const receiptNo = `HC-HE-2026-${String(seq).padStart(3, '0')}`
  const lines = [
    {
      poolNo: pool.poolNo,
      actualZone: ZONE_LABEL.A,
      zone: 'A' as const,
      plotNo: plotA?.plotNo ?? '',
      tons: aTons,
      signerName: agentA.signature,
    },
    {
      poolNo: pool.poolNo,
      actualZone: ZONE_LABEL.B,
      zone: 'B' as const,
      plotNo: plotB?.plotNo ?? '',
      tons: bTons,
      signerName: agentB.signature,
    },
  ]
  const receipt: WriteoffReceipt = {
    receiptNo,
    kind: 'combined-writeoff',
    status: '合件已完件',
    poolNo: pool.poolNo,
    summaryNo: pool.summaryNo,
    sheetNo: task.sheetNo,
    route: 'cosign',
    formal: true,
    createdAt: nowIso(),
    note: `跨区合件经乙区具名续办核完整跨区卷、更正并双方核对后，甲乙双方会签完件。`,
    lines,
  }
  state.receipts.push(receipt)
  // 早前甲区核对记录标注被合件回执替代（保留脉络，不删除）。
  for (const record of state.receipts) {
    if (record.kind === 'verify-record' && record.poolNo === pool.poolNo && !record.supersededBy) {
      record.supersededBy = receiptNo
    }
  }
  task.status = '已办结'
  task.completedAt = nowIso()
  task.events.push({
    at: task.completedAt,
    actor: '甲区代办 / 乙区具名人',
    action: '双方会签，跨区合件完件',
    detail: `合件回执 ${receiptNo}：甲区 ${aTons} 吨（${agentA.signature}）、乙区 ${bTons} 吨（${agentB.signature}）；具名续办办结。`,
  })
  addEvent(
    state,
    '甲区代办 / 乙区具名人',
    '跨区合件双方完件',
    `合件回执 ${receiptNo} 凭签审单 ${task.sheetNo} 出具；逐区保留原碳库编号 ${pool.poolNo}、实际分区（甲区/乙区）、样方（${plotA?.plotNo} / ${plotB?.plotNo}）、数量（${aTons}/${bTons} 吨）与对应签名。`,
  )
  persist(state)
  return {
    ok: true,
    code: 'COMBINED_DONE',
    message: `跨区合件已得到双方完件：甲区 ${aTons} 吨、乙区 ${bTons} 吨会同签核销，回执 ${receiptNo} 逐区保留原碳库编号、实际分区、样方与签名。`,
    receipt,
    task,
  }
}

/** 供调试/自检：直接取种子案例（不写盘）。 */
export function freshSeedCase(): ProxyCaseState {
  return createSeedCase()
}

export { scopeZones }
