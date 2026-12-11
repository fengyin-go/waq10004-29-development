<template>
  <section class="page proxy-console-page">
    <header class="page-head">
      <div>
        <h2>代理签审台</h2>
        <p class="page-desc">
          年度代理签审单与碳储量分区核销的统一办理台：选代理范围签单、凭单核销、
          乙区退补具名续办、接件更正、返回原申请、双方核对数量与署名直至完件。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/summary" data-testid="console-goto-summary">年度汇总签审</RouterLink>
        <RouterLink class="btn primary" to="/carbon" data-testid="console-goto-carbon">碳储量核销</RouterLink>
      </div>
    </header>
    <CarbonWriteoffPanel />
  </section>
</template>

<script setup lang="ts">
import CarbonWriteoffPanel from '@/views/carbon/CarbonWriteoffPanel.vue'
</script>
