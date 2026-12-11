import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import SummaryView from '@/views/summary/SummaryView.vue'
import CarbonView from '@/views/carbon/CarbonView.vue'
import ProxyConsoleView from '@/views/proxy/ProxyConsoleView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/summary', name: 'summary', component: SummaryView },
    { path: '/carbon', name: 'carbon', component: CarbonView },
    { path: '/proxy', name: 'proxy-console', component: ProxyConsoleView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
