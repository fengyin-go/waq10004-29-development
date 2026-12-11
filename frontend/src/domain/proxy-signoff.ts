/**
 * 年度代理签审 / 碳储量分区核销领域模型与状态规则。
 *
 * 业务边界（来自年度汇总新增需求）：
 * - 年度代理签审单只覆盖「具名代理 + 对应分区 + 年报期间」；
 * - 只有具名的甲区代办可以在甲区办实际采用，乙区没有签章之前不能为乙区核销；
 * - 已核销记录保留原碳库编号、实际分区、样方和对应签名；
 * - 跨甲、乙两区的同一碳库原单：甲区样方 12 吨、乙区样方 8 吨；
 * - 乙区具名人未接件 / 未签章前，乙区份额不得核销；
 * - 乙区退补必须实际发出一件具名续办待办：
 *   分区路径只核乙区待补份额，待会签路径需核完整跨区卷；
 * - 仅显示「整单待签」而没有可领续办，不能办完核销。
 */

export type ZoneCode = 'A' | 'B'
export type ScopeCode = 'A' | 'B' | 'AB'
export type RouteCode = 'partition' | 'cosign'

export const ZONE_LABEL: Record<ZoneCode, string> = {
  A: '甲区',
  B: '乙区',
}

export const SCOPE_LABEL: Record<ScopeCode, string> = {
  A: '甲区单独估算',
  B: '乙区单独估算',
  AB: '跨两区估算',
}

export const ROUTE_LABEL: Record<RouteCode, string> = {
  partition: '按区先办（分区路径）',
  cosign: '跨区合件待会签（会签路径）',
}

/** 年报期间（当前年度汇总周期）。 */
export const ANNUAL_PERIOD = {
  label: '2026年度',
  year: '2026',
  start: '2026-01-01',
  end: '2026-12-31',
} as const

/** 样例首条年度汇总登记号（预置负责人：接收甲班）。 */
export const ANNUAL_SUMMARY_NO = 'SUMM-0001'
export const ANNUAL_OWNER = '接收甲班'
export const ANNUAL_CLERK = '年报经办人'

/** 同一碳库原单的原碳库号（脉络始终可从该号查清）。 */
export const CARBON_POOL_NO = 'CARB-POOL-2026-0001'

export interface NamedAgent {
  id: string
  zone: ZoneCode
  zoneLabel: string
  /** 具名代理的姓名/称谓；界面与签名都使用它。 */
  name: string
  /** 角色说明，例如乙区具名人同时是乙区经办人。 */
  roleText: string
  authorization: string
  /** 具名接件状态：乙区具名人初始尚未接件。 */
  accepted: boolean
  acceptedAt?: string
  /** 签章/签名（完成对应分区核销时落名）。 */
  signature?: string
}

export interface SheetGrant {
  zone: ZoneCode
  zoneLabel: string
  agentId: string
  agentName: string
  authorization: string
}

export type SheetStatus = '已签出' | '已用于核销' | '已作废'

export interface ProxySheet {
  sheetNo: string
  summaryNo: string
  /** 年度原登记号对应的汇总年份原值。 */
  year: string
  period: string
  periodStart: string
  periodEnd: string
  scope: ScopeCode
  scopeLabel: string
  issuedBy: string
  issuedAt: string
  /** 本单只覆盖这些具名代理与分区。 */
  grants: SheetGrant[]
  status: SheetStatus
  /** 签审单签出人签名。 */
  clerkSignature: string
}

export interface CarbonPlot {
  plotNo: string
  plotLabel: string
  zone: ZoneCode
  zoneLabel: string
  /** 原单记载数量（吨）。 */
  tons: number
  unit: '吨'
  namedAgentId: string
  namedAgentName: string
  /** 具名接件是否完成。 */
  accepted: boolean
  /** 经过核对的采用量（甲区先核对时落值）。 */
  verifiedTons?: number
  verifiedAt?: string
  /** 乙区样方核对是否被判定资料无效。 */
  invalid?: boolean
  verifyNote?: string
  /** 乙区提交更正后的采用量。 */
  correctedTons?: number
}

export interface CarbonPool {
  poolNo: string
  summaryNo: string
  period: string
  poolType: string
  plots: CarbonPlot[]
}

export interface ReceiptLine {
  poolNo: string
  actualZone: string
  zone: ZoneCode
  plotNo: string
  tons: number
  signerName: string
}

export type ReceiptKind = 'zone-writeoff' | 'verify-record' | 'combined-writeoff'
export type ReceiptStatus = '已核销' | '核对记录（非正式销账）' | '合件已完件'

export interface WriteoffReceipt {
  receiptNo: string
  kind: ReceiptKind
  status: ReceiptStatus
  /** 留原碳库编号。 */
  poolNo: string
  summaryNo: string
  /** 凭哪一张年度代理签审单办理。 */
  sheetNo: string
  route: RouteCode
  /** 实际分区（单区回执）。 */
  zone?: ZoneCode
  actualZone?: string
  /** 样方编号（单区回执）。 */
  plotNo?: string
  tons?: number
  /** 对应签名。 */
  signerName?: string
  /** 是否正式销账收据；待会签路径下甲区的核对记录为 false。 */
  formal: boolean
  createdAt: string
  note: string
  /** 跨区合件回执的逐区落账行（原碳库号/实际分区/样方/数量/签名）。 */
  lines?: ReceiptLine[]
  /** 被后续正式回执替代的核对记录。 */
  supersededBy?: string
}

export type TaskStatus = '待接件' | '已接件' | '更正已提交' | '已返回续办' | '已办结'

export interface TaskEvent {
  at: string
  actor: string
  action: string
  detail: string
}

export interface FollowUpTask {
  taskNo: string
  title: string
  kind: 'zone-supplement' | 'cosign-volume-check'
  assigneeAgentId: string
  /** 具名续办的领件人（乙区具名人 / 乙区经办人）。 */
  assigneeName: string
  assigneeRoleText: string
  zone: ZoneCode
  path: RouteCode
  /** 该待办要求核对的范围说明（两条路径范围不同）。 */
  scopeText: string
  poolNo: string
  summaryNo: string
  sheetNo: string
  reason: string
  status: TaskStatus
  createdAt: string
  acceptedAt?: string
  correction?: { note: string; correctedTons: number; submittedAt: string }
  returnedAt?: string
  completedAt?: string
  events: TaskEvent[]
}

export interface CaseEvent {
  at: string
  actor: string
  action: string
  detail: string
}

export type ActorId = 'clerk' | 'agent-a' | 'agent-b'

export interface ProxyCaseState {
  version: number
  currentActorId: ActorId
  actors: NamedAgent[]
  period: typeof ANNUAL_PERIOD
  annual: { summaryNo: string; owner: string; clerk: string; year: string }
  pools: CarbonPool[]
  sheets: ProxySheet[]
  receipts: WriteoffReceipt[]
  tasks: FollowUpTask[]
  events: CaseEvent[]
  /** 本轮跨区案例实际选择的办理路径（首次甲区动作时落定）。 */
  route: RouteCode | null
  /** 乙区是否已在样方核对中判定资料无效。 */
  bInvalid: boolean
  /** 双方是否已再核对落地数量与署名。 */
  bothRechecked: boolean
}

export interface OpResult {
  ok: boolean
  message: string
  code?: string
}

export function nowIso(): string {
  return new Date().toISOString()
}

/** 预置具名代理花名册：甲区代办已具名接件；乙区具名人尚未接件。 */
export function seedAgents(): NamedAgent[] {
  return [
    {
      id: 'agent-jia',
      zone: 'A',
      zoneLabel: '甲区',
      name: '甲区代办',
      roleText: '具名甲区代办，仅持有甲区授权，可在甲区办实际采用',
      authorization: '仅甲区授权',
      accepted: true,
      acceptedAt: '2026-12-01T01:30:00.000Z',
      signature: '甲区代办',
    },
    {
      id: 'agent-yi',
      zone: 'B',
      zoneLabel: '乙区',
      name: '乙区具名人',
      roleText: '乙区具名人（乙区经办人），仅持有乙区授权；初始尚未接件',
      authorization: '仅乙区授权',
      accepted: false,
    },
  ]
}

/** 预置同一碳库原单：甲区样方一份 12 吨、乙区样方一份 8 吨。 */
export function seedPools(): CarbonPool[] {
  return [
    {
      poolNo: CARBON_POOL_NO,
      summaryNo: ANNUAL_SUMMARY_NO,
      period: ANNUAL_PERIOD.label,
      poolType: '乔木碳库（跨甲、乙两区合单）',
      plots: [
        {
          plotNo: 'QUAD-JIA-2026-01',
          plotLabel: '甲区样方',
          zone: 'A',
          zoneLabel: '甲区',
          tons: 12,
          unit: '吨',
          namedAgentId: 'agent-jia',
          namedAgentName: '甲区代办',
          accepted: true,
        },
        {
          plotNo: 'QUAD-YI-2026-01',
          plotLabel: '乙区样方',
          zone: 'B',
          zoneLabel: '乙区',
          tons: 8,
          unit: '吨',
          namedAgentId: 'agent-yi',
          namedAgentName: '乙区具名人',
          accepted: false,
        },
      ],
    },
  ]
}

export function createSeedCase(): ProxyCaseState {
  const at = '2026-12-11T01:00:00.000Z'
  return {
    version: 1,
    currentActorId: 'clerk',
    actors: seedAgents(),
    period: { ...ANNUAL_PERIOD },
    annual: {
      summaryNo: ANNUAL_SUMMARY_NO,
      owner: ANNUAL_OWNER,
      clerk: ANNUAL_CLERK,
      year: ANNUAL_PERIOD.year,
    },
    pools: seedPools(),
    sheets: [],
    receipts: [],
    tasks: [],
    events: [
      {
        at,
        actor: '系统预置',
        action: '登记跨区碳库原单',
        detail: `原碳库号 ${CARBON_POOL_NO} 关联年度原登记号 ${ANNUAL_SUMMARY_NO}（负责人：${ANNUAL_OWNER}）；含甲区样方 QUAD-JIA-2026-01 12 吨、乙区样方 QUAD-YI-2026-01 8 吨。`,
      },
      {
        at,
        actor: '系统预置',
        action: '具名接件状态',
        detail: '甲区代办已具名接件（仅甲区授权）；乙区具名人（乙区经办人）尚未接件，乙区在签章前不得核销。',
      },
    ],
    route: null,
    bInvalid: false,
    bothRechecked: false,
  }
}

export function agentsByZone(state: ProxyCaseState, zone: ZoneCode): NamedAgent {
  const agent = state.actors.find((item) => item.zone === zone)
  if (!agent) throw new Error(`花名册中没有${ZONE_LABEL[zone]}的具名代理`)
  return agent
}

/** 按代理范围生成签审单授权清单：只含范围内的具名代理与对应分区。 */
export function grantsForScope(state: ProxyCaseState, scope: ScopeCode): SheetGrant[] {
  const zones: ZoneCode[] = scope === 'AB' ? ['A', 'B'] : [scope]
  return zones.map((zone) => {
    const agent = agentsByZone(state, zone)
    return {
      zone,
      zoneLabel: ZONE_LABEL[zone],
      agentId: agent.id,
      agentName: agent.name,
      authorization: agent.authorization,
    }
  })
}

export function scopeZones(scope: ScopeCode): ZoneCode[] {
  return scope === 'AB' ? ['A', 'B'] : [scope]
}

/** 签审单编号：APS-期间年-年度号去符号-范围-序号。 */
export function buildSheetNo(summaryNo: string, year: string, scope: ScopeCode, seq: number): string {
  const compact = summaryNo.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'SUMM'
  return `APS-${year || '2026'}-${compact}-${scope}-${String(seq).padStart(2, '0')}`
}

export function receiptSeq(state: ProxyCaseState, prefix: string): number {
  return state.receipts.filter((item) => item.receiptNo.startsWith(prefix)).length + 1
}

export function taskSeq(state: ProxyCaseState): number {
  return state.tasks.length + 1
}

/** 生成可下载的年度代理签审单文本（同时作为单据内容的唯一文案来源）。 */
export function renderSheetText(sheet: ProxySheet, state: ProxyCaseState): string {
  const grantLines = sheet.grants.map(
    (grant) =>
      `  - ${grant.zoneLabel}（${grant.zone === 'A' ? '甲' : '乙'}区）｜具名代理：${grant.agentName}｜权限：${grant.authorization}`,
  )
  const coveredZones = sheet.grants.map((grant) => grant.zoneLabel).join('、')
  const bAgent = state.actors.find((item) => item.zone === 'B')
  const bNote = sheet.scope !== 'B' && sheet.scope !== 'AB'
    ? '本单不含乙区，不得据此办理乙区核销。'
    : bAgent?.accepted
      ? '乙区具名人已接件，按核对与签章流程办理。'
      : '乙区具名人尚未接件：乙区没有签章之前，不能为乙区核销。'
  return [
    '年度代理签审单',
    '============================================================',
    `签审单编号：${sheet.sheetNo}`,
    `年度原登记号：${sheet.summaryNo}`,
    `年报期间：${sheet.period}（${sheet.periodStart} 至 ${sheet.periodEnd}）`,
    `代理范围：${sheet.scopeLabel}`,
    `签出经办人：${sheet.issuedBy}`,
    `签出时间：${sheet.issuedAt}`,
    '',
    '一、覆盖范围（本单只覆盖具名代理、对应分区与年报期间）',
    ...grantLines,
    `覆盖分区：${coveredZones}`,
    '',
    '二、签审权限规则',
    '1. 只有具名的甲区代办可以在甲区办实际采用；',
    '2. 乙区没有签章之前，不能为乙区核销；',
    `3. ${bNote}`,
    '4. 碳储量凭本年度代理签审单办理分区核销；已核销记录保留原碳库编号、',
    '   实际分区、样方和对应签名。',
    '',
    '三、签出签名',
    `年报经办人签名：${sheet.clerkSignature}`,
    '',
    '============================================================',
    '本单由生态监测台·年度汇总模块签出，数据保存在本机浏览器。',
  ].join('\n')
}
