<template>
  <div class="wo-panel" data-testid="carbon-writeoff-panel">
    <!-- 查询栏：按原碳库号 / 年度原登记号找回脉络 -->
    <section class="wo-card query-card">
      <form class="query-bar" data-testid="carbon-query-form" @submit.prevent="runQuery">
        <label class="query-field">
          <span>碳储量查询（原碳库号 / 年度原登记号）</span>
          <input
            v-model="keyword"
            data-testid="carbon-query-input"
            placeholder="例如 SUMM-0001 或 CARB-POOL-2026-0001"
            aria-label="原碳库号或年度原登记号"
          />
        </label>
        <button class="btn primary" data-testid="carbon-query-btn" type="submit">查询核销接件</button>
        <button class="btn ghost" data-testid="carbon-chip-summary" type="button" @click="useChip(ANNUAL_SUMMARY_NO)">
          SUMM-0001
        </button>
        <button class="btn ghost" data-testid="carbon-chip-pool" type="button" @click="useChip(CARBON_POOL_NO)">
          {{ CARBON_POOL_NO }}
        </button>
        <label class="actor-field">
          <span>当前办理身份</span>
          <select v-model="actorId" data-testid="actor-select" @change="onActorChange">
            <option value="clerk">年报经办人</option>
            <option value="agent-a">甲区代办（具名）</option>
            <option value="agent-b">乙区具名人 / 乙区经办人</option>
          </select>
        </label>
      </form>
      <p v-if="message" class="wo-message" :class="message.ok ? 'ok' : 'err'" data-testid="carbon-message" :data-ok="message.ok">
        {{ message.text }}
      </p>
    </section>

    <div data-testid="carbon-query-result">
      <section v-if="!pool" class="wo-card empty-card" data-testid="carbon-empty-result">
        <p v-if="queried">未找到与「{{ keyword }}」对应的碳库原单。可输入年度原登记号
          <button class="link" type="button" @click="useChip(ANNUAL_SUMMARY_NO)">SUMM-0001</button>
          或原碳库号 {{ CARBON_POOL_NO }} 再查。</p>
        <p v-else>输入年度原登记号或原碳库号，查询分区核销接件回执与办理脉络。</p>
      </section>

      <template v-else>
        <!-- 本轮真实结果总览 -->
        <section class="wo-card round-card" data-testid="carbon-round-result" :data-tone="roundState?.tone">
          <h3>{{ roundState?.title }}</h3>
          <p class="round-detail">{{ roundState?.detail }}</p>
        </section>

        <!-- 碳库原单卷宗 -->
        <section ref="dossierRef" class="wo-card dossier-card" data-testid="carbon-dossier">
          <header class="dossier-head">
            <div>
              <h3>碳库原单（脉络可从原碳库号查清）</h3>
              <p class="dossier-no">
                原碳库编号 <strong data-testid="carbon-pool-no">{{ pool.poolNo }}</strong>
                ｜年度原登记号 <strong>{{ pool.summaryNo }}</strong>
                ｜年报期间 <strong>{{ pool.period }}</strong>
                ｜{{ pool.poolType }}
              </p>
            </div>
            <RouterLink class="link" to="/summary" data-testid="goto-summary-link">
              没有签审单？回年度汇总选择代理范围签审 →
            </RouterLink>
          </header>

          <div class="table-scroll">
            <table class="data-table pool-table" data-testid="carbon-pool-lines">
              <thead>
                <tr>
                  <th>样方</th>
                  <th>实际分区</th>
                  <th>原单数量</th>
                  <th>具名代理</th>
                  <th>具名接件</th>
                  <th>核对/采用量</th>
                  <th>核对状态</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="plot in pool.plots"
                  :key="plot.plotNo"
                  :data-testid="`pool-line-${plot.zone}`"
                  :data-zone="plot.zoneLabel"
                >
                  <td>{{ plot.plotLabel }}<br /><span class="mono">{{ plot.plotNo }}</span></td>
                  <td><span class="zone-tag" :data-zone="plot.zone">{{ plot.zoneLabel }}</span></td>
                  <td><strong>{{ plot.tons }} 吨</strong></td>
                  <td>{{ plot.namedAgentName }}</td>
                  <td>
                    <span v-if="plot.accepted" class="accept-yes">已具名接件</span>
                    <span v-else class="accept-no" data-testid="b-not-accepted">乙区的具名人还没有接件</span>
                  </td>
                  <td>
                    <span v-if="plot.zone === 'A' && aFormalReceipt">{{ aFormalReceipt.tons }} 吨（已核销）</span>
                    <span v-else-if="plot.zone === 'B' && bFormalReceipt">{{ bFormalReceipt.tons }} 吨（已核销）</span>
                    <span v-else-if="combinedReceipt">{{ plot.verifiedTons ?? plot.tons }} 吨（合件已完件）</span>
                    <span v-else-if="plot.correctedTons !== undefined">更正后 {{ plot.correctedTons }} 吨</span>
                    <span v-else-if="plot.verifiedTons !== undefined">已核对 {{ plot.verifiedTons }} 吨</span>
                    <span v-else>—</span>
                  </td>
                  <td>
                    <span
                      class="plot-status"
                      :class="plotStatus(plot).cls"
                      :data-testid="`plot-status-${plot.zone}`"
                    >{{ plotStatus(plot).text }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 凭单与路径 -->
          <div class="process-bar">
            <label class="sheet-select-field">
              <span>凭年度代理签审单办理（只覆盖单内具名代理/分区/期间）</span>
              <select v-model="selectedSheetNo" data-testid="carbon-sheet-select">
                <option value="" disabled>请选择签审单</option>
                <option v-for="sheet in sheets" :key="sheet.sheetNo" :value="sheet.sheetNo" :data-testid="`sheet-option-${sheet.sheetNo}`">
                  {{ sheet.sheetNo }}｜{{ sheet.scopeLabel }}｜{{ sheet.period }}
                </option>
              </select>
              <small v-if="!sheets.length" class="warn-text" data-testid="no-sheet-hint">
                该年度登记号下还没有年度代理签审单，碳储量不能办理核销。
              </small>
            </label>
            <fieldset class="route-fieldset">
              <legend>本轮办理路径</legend>
              <label class="route-option" :class="{ active: route === 'partition' }">
                <input v-model="route" type="radio" value="partition" data-testid="route-partition" :disabled="!!caseState.route" />
                <span>按区先办（分区路径）<small>甲区先独立核销；乙区退补只核乙区待补份额</small></span>
              </label>
              <label class="route-option" :class="{ active: route === 'cosign' }">
                <input v-model="route" type="radio" value="cosign" data-testid="route-cosign" :disabled="!!caseState.route" />
                <span>跨区合件待会签（会签路径）<small>乙区续办需核完整跨区卷，双方完件才销账</small></span>
              </label>
            </fieldset>
          </div>

          <!-- 分区办理动作 -->
          <div class="action-grid" data-testid="carbon-actions">
            <div class="zone-action" data-testid="zone-action-A">
              <h4>甲区（具名代办：甲区代办，仅甲区授权）</h4>
              <p class="action-hint">
                {{ route === 'partition'
                  ? '按区先办：甲区代办凭签审单在甲区办实际采用，出具正式分区核销回执。'
                  : '跨区合件待会签：先只核对经过核对的甲区材料，甲区没有正式销账的收据。' }}
              </p>
              <button
                class="btn primary"
                data-testid="action-adopt-A"
                type="button"
                :disabled="!selectedSheetNo || !!aFormalReceipt || !!aVerifyRecord"
                @click="doAdoptA"
              >
                {{ aFormalReceipt ? `甲区已独立核销（${aFormalReceipt.receiptNo}）`
                  : aVerifyRecord ? `甲区材料已核对（${aVerifyRecord.receiptNo}，未销账）`
                  : route === 'partition' ? '甲区凭单独立核销（出具回执）' : '核对甲区材料（暂不销账）' }}
              </button>
            </div>

            <div class="zone-action" data-testid="zone-action-B">
              <h4>乙区（具名人：乙区具名人 / 乙区经办人）</h4>
              <p class="action-hint">乙区没有签章之前不能为乙区核销；核对认为资料无效时，必须实际发一件具名续办待办。</p>
              <div class="btn-row">
                <button
                  class="btn warn"
                  data-testid="b-mark-invalid"
                  type="button"
                  :disabled="!selectedSheetNo || caseState.bInvalid || !!openTask"
                  @click="doMarkInvalid"
                >
                  {{ caseState.bInvalid ? '乙区退补续办已发出' : '乙区核对认为资料无效 · 发起具名退补' }}
                </button>
                <button
                  v-if="route === 'partition'"
                  class="btn primary"
                  data-testid="b-complete-writeoff"
                  type="button"
                  :disabled="!caseState.bothRechecked || !!bFormalReceipt"
                  @click="doBComplete"
                >
                  {{ bFormalReceipt ? `乙区已核销（${bFormalReceipt.receiptNo}）` : '乙区签章并核销（出具乙区回执）' }}
                </button>
                <button
                  v-else
                  class="btn primary"
                  data-testid="cosign-complete"
                  type="button"
                  :disabled="!caseState.bothRechecked || !!combinedReceipt"
                  @click="doCosignComplete"
                >
                  {{ combinedReceipt ? `跨区合件已完件（${combinedReceipt.receiptNo}）` : '双方会签，跨区合件完件' }}
                </button>
                <button
                  class="btn"
                  data-testid="recheck-btn"
                  type="button"
                  :disabled="!returnedTask || caseState.bothRechecked"
                  @click="doRecheck"
                >
                  {{ caseState.bothRechecked ? '双方已核对数量与署名' : '双方再核对已落地的数量与署名' }}
                </button>
              </div>
              <p v-if="caseState.bothRechecked" class="recheck-box" data-testid="recheck-summary">
                双方核对一致：甲区落地 {{ aLandedTons }} 吨（署名 {{ agentA?.name }}）；
                乙区落地 {{ bLandedTons }} 吨（具名人 {{ agentB?.name }}，待最终签章/会签）。
              </p>
            </div>
          </div>
        </section>

        <!-- 分区核销接件回执 -->
        <section class="wo-card" data-testid="carbon-receipt-list-section">
          <header class="section-head"><h3>分区核销接件回执（已核销记录留原碳库编号、实际分区、样方和对应签名）</h3></header>
          <div v-if="!receipts.length" class="receipt-empty" data-testid="carbon-receipt-empty">
            未查询到分区核销接件回执：碳储量凭年度代理签审单办理核销后才会生成回执。
          </div>
          <div v-else class="receipt-list" data-testid="carbon-receipt-list">
            <article
              v-for="receipt in receipts"
              :key="receipt.receiptNo"
              class="receipt-card"
              :class="{ formal: receipt.formal, 'verify-record': !receipt.formal }"
              :data-testid="`receipt-${receipt.receiptNo}`"
            >
              <header>
                <strong>{{ receipt.receiptNo }}</strong>
                <span class="receipt-status" :data-status="receipt.status">{{ receipt.status }}</span>
              </header>
              <template v-if="receipt.lines">
                <table class="data-table receipt-lines">
                  <thead><tr><th>原碳库编号</th><th>实际分区</th><th>样方</th><th>数量</th><th>对应签名</th></tr></thead>
                  <tbody>
                    <tr v-for="(line, idx) in receipt.lines" :key="idx" :data-testid="`receipt-line-${idx}`">
                      <td class="mono">{{ line.poolNo }}</td>
                      <td>{{ line.actualZone }}</td>
                      <td class="mono">{{ line.plotNo }}</td>
                      <td>{{ line.tons }} 吨</td>
                      <td>{{ line.signerName }}</td>
                    </tr>
                  </tbody>
                </table>
              </template>
              <dl v-else class="receipt-meta">
                <dt>原碳库编号</dt><dd class="mono">{{ receipt.poolNo }}</dd>
                <dt>实际分区</dt><dd>{{ receipt.actualZone }}</dd>
                <dt>样方</dt><dd class="mono">{{ receipt.plotNo ?? '—' }}</dd>
                <dt>数量</dt><dd>{{ receipt.tons ?? '—' }} 吨</dd>
                <dt>对应签名</dt><dd>{{ receipt.signerName ?? '—' }}</dd>
                <dt>凭签审单</dt><dd class="mono">{{ receipt.sheetNo }}</dd>
                <dt>办理路径</dt><dd>{{ routeLabel(receipt.route) }}</dd>
                <dt>时间</dt><dd>{{ formatTime(receipt.createdAt) }}</dd>
              </dl>
              <p class="receipt-note">{{ receipt.note }}</p>
              <p v-if="receipt.supersededBy" class="superseded-note">该核对记录已被正式回执 {{ receipt.supersededBy }} 替代（脉络保留）。</p>
            </article>
          </div>
        </section>

        <!-- 具名续办待办（必须可领取，不能只有整单待签） -->
        <section class="wo-card" data-testid="carbon-task-section">
          <header class="section-head">
            <h3>具名续办待办（乙区经办人通过此待办接件）</h3>
            <span class="task-count">{{ tasks.filter((t) => t.status !== '已办结').length }} 件待办</span>
          </header>
          <div v-if="!tasks.length" class="task-empty" data-testid="carbon-task-empty">
            暂无可领取的具名续办。若仅显示整单待签而没有可领续办，无法办完这次核销。
          </div>
          <div v-else class="task-list" data-testid="carbon-task-list">
            <article
              v-for="task in tasks"
              :key="task.taskNo"
              class="task-card"
              :data-testid="`task-card-${task.taskNo}`"
              :data-status="task.status"
              :data-path="task.path"
            >
              <header class="task-head">
                <div>
                  <strong data-testid="task-no">{{ task.taskNo }}</strong>
                  <h4>{{ task.title }}</h4>
                </div>
                <span class="task-status-badge" :data-status="task.status" data-testid="task-status">{{ task.status }}</span>
              </header>
              <dl class="task-meta">
                <dt>具名受件人</dt>
                <dd data-testid="task-assignee">{{ task.assigneeName }}（{{ task.assigneeRoleText.includes('乙区经办人') ? '乙区经办人' : task.assigneeRoleText }}）</dd>
                <dt>所属分区 / 路径</dt>
                <dd>{{ task.zone === 'A' ? '甲区' : '乙区' }}｜{{ routeLabel(task.path) }}</dd>
                <dt>核对范围</dt>
                <dd data-testid="task-scope">{{ task.scopeText }}</dd>
                <dt>退补原因</dt>
                <dd>{{ task.reason }}</dd>
                <dt>关联卷宗</dt>
                <dd class="mono">{{ task.poolNo }}｜凭单 {{ task.sheetNo }}</dd>
              </dl>

              <!-- 待接件：可领取的续办 -->
              <div v-if="task.status === '待接件'" class="task-actions">
                <button class="btn primary" :data-testid="`task-accept-${task.taskNo}`" type="button" @click="doAccept(task)">
                  接件（乙区经办人领取此具名续办）
                </button>
              </div>

              <!-- 已接件：提交更正 -->
              <div v-else-if="task.status === '已接件'" class="correction-form">
                <label>
                  <span>更正说明</span>
                  <textarea
                    v-model="drafts[task.taskNo].note"
                    :data-testid="`correction-note-${task.taskNo}`"
                    rows="2"
                  ></textarea>
                </label>
                <label class="tons-input">
                  <span>更正后采用量（吨）</span>
                  <input
                    v-model="drafts[task.taskNo].tons"
                    type="number"
                    min="0"
                    step="0.1"
                    :data-testid="`correction-tons-${task.taskNo}`"
                  />
                </label>
                <button class="btn primary" :data-testid="`task-submit-correction-${task.taskNo}`" type="button" @click="doSubmitCorrection(task)">
                  提交更正
                </button>
              </div>

              <!-- 更正已提交：返回原申请续办 -->
              <div v-else-if="task.status === '更正已提交'" class="task-actions">
                <p class="correction-done">
                  已提交更正：{{ task.correction?.note }}（{{ task.correction?.correctedTons }} 吨）
                </p>
                <button class="btn primary" :data-testid="`task-return-${task.taskNo}`" type="button" @click="doReturn(task)">
                  返回原申请续办
                </button>
              </div>

              <!-- 已返回续办：等待双方核对 -->
              <div v-else-if="task.status === '已返回续办'" class="task-actions">
                <p class="correction-done">更正已带回原申请；请在上方「双方再核对已落地的数量与署名」后完成签章/会签。</p>
              </div>

              <div v-else class="task-done">
                <p>具名续办已办结：{{ task.completedAt ? formatTime(task.completedAt) : '' }}</p>
              </div>

              <ol class="task-events">
                <li v-for="(event, idx) in task.events" :key="idx">
                  <span class="event-time">{{ formatTime(event.at) }}</span>
                  <span class="event-actor">{{ event.actor }}</span>
                  <span class="event-action">{{ event.action }}</span>
                  <span class="event-detail">{{ event.detail }}</span>
                </li>
              </ol>
            </article>
          </div>
        </section>

        <!-- 全链路脉络 -->
        <section class="wo-card" data-testid="carbon-events-section">
          <header class="section-head"><h3>办理脉络（按原碳库号可查清，不能交付成跨区全部已办）</h3></header>
          <ol class="event-timeline" data-testid="carbon-events">
            <li v-for="(event, idx) in [...caseState.events].reverse()" :key="idx" :data-testid="`carbon-event-${idx}`">
              <span class="event-time">{{ formatTime(event.at) }}</span>
              <span class="event-actor">{{ event.actor }}</span>
              <span class="event-action">{{ event.action }}</span>
              <span class="event-detail">{{ event.detail }}</span>
            </li>
          </ol>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'

import {
  adoptZoneA,
  acceptTask,
  completeCosign,
  completeZoneBWriteoff,
  getCase,
  markBInvalid,
  queryCarbon,
  recheckLanded,
  returnToApplication,
  setCurrentActor,
  submitCorrection,
} from '@/api/proxy-service'
import {
  ANNUAL_SUMMARY_NO,
  CARBON_POOL_NO,
  ROUTE_LABEL,
  type CarbonPlot,
  type FollowUpTask,
  type OpResult,
  type ProxyCaseState,
  type RouteCode,
} from '@/domain/proxy-signoff'

type QueryResult = ReturnType<typeof queryCarbon>

const keyword = ref(ANNUAL_SUMMARY_NO)
const queried = ref(false)
const result = ref<QueryResult | null>(null)
const caseState = ref<ProxyCaseState>(getCase())
const selectedSheetNo = ref('')
const route = ref<RouteCode>('partition')
const actorId = ref<ProxyCaseState['currentActorId']>(caseState.value.currentActorId)
const message = ref<{ ok: boolean; text: string } | null>(null)
const dossierRef = ref<HTMLElement | null>(null)
const drafts = reactive<Record<string, { note: string; tons: string }>>({})

const pool = computed(() => result.value?.pool ?? null)
const sheets = computed(() => result.value?.sheets ?? [])
const receipts = computed(() => result.value?.receipts ?? [])
const tasks = computed(() => result.value?.tasks ?? [])

const agentA = computed(() => caseState.value.actors.find((a) => a.zone === 'A'))
const agentB = computed(() => caseState.value.actors.find((a) => a.zone === 'B'))

const aFormalReceipt = computed(() =>
  receipts.value.find((r) => r.kind === 'zone-writeoff' && r.zone === 'A' && r.formal),
)
const bFormalReceipt = computed(() =>
  receipts.value.find((r) => r.kind === 'zone-writeoff' && r.zone === 'B' && r.formal),
)
const aVerifyRecord = computed(() => receipts.value.find((r) => r.kind === 'verify-record'))
const combinedReceipt = computed(() => receipts.value.find((r) => r.kind === 'combined-writeoff'))
const openTask = computed(() => tasks.value.find((t) => t.status !== '已办结') ?? null)
const returnedTask = computed(() => tasks.value.find((t) => t.status === '已返回续办') ?? null)

const aLandedTons = computed(() => {
  const plotA = pool.value?.plots.find((p) => p.zone === 'A')
  return plotA?.verifiedTons ?? plotA?.tons ?? 12
})
const bLandedTons = computed(() => {
  const task = tasks.value.find((t) => t.correction)
  const plotB = pool.value?.plots.find((p) => p.zone === 'B')
  return task?.correction?.correctedTons ?? plotB?.correctedTons ?? plotB?.tons ?? 8
})

const roundState = computed<{ tone: string; title: string; detail: string } | null>(() => {
  if (!pool.value) return null
  if (combinedReceipt.value) {
    const lines = combinedReceipt.value.lines ?? []
    return {
      tone: 'done',
      title: '跨区合件已得到双方完件（不是仅整单待签）',
      detail: `合件回执 ${combinedReceipt.value.receiptNo}：${lines
        .map((line) => `${line.actualZone} ${line.tons} 吨（${line.signerName}）`)
        .join('；')}。原碳库号、实际分区、样方与双方签名均已留档。`,
    }
  }
  if (aFormalReceipt.value && bFormalReceipt.value) {
    return {
      tone: 'done',
      title: '按区先办路径完结：甲区已独立核销、乙区已签章核销',
      detail: `甲区实收 ${aLandedTons.value} 吨（回执 ${aFormalReceipt.value.receiptNo}）；乙区实收 ${bLandedTons.value} 吨（回执 ${bFormalReceipt.value.receiptNo}）。两区记录均可按原碳库号 ${pool.value.poolNo} 查清。`,
    }
  }
  if (aFormalReceipt.value) {
    return {
      tone: 'partition-progress',
      title: '按区先办：甲区已独立核销，乙区还待具名人办（乙区待补）',
      detail: `从碳储量后续操作可查到甲区实收 ${aLandedTons.value} 吨并有正式销账收据 ${aFormalReceipt.value.receiptNo}；乙区 ${bLandedTons.value} 吨仍待乙区具名人接件、更正与签章，不能交付成跨区全部已办。`,
    }
  }
  if (aVerifyRecord.value) {
    return {
      tone: 'cosign-wait',
      title: '本轮跨区合件继续待会签：只显示经过核对的甲区材料',
      detail: `甲区材料 ${aLandedTons.value} 吨已经核对并署名 ${agentA.value?.name ?? '甲区代办'}（核对记录 ${aVerifyRecord.value.receiptNo}），甲区也没有正式销账的收据；乙区 ${bLandedTons.value} 吨待具名人按完整跨区卷核对。`,
    }
  }
  if (caseState.value.bInvalid) {
    return {
      tone: 'b-return',
      title: '乙区判定资料无效，已实际发出具名续办',
      detail: '请乙区经办人在下方待办接件、提交更正并返回原申请续办；仅凭整单待签无法办完核销。',
    }
  }
  return {
    tone: 'initial',
    title: '尚未办理分区核销',
    detail: '请先在年度汇总选择代理范围并签出年度代理签审单，再在此选择签审单与办理路径，凭单办理甲区/乙区核销。',
  }
})

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function routeLabel(route: RouteCode): string {
  return ROUTE_LABEL[route]
}

/** 原单样方行的最新核对状态（退补历史保留在时间线与回执中）。 */
function plotStatus(plot: CarbonPlot): { text: string; cls: string } {
  if (combinedReceipt.value) return { text: '跨区合件已完件', cls: 'status-ok' }
  if (plot.zone === 'A' && aFormalReceipt.value) return { text: '甲区已独立核销', cls: 'status-ok' }
  if (plot.zone === 'B' && bFormalReceipt.value) return { text: '乙区已签章核销', cls: 'status-ok' }
  if (plot.invalid) return { text: '资料无效·已退补', cls: 'status-bad' }
  if (plot.verifiedTons !== undefined) return { text: '已经核对', cls: 'status-ok' }
  return { text: '待核对', cls: 'status-wait' }
}

function syncDrafts(): void {
  for (const task of caseState.value.tasks) {
    if (task.status === '已接件' && !drafts[task.taskNo]) {
      const plotB = pool.value?.plots.find((plot) => plot.zone === 'B')
      drafts[task.taskNo] = {
        note:
          task.correction?.note ??
          '乙区样方资料无效项已补正：样方编号、落点位置与实测数量核对一致，申请重新核对。',
        tons: String(task.correction?.correctedTons ?? plotB?.tons ?? 8),
      }
    }
  }
}

function refreshAll(): void {
  caseState.value = getCase()
  result.value = queryCarbon(keyword.value)
  queried.value = true
  const sheetNos = sheets.value.map((sheet) => sheet.sheetNo)
  if (!selectedSheetNo.value || !sheetNos.includes(selectedSheetNo.value)) {
    selectedSheetNo.value = sheetNos.length ? sheetNos[sheetNos.length - 1] : ''
  }
  if (caseState.value.route) route.value = caseState.value.route
  actorId.value = caseState.value.currentActorId
  syncDrafts()
}

function runQuery(): void {
  message.value = null
  refreshAll()
}

function useChip(value: string): void {
  keyword.value = value
  message.value = null
  refreshAll()
}

function onActorChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as ProxyCaseState['currentActorId']
  caseState.value = setCurrentActor(value)
}

function report(res: OpResult): void {
  message.value = { ok: res.ok, text: res.message }
  refreshAll()
}

function doAdoptA(): void {
  if (!pool.value || !selectedSheetNo.value) return
  report(adoptZoneA({ poolNo: pool.value.poolNo, sheetNo: selectedSheetNo.value, route: route.value }))
}

function doMarkInvalid(): void {
  if (!pool.value || !selectedSheetNo.value) return
  report(
    markBInvalid({
      poolNo: pool.value.poolNo,
      sheetNo: selectedSheetNo.value,
      route: route.value,
    }),
  )
}

function doAccept(task: FollowUpTask): void {
  report(acceptTask(task.taskNo))
}

function doSubmitCorrection(task: FollowUpTask): void {
  const draft = drafts[task.taskNo]
  const tons = draft?.tons ? Number(draft.tons) : undefined
  report(submitCorrection(task.taskNo, { note: draft?.note, correctedTons: tons }))
}

async function doReturn(task: FollowUpTask): Promise<void> {
  const res = returnToApplication(task.taskNo)
  report(res)
  if (res.ok) {
    keyword.value = task.poolNo
    refreshAll()
    await nextTick()
    dossierRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

function doRecheck(): void {
  if (!pool.value) return
  report(recheckLanded({ poolNo: pool.value.poolNo }))
}

function doBComplete(): void {
  if (!pool.value) return
  report(completeZoneBWriteoff({ poolNo: pool.value.poolNo }))
}

function doCosignComplete(): void {
  if (!pool.value) return
  report(completeCosign({ poolNo: pool.value.poolNo }))
}

onMounted(() => {
  refreshAll()
})
</script>

<style scoped>
.wo-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.wo-card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
}
.query-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
}
.query-field {
  flex: 1 1 280px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
.query-field input,
.actor-field select,
.sheet-select-field select,
.correction-form input,
.correction-form textarea {
  font: inherit;
  border: 1px solid #9eafa4;
  border-radius: 6px;
  padding: 8px 10px;
  background: #fff;
}
.actor-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
.wo-message {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.6;
}
.wo-message.ok {
  background: #e7f4ec;
  border: 1px solid #b7dcc6;
  color: #16503a;
}
.wo-message.err {
  background: #fdeceb;
  border: 1px solid #f3c2bd;
  color: #b42318;
}
.empty-card {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.8;
}
.round-card h3 {
  margin: 0 0 6px;
  font-size: 16px;
}
.round-card[data-tone='done'] {
  border-left: 4px solid #22c55e;
  background: #f3fbf6;
}
.round-card[data-tone='partition-progress'] {
  border-left: 4px solid #1f6feb;
  background: #f4f8ff;
}
.round-card[data-tone='cosign-wait'] {
  border-left: 4px solid #d97706;
  background: #fff9ef;
}
.round-card[data-tone='b-return'] {
  border-left: 4px solid #dc2626;
  background: #fef5f4;
}
.round-card[data-tone='initial'] {
  border-left: 4px solid #94a3b8;
  background: #f8fafc;
}
.round-detail {
  margin: 0;
  font-size: 13px;
  line-height: 1.8;
  color: #334155;
}
.dossier-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
  margin-bottom: 12px;
}
.dossier-head h3,
.section-head h3 {
  margin: 0;
  font-size: 16px;
  color: #192e27;
}
.dossier-no {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.8;
}
.mono {
  font-family: 'IBM Plex Mono', ui-monospace, monospace;
  font-size: 12px;
}
.zone-tag {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-weight: 700;
  font-size: 12px;
}
.zone-tag[data-zone='A'] {
  background: #dde8f7;
  color: #1d4e89;
}
.zone-tag[data-zone='B'] {
  background: #f7e4d4;
  color: #8a4b1d;
}
.accept-yes {
  color: #16503a;
  font-weight: 600;
}
.accept-no {
  color: #b42318;
  font-weight: 600;
}
.status-ok {
  color: #16503a;
  font-weight: 600;
}
.status-bad {
  color: #b42318;
  font-weight: 700;
}
.status-wait {
  color: var(--muted);
}
.process-bar {
  display: grid;
  grid-template-columns: minmax(260px, 1.2fr) minmax(320px, 1fr);
  gap: 14px;
  margin: 14px 0;
}
.sheet-select-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--muted);
}
.sheet-select-field select {
  font-size: 13px;
}
.warn-text {
  color: #b42318;
}
.route-fieldset {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  margin: 0;
}
.route-fieldset legend {
  font-size: 12px;
  color: #344e40;
  font-weight: 700;
  padding: 0 6px;
}
.route-option {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 6px 4px;
  font-size: 13px;
  cursor: pointer;
}
.route-option.active span {
  font-weight: 700;
  color: #175849;
}
.route-option small {
  display: block;
  color: var(--muted);
  font-weight: 400;
  margin-top: 2px;
}
.action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.zone-action {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
  background: #fbfdfc;
}
.zone-action h4 {
  margin: 0 0 6px;
  font-size: 14px;
  color: #192e27;
}
.action-hint {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.7;
  min-height: 42px;
}
.btn.warn {
  background: #fff4ec;
  border-color: #e0a07a;
  color: #8a4b1d;
}
.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.recheck-box {
  margin: 10px 0 0;
  padding: 8px 10px;
  background: #eef6f0;
  border-radius: 6px;
  font-size: 12.5px;
  color: #16503a;
  line-height: 1.7;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.task-count {
  font-size: 12px;
  color: var(--muted);
  background: #eef2f7;
  border-radius: 999px;
  padding: 2px 10px;
}
.receipt-empty,
.task-empty {
  padding: 16px;
  border: 1px dashed #9eafa4;
  border-radius: 8px;
  color: var(--muted);
  font-size: 13px;
  background: #f7faf8;
  line-height: 1.8;
}
.receipt-list,
.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.receipt-card,
.task-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  background: #fbfdfc;
}
.receipt-card.formal {
  border-left: 4px solid #175849;
}
.receipt-card.verify-record {
  border-left: 4px solid #d97706;
  background: #fffdf8;
}
.receipt-card header,
.task-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}
.receipt-card header strong {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 13px;
}
.receipt-status,
.task-status-badge {
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #eef2f7;
  color: #334155;
  white-space: nowrap;
}
.receipt-status[data-status='已核销'],
.task-status-badge[data-status='已办结'] {
  background: #dcf3e4;
  color: #16503a;
  font-weight: 700;
}
.receipt-status[data-status='合件已完件'] {
  background: #dce9cc;
  color: #163e32;
  font-weight: 700;
}
.receipt-status[data-status^='核对记录'] {
  background: #fdeecd;
  color: #8a5a12;
}
.task-status-badge[data-status='待接件'] {
  background: #fdeceb;
  color: #b42318;
  font-weight: 700;
}
.task-status-badge[data-status='已接件'] {
  background: #e3edfb;
  color: #1d4e89;
  font-weight: 700;
}
.task-status-badge[data-status='更正已提交'],
.task-status-badge[data-status='已返回续办'] {
  background: #fdeecd;
  color: #8a5a12;
  font-weight: 700;
}
.receipt-meta,
.task-meta {
  display: grid;
  grid-template-columns: 104px 1fr;
  gap: 6px 12px;
  margin: 0;
  font-size: 12.5px;
}
.receipt-meta dt,
.task-meta dt {
  color: var(--muted);
}
.receipt-meta dd,
.task-meta dd {
  margin: 0;
  min-width: 0;
  line-height: 1.6;
}
.receipt-note,
.correction-done,
.task-done p {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: #334155;
  line-height: 1.7;
}
.superseded-note {
  margin: 6px 0 0;
  font-size: 12px;
  color: #8a5a12;
}
.receipt-lines {
  margin-top: 8px;
}
.task-head h4 {
  margin: 4px 0 0;
  font-size: 15px;
}
.task-head strong {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 13px;
  color: #173c32;
}
.task-actions {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.correction-form {
  margin-top: 12px;
  display: grid;
  grid-template-columns: 1fr 150px auto;
  gap: 10px;
  align-items: end;
}
.correction-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
.correction-form textarea {
  resize: vertical;
}
.task-events {
  margin: 12px 0 0;
  padding: 10px 12px;
  background: #f4f7f5;
  border-radius: 8px;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.task-events li,
.event-timeline li {
  display: grid;
  grid-template-columns: 138px 110px 150px 1fr;
  gap: 8px;
  font-size: 12px;
  line-height: 1.6;
}
.task-events .event-time,
.event-timeline .event-time {
  color: var(--muted);
  font-family: 'IBM Plex Mono', monospace;
}
.task-events .event-actor,
.event-timeline .event-actor {
  color: #175849;
  font-weight: 700;
}
.task-events .event-action,
.event-timeline .event-action {
  color: #344e40;
  font-weight: 600;
}
.event-timeline {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.event-timeline li {
  padding: 8px 10px;
  background: #f7faf8;
  border-radius: 6px;
  border-left: 3px solid #708c70;
}
@media (max-width: 980px) {
  .process-bar,
  .action-grid {
    grid-template-columns: 1fr;
  }
  .correction-form {
    grid-template-columns: 1fr;
  }
  .task-events li,
  .event-timeline li {
    grid-template-columns: 1fr;
  }
}
</style>
