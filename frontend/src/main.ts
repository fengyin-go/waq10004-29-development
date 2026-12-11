import { createApp } from 'vue'

import App from './App.vue'
import router from './router'
import { installDebugApi } from '@/api/debug'
import './styles/global.css'

installDebugApi()

const app = createApp(App)
app.use(router)
app.mount('#app')
