<template>
  <section class="page carbon-page" data-module="carbon">
    <header class="page-head">
      <div>
        <h2>碳储量</h2>
        <p class="page-desc">
          凭<strong>年度代理签审单</strong>办理甲区、乙区分区核销：按原碳库号查清脉络，
          具名代理分区授权、乙区签章前不得核销，退补必须有可领取的具名续办。
        </p>
      </div>
      <div class="page-actions carbon-tabs" role="tablist" aria-label="碳储量功能页签">
        <button
          class="btn"
          :class="{ primary: activeTab === 'writeoff' }"
          data-testid="carbon-tab-writeoff"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'writeoff'"
          @click="activeTab = 'writeoff'"
        >
          分区核销工作台
        </button>
        <button
          class="btn"
          :class="{ primary: activeTab === 'records' }"
          data-testid="carbon-tab-records"
          type="button"
          role="tab"
          :aria-selected="activeTab === 'records'"
          @click="activeTab = 'records'"
        >
          碳储量登记记录
        </button>
      </div>
    </header>

    <div v-show="activeTab === 'writeoff'" class="tab-pane" data-testid="carbon-writeoff-tab">
      <CarbonWriteoffPanel />
    </div>
    <div v-show="activeTab === 'records'" class="tab-pane" data-testid="carbon-records-tab">
      <WorkbenchView module-key="carbon" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import WorkbenchView from '@/views/WorkbenchView.vue'
import CarbonWriteoffPanel from '@/views/carbon/CarbonWriteoffPanel.vue'

const activeTab = ref<'writeoff' | 'records'>('writeoff')
</script>

<style scoped>
.carbon-tabs {
  flex-wrap: wrap;
}
.tab-pane {
  min-width: 0;
}
</style>
