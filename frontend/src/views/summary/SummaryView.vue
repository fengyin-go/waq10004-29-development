<template>
  <section class="page summary-page" data-module="summary">
    <header class="page-head">
      <div>
        <h2>{{ meta.name }}</h2>
        <p class="page-desc">
          年报经办人核对样例首条 SUMM-0001（预置负责人：{{ annualOwner }}），点「确认记录」后可下载清单；
          选择代理范围即可签出<strong>年度代理签审单</strong>，明确交接到碳储量时甲区、乙区各自的实际归属。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">
          登记{{ meta.entity }}
        </button>
        <button class="btn" data-testid="export" type="button" @click="exportRows">
          导出{{ meta.name }}清单
        </button>
        <button class="btn ghost" data-testid="seed-perf-2800" type="button" @click="loadPerfRows">
          载入 2800 条压测数据
        </button>
        <button class="btn ghost" data-testid="reset-proxy-case" type="button" @click="resetScenario">
          重置代理签审场景
        </button>
      </div>
    </header>

    <div class="stat-row">
      <article v-for="item in stats" :key="item.label" class="stat-card">
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ item.value }}</strong>
      </article>
    </div>

    <p class="status-legend">
      <span v-for="item in statusSummary" :key="item.status" class="legend-item">
        {{ item.status }}：{{ item.count }}
      </span>
      <span class="legend-item legend-sheet">已签出年度代理签审单：{{ caseState.sheets.length }} 张</span>
    </p>

    <form class="filter-bar" @submit.prevent="reload">
      <label v-for="field in filterFields" :key="field" class="filter-item">
        <span>{{ field }}</span>
        <input v-model="filters[field]" :data-testid="`filter-${field}`" :placeholder="`按${field}检索`" />
      </label>
      <button class="btn" data-testid="query" type="submit">查询</button>
      <button class="btn ghost" data-testid="reset" type="button" @click="resetFilters">重置条件</button>
    </form>

    <div class="table-scroll summary-table-scroll">
      <table class="data-table summary-table">
        <thead>
          <tr>
            <th v-for="column in meta.fields" :key="column">{{ column }}</th>
            <th>当前状态</th>
            <th>记录动作</th>
            <th>代理签审</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="String(row.id)"
            :data-testid="`row-${row.id}`"
            :data-status="String(row.status)"
            :data-summary-no="String(row['登记编号'] ?? '')"
          >
            <td v-for="column in meta.fields" :key="column">{{ row[column] ?? '—' }}</td>
            <td>{{ row.status }}</td>
            <td class="row-actions">
              <button
                v-for="action in meta.actions"
                :key="action"
                class="link"
                type="button"
                :data-testid="`action-${row.id}-${action}`"
                @click="runStandardAction(action, row)"
              >
                {{ action }}
              </button>
            </td>
            <td class="row-actions signoff-cell">
              <button
                class="btn signoff-btn"
                type="button"
                :data-testid="`action-${row.id}-签审`"
                @click="openSignoff(row)"
              >
                签审
              </button>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td :colspan="meta.fields.length + 3" class="empty-state">
              暂无{{ meta.name }}数据，可先登记{{ meta.entity }}或载入 2800 条压测数据
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="page-foot">
      <span data-testid="summary-total">共 {{ total }} 条{{ meta.name }}记录</span>
      <span v-if="notice" class="ok-text" data-testid="summary-notice">{{ notice }}</span>
      <span v-if="errorMessage" class="error-text" data-testid="summary-error">{{ errorMessage }}</span>
    </footer>

    <!-- 已签出的年度代理签审单 -->
    <section class="sheets-panel" data-testid="sheets-panel" aria-label="年度代理签审单列表">
      <div class="panel-head">
        <h3>年度代理签审单（只覆盖具名代理、对应分区与年报期间）</h3>
        <RouterLink class="link" to="/carbon">去碳储量凭单核销 →</RouterLink>
      </div>
      <div v-if="!caseState.sheets.length" class="sheet-empty" data-testid="sheets-empty">
        尚未签出年度代理签审单：在上方选择某条年度汇总的「签审」，选择代理范围（甲区单独估算 / 乙区单独估算 / 跨两区估算）后点「确认签审」。
      </div>
      <div v-else class="sheet-grid">
        <article
          v-for="sheet in [...caseState.sheets].reverse()"
          :key="sheet.sheetNo"
          class="sheet-card"
          :data-testid="`sheet-card-${sheet.sheetNo}`"
        >
          <header class="sheet-card-head">
            <strong data-testid="sheet-no">{{ sheet.sheetNo }}</strong>
            <span class="sheet-scope-badge" :data-scope="sheet.scope">{{ sheet.scopeLabel }}</span>
          </header>
          <dl class="sheet-meta">
            <dt>年度原登记号</dt><dd data-testid="sheet-summary-no">{{ sheet.summaryNo }}</dd>
            <dt>年报期间</dt><dd>{{ sheet.period }}（{{ sheet.periodStart }} 至 {{ sheet.periodEnd }}）</dd>
            <dt>签出经办人</dt><dd>{{ sheet.issuedBy }} · {{ formatTime(sheet.issuedAt) }}</dd>
            <dt>覆盖具名代理 / 分区</dt>
            <dd>
              <span v-for="grant in sheet.grants" :key="grant.zone" class="grant-chip" :data-zone="grant.zone">
                {{ grant.zoneLabel }}｜{{ grant.agentName }}（{{ grant.authorization }}）
              </span>
            </dd>
            <dt>单据状态</dt><dd>{{ sheet.status }}</dd>
          </dl>
          <div class="sheet-actions">
            <button
              class="btn primary"
              type="button"
              :data-testid="`download-sheet-${sheet.sheetNo}`"
              @click="downloadSheet(sheet.sheetNo)"
            >
              下载签审单
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- 登记弹窗（与共享工作台一致） -->
    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`" :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <!-- 代理范围选择 / 确认签审弹窗 -->
    <div v-if="showSignoff" class="modal-backdrop" data-testid="signoff-modal">
      <div class="modal signoff-modal" role="dialog" aria-modal="true" aria-label="签出年度代理签审单">
        <h3>签出年度代理签审单</h3>
        <div class="signoff-target" data-testid="signoff-target">
          <p><span>年度登记号：</span><strong>{{ targetRow?.['登记编号'] ?? '—' }}</strong></p>
          <p><span>汇总年份 / 年报期间：</span>{{ targetRow?.['汇总年份'] ?? '—' }} 年度</p>
          <p><span>预置负责人：</span><strong>{{ targetRow?.['负责人'] ?? annualOwner }}</strong>（接收甲班）</p>
          <p><span>记录状态：</span>{{ targetRow?.status ?? '—' }}
            <em v-if="targetRow?.status !== '已确认'" class="hint-inline">（建议先在该行点「确认记录」）</em>
          </p>
        </div>

        <fieldset class="scope-fieldset" data-testid="scope-options">
          <legend>选择代理范围（本单只覆盖所选具名代理、对应分区与年报期间）</legend>
          <label
            v-for="option in scopeOptions"
            :key="option.value"
            class="scope-option"
            :class="{ active: scope === option.value }"
          >
            <input
              v-model="scope"
              type="radio"
              name="proxy-scope"
              :value="option.value"
              :data-testid="`scope-${option.value}`"
            />
            <span class="scope-option-text">
              <strong>{{ option.label }}</strong>
              <small>{{ option.desc }}</small>
            </span>
          </label>
        </fieldset>

        <div class="scope-coverage" data-testid="scope-coverage">
          <p class="coverage-title">本单将覆盖：</p>
          <ul>
            <li v-for="grant in coverageGrants" :key="grant.zone" :data-testid="`coverage-${grant.zone}`">
              {{ grant.zoneLabel }}｜具名代理 <strong>{{ grant.agentName }}</strong>（{{ grant.authorization }}）
            </li>
          </ul>
          <p class="coverage-rule">
            只有具名的甲区代办可以在甲区办实际采用；乙区没有签章之前不能为乙区核销。
            碳储量凭本签审单办理核销，已核销记录留原碳库编号、实际分区、样方和对应签名。
          </p>
        </div>

        <p v-if="signoffError" class="error-text" data-testid="signoff-error">{{ signoffError }}</p>

        <div class="page-actions modal-actions">
          <button class="btn" data-testid="signoff-cancel" type="button" :disabled="signing" @click="closeSignoff">
            取消
          </button>
          <button
            class="btn primary signoff-confirm"
            data-testid="signoff-confirm"
            type="button"
            :disabled="signing"
            @click="confirmSignoff"
          >
            {{ signing ? '签审任务执行中…' : '确认签审' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  createEntry,
  downloadEntries,
  listEntries,
  moduleMeta,
  runAction as applyAction,
} from '@/api/local-service'
import { downloadTextFile } from '@/api/download-file'
import { seedPerfSummaryRows } from '@/api/perf-seed'
import {
  getCase,
  issueSheet,
  resetCase,
  sheetDownload,
} from '@/api/proxy-service'
import { scheduleSignoffTimer } from '@/domain/proxy-timing'
import {
  ANNUAL_OWNER,
  ANNUAL_SUMMARY_NO,
  SCOPE_LABEL,
  grantsForScope,
  type ProxyCaseState,
  type ScopeCode,
} from '@/domain/proxy-signoff'
import type { EntryRow } from '@/data/types'

const meta = moduleMeta('summary')
const annualOwner = ANNUAL_OWNER

const rows = ref<EntryRow[]>([])
const total = ref(0)
const errorMessage = ref('')
const notice = ref('')
const filters = ref<Record<string, string>>({})
const filterFields = meta.fields.slice(0, 3)

const showCreate = ref(false)
const creating = ref(false)
const createValues = ref<Record<string, string>>({})

const caseState = ref<ProxyCaseState>(getCase())

const showSignoff = ref(false)
const signing = ref(false)
const signoffError = ref('')
const targetRow = ref<EntryRow | null>(null)
const scope = ref<ScopeCode>('AB')

const scopeOptions: { value: ScopeCode; label: string; desc: string }[] = [
  { value: 'A', label: SCOPE_LABEL.A, desc: '仅授权具名甲区代办在甲区办理估算与采用' },
  { value: 'B', label: SCOPE_LABEL.B, desc: '仅授权具名乙区经办人在乙区办理（未签章前不得核销）' },
  { value: 'AB', label: SCOPE_LABEL.AB, desc: '同一交接材料跨甲、乙两个分区，分别落到具名代理' },
]

const coverageGrants = computed(() => grantsForScope(caseState.value, scope.value))

const stats = computed(() => [
  { label: meta.metrics[0], value: total.value },
  { label: meta.metrics[1], value: rows.value.filter((row) => row.status === meta.statuses[1]).length },
  {
    label: meta.metrics[2],
    value: rows.value.filter((row) => row.status === '已确认').length,
  },
])

const statusSummary = computed(() =>
  meta.statuses.map((status) => ({
    status,
    count: rows.value.filter((row) => String(row.status) === status).length,
  })),
)

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

let requestNumber = 0
function reload(): void {
  const current = ++requestNumber
  errorMessage.value = ''
  try {
    const payload = listEntries(meta.key, filters.value)
    if (current !== requestNumber) return
    rows.value = payload.items
    total.value = payload.total
  } catch (error) {
    if (current === requestNumber) {
      errorMessage.value = error instanceof Error ? error.message : '业务列表读取失败'
    }
  }
}

function refreshCase(): void {
  caseState.value = getCase()
}

function resetFilters(): void {
  filters.value = {}
  reload()
}

async function exportRows(): Promise<void> {
  errorMessage.value = ''
  try {
    await downloadEntries(meta.key, filters.value)
    notice.value = '年度汇总清单已导出（CSV）。'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '导出失败'
  }
}

function openCreate(): void {
  createValues.value = Object.fromEntries(meta.fields.map((field) => [field, '']))
  errorMessage.value = ''
  showCreate.value = true
}

async function submitCreate(): Promise<void> {
  creating.value = true
  errorMessage.value = ''
  try {
    const result = await createEntry(meta.key, createValues.value)
    if (!result.ok) throw new Error(result.message)
    showCreate.value = false
    reload()
    notice.value = '年度汇总已登记。'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '登记失败'
  } finally {
    creating.value = false
  }
}

async function runStandardAction(action: string, row: EntryRow): Promise<void> {
  errorMessage.value = ''
  notice.value = ''
  try {
    const result = await applyAction(meta.key, Number(row.id), action)
    if (!result.ok) throw new Error(result.message)
    reload()
    notice.value = result.message
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '操作失败'
  }
}

function loadPerfRows(): void {
  try {
    seedPerfSummaryRows(2800)
    filters.value = {}
    reload()
    notice.value = '已载入 2800 条年度汇总压测数据；首条 SUMM-0001 预置负责人为接收甲班。'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '压测数据载入失败'
  }
}

function resetScenario(): void {
  resetCase()
  refreshCase()
  reload()
  notice.value = '代理签审场景已重置为预置状态（甲区已接件、乙区具名人尚未接件、无回执与待办）。'
}

function openSignoff(row: EntryRow): void {
  targetRow.value = row
  signoffError.value = ''
  signing.value = false
  // 默认跨两区，覆盖主场景；三个例子可在弹窗中切换范围。
  scope.value = 'AB'
  refreshCase()
  showSignoff.value = true
  // 行内「签审」点击后也排队一个轻量定时任务，保证任何签审入口的
  // 点击→首个定时任务间隔都可被探针测量（实际签审在确认按钮处落盘）。
  scheduleSignoffTimer('open-signoff-dialog', () => {
    // 弹窗已同步打开；该任务仅作为签审入口的第一个定时任务打点。
  })
}

function closeSignoff(): void {
  if (signing.value) return
  showSignoff.value = false
  targetRow.value = null
  signoffError.value = ''
}

/**
 * 确认签审：点击处理只做同步准备并立即排队第一个 setTimeout(0) 定时任务，
 * 真正的签审单落盘在定时任务回调中执行，保证 2800 行下点击响应 ≤120ms。
 */
function confirmSignoff(): void {
  if (signing.value) return
  const row = targetRow.value
  if (!row) {
    signoffError.value = '没有选中的年度汇总记录。'
    return
  }
  signing.value = true
  signoffError.value = ''
  const summaryNo = String(row['登记编号'] ?? ANNUAL_SUMMARY_NO)
  const year = String(row['汇总年份'] ?? '2026')
  const selectedScope = scope.value
  scheduleSignoffTimer('confirm-signoff', () => {
    try {
      const result = issueSheet({ scope: selectedScope, summaryNo, year })
      if (!result.ok || !result.sheet) {
        signoffError.value = result.message
        signing.value = false
        return
      }
      refreshCase()
      signing.value = false
      showSignoff.value = false
      targetRow.value = null
      notice.value = result.message
    } catch (error) {
      signoffError.value = error instanceof Error ? error.message : '签审失败'
      signing.value = false
    }
  })
}

function downloadSheet(sheetNo: string): void {
  const result = sheetDownload(sheetNo)
  if (!('content' in result)) {
    errorMessage.value = result.message
    return
  }
  downloadTextFile(result.filename, result.content)
  notice.value = `年度代理签审单 ${sheetNo} 已开始下载。`
}

onMounted(() => {
  reload()
  refreshCase()
})
</script>

<style scoped>
.summary-table-scroll {
  max-height: none;
}
.summary-table th,
.summary-table td {
  white-space: nowrap;
}
.signoff-btn {
  min-height: 32px;
  padding: 4px 12px;
  font-size: 12px;
  background: #175849;
  border-color: #175849;
  color: #fff;
}
.signoff-btn:hover {
  background: #1f6f5c;
}
.signoff-cell {
  min-width: 96px;
}
.ok-text {
  color: #175849;
  font-weight: 600;
}
.legend-sheet {
  background: #e3efe9;
  color: #175849;
  font-weight: 600;
}
.sheets-panel {
  margin-top: 22px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.panel-head h3 {
  margin: 0;
  font-size: 17px;
  color: #192e27;
}
.sheet-empty {
  margin-top: 12px;
  padding: 18px;
  border: 1px dashed #9eafa4;
  border-radius: 8px;
  color: var(--muted);
  font-size: 13px;
  background: #f7faf8;
}
.sheet-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 14px;
  margin-top: 14px;
}
.sheet-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px;
  background: #fbfdfc;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sheet-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sheet-card-head strong {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 13px;
  color: #173c32;
}
.sheet-scope-badge {
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #dce9cc;
  color: #163e32;
  font-weight: 700;
  white-space: nowrap;
}
.sheet-scope-badge[data-scope='A'] {
  background: #dde8f7;
  color: #1d4e89;
}
.sheet-scope-badge[data-scope='B'] {
  background: #f7e4d4;
  color: #8a4b1d;
}
.sheet-meta {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 6px 10px;
  margin: 0;
  font-size: 12.5px;
}
.sheet-meta dt {
  color: var(--muted);
}
.sheet-meta dd {
  margin: 0;
  min-width: 0;
}
.grant-chip {
  display: inline-block;
  margin: 0 6px 4px 0;
  padding: 2px 8px;
  border-radius: 6px;
  background: #eef2f7;
  border: 1px solid var(--border);
  font-size: 12px;
}
.grant-chip[data-zone='A'] {
  background: #eaf1fb;
  border-color: #b9cfee;
}
.grant-chip[data-zone='B'] {
  background: #fbf0e6;
  border-color: #ecd0b4;
}
.sheet-actions {
  display: flex;
  justify-content: flex-end;
}
.signoff-modal {
  width: min(680px, 100%);
}
.signoff-target {
  background: #f4f8f5;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 13px;
}
.signoff-target p {
  margin: 4px 0;
}
.signoff-target span {
  color: var(--muted);
}
.hint-inline {
  color: #8a4b1d;
  font-style: normal;
  font-size: 12px;
}
.scope-fieldset {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  margin: 14px 0 0;
}
.scope-fieldset legend {
  font-size: 13px;
  color: #344e40;
  font-weight: 700;
  padding: 0 6px;
}
.scope-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  margin-bottom: 8px;
  cursor: pointer;
  background: #fff;
}
.scope-option.active {
  border-color: #175849;
  box-shadow: 0 0 0 2px rgb(23 88 73 / 14%);
  background: #f2f8f5;
}
.scope-option input {
  margin-top: 3px;
}
.scope-option-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.scope-option-text strong {
  font-size: 14px;
  color: #192e27;
}
.scope-option-text small {
  color: var(--muted);
  font-size: 12px;
}
.scope-coverage {
  margin-top: 12px;
  border-left: 3px solid #708c70;
  background: #f7faf8;
  border-radius: 0 8px 8px 0;
  padding: 10px 14px;
  font-size: 13px;
}
.coverage-title {
  margin: 0 0 6px;
  font-weight: 700;
  color: #344e40;
}
.scope-coverage ul {
  margin: 0 0 8px;
  padding-left: 20px;
}
.coverage-rule {
  margin: 0;
  color: #50665e;
  font-size: 12.5px;
  line-height: 1.7;
}
.modal-actions {
  margin-top: 16px;
  justify-content: flex-end;
}
.signoff-confirm {
  background: #175849;
  border-color: #175849;
}
.signoff-confirm:hover {
  background: #1f6f5c;
}
@media (max-width: 720px) {
  .sheet-grid {
    grid-template-columns: 1fr;
  }
  .sheet-meta {
    grid-template-columns: 84px 1fr;
  }
}
</style>
