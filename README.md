# 生态监测台

生态监测站记录野外样方数据，沿样线核对比对植被覆盖与物种分布。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 监测样地 | `plot` | 监测样地 | 样地编号、样地类型、所在区域 |
| 植被样方 | `quadrat` | 植被样方 | 样方编号、植被类型、盖度 |
| 土壤剖面 | `soil` | 土壤剖面 | 剖面编号、土层深度、土壤类型 |
| 水样记录 | `watersample` | 水样记录 | 采样点编号、pH值、溶解氧 |
| 空气质量 | `airquality` | 空气质量 | 监测站点、污染物、浓度值 |
| 动物观测 | `wildlife` | 动物观测 | 物种名称、个体数量、活动类型 |
| 物候记录 | `phenology` | 物候记录 | 物种名称、物候阶段、记录日期 |
| 冠层覆盖 | `canopy` | 冠层覆盖 | 观测点编号、覆盖类型、郁闭度 |
| 凋落物 | `litter` | 凋落物 | 收集器编号、干重、收集日期 |
| 根系采样 | `root` | 根系采样 | 采样深度、根生物量、采样日期 |
| 昆虫诱捕 | `insect` | 昆虫诱捕 | 诱捕器编号、诱捕方式、捕获数量 |
| 鸟类调查 | `bird` | 鸟类调查 | 调查样线、鸟种名称、遇见数量 |
| 两栖调查 | `amphibian` | 两栖调查 | 调查水体、物种名称、数量统计 |
| 栖息地评估 | `habitat` | 栖息地评估 | 评估区域、栖息地类型、质量等级 |
| 干扰记录 | `disturbance` | 干扰记录 | 干扰类型、影响面积、发生日期 |
| 恢复样地 | `restoration` | 恢复样地 | 恢复措施、实施年份、覆盖面积 |
| 碳储量 | `carbon` | 碳储量 | 碳库类型、碳密度、估算方法 |
| 年度汇总 | `summary` | 年度汇总 | 汇总年份、监测指标、汇总人员 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `eco-monitor:entries` 这一项，或调用 `resetModule(模块)`。

## 年度代理签审与碳储量分区核销

年度汇总（`/summary`）在通用登记/确认能力之外，新增了「具名代理 + 分区签审权限」链路；
碳储量（`/carbon` 的「分区核销工作台」页签，`/proxy` 为同一工作台的独立入口）凭年度代理
签审单办理分区核销。

- 预置样例首条 `SUMM-0001` 的负责人为 `接收甲班`（`src/data/seed.ts`）。
- 在年度汇总该行点「签审」，选择代理范围：`甲区单独估算`（仅具名甲区代办）、
  `乙区单独估算`（仅具名乙区具名人/乙区经办人）、`跨两区估算`（甲、乙两分区），
  点「确认签审」后生成《年度代理签审单》（编号如 `APS-2026-SUMM0001-AB-01`），
  可下载 txt 单据；单据只覆盖所选具名代理、对应分区与年报期间，越区办理会被领域层拦截。
- 预置同一碳库原单 `CARB-POOL-2026-0001` 关联 `SUMM-0001`：甲区样方
  `QUAD-JIA-2026-01` 12 吨（甲区代办已具名接件），乙区样方 `QUAD-YI-2026-01` 8 吨
  （乙区具名人初始尚未接件，乙区未签章前不得核销）。
- 两条办理路径：
  - **按区先办（分区路径）**：甲区凭单独立核销并出具正式回执（留原碳库编号、实际分区、
    样方、签名）；乙区核对判定资料无效时实际发出一件指派乙区具名人的具名续办待办，
    该待办只核乙区待补份额（8 吨）；乙区经办人「接件 → 提交更正 → 返回原申请续办 →
    双方核对数量与署名 → 乙区签章核销」。
  - **跨区合件待会签（会签路径）**：甲区只留下核对记录、没有正式销账收据；乙区续办需核
    完整跨区卷（甲 12 + 乙 8 = 20 吨）；双方核对后会签出逐区保留编号/分区/样方/签名的
    合件回执。
- 仅显示「整单待签」而没有可领取的续办无法办完核销：退补一定会生成带「接件」按钮的
  持久化待办（`data-testid="task-accept-<任务号>"`）。
- 领域与持久化：`src/domain/proxy-signoff.ts`（类型/种子/状态规则/单据文案）、
  `src/domain/proxy-timing.ts`（签审点击→首个 `setTimeout(0)` 定时任务打点，
  挂 `window.__ECO_TIMING__`）、`src/data/proxy-store.ts`
  （localStorage 键 `eco-monitor:proxy-case:v1`）、`src/api/proxy-service.ts`
  （全部动作与状态机）、`src/api/perf-seed.ts`（`window.__ECO__.seedPerfSummaryRows(2800)`
  或页面「载入 2800 条压测数据」）。浏览器控制台 `window.__ECO__` 暴露同一套服务函数。
- 性能约定：2800 条年度汇总全量渲染，确认签审的点击处理只做轻量同步准备，签审落盘放在
  点击后排队的第一个 `setTimeout(0)` 任务中；1280×800 生产 Chromium 实测点击到首个定时
  任务回调启动约 18–32 ms（要求 ≤120 ms）。
- 自检：`npm test`（含 `tests/proxy-workflow.test.ts` 两条路径与越权/计时用例）、
  `npm run build`（含 `vue-tsc`）。
