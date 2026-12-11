import { saveRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import { ANNUAL_OWNER, ANNUAL_SUMMARY_NO } from '@/domain/proxy-signoff'

/**
 * 生成 2800 条年度汇总压测数据并写入通用 entries 存储。
 * 首条固定为场景样例 SUMM-0001（预置负责人：接收甲班），
 * 其余编号 SUMM-0002 … SUMM-2800，用于 1280×800 生产 Chromium 性能验收。
 */
export function seedPerfSummaryRows(count = 2800): EntryRow[] {
  const rows: EntryRow[] = []
  for (let i = 1; i <= count; i += 1) {
    const no = `SUMM-${String(i).padStart(4, '0')}`
    if (i === 1) {
      rows.push({
        id: 1,
        status: '草稿',
        pending: true,
        abnormal: false,
        汇总年份: '2026',
        监测指标: '年度碳储量代理交接',
        汇总人员: '年报经办人',
        登记编号: ANNUAL_SUMMARY_NO,
        负责人: ANNUAL_OWNER,
        生效版本: 'v1.0',
        附注: '预置样例首条：负责人接收甲班，跨甲、乙两区代理签审场景',
      })
      continue
    }
    const zone = i % 3 === 0 ? '乙区' : i % 2 === 0 ? '甲区' : '全域'
    rows.push({
      id: i,
      status: i % 7 === 0 ? '已确认' : i % 5 === 0 ? '待确认' : '草稿',
      pending: i % 7 !== 0,
      abnormal: false,
      汇总年份: '2026',
      监测指标: `年度汇总压测指标${i}`,
      汇总人员: `年报经办人${(i % 12) + 1}`,
      登记编号: no,
      负责人: `${zone}负责人${i}`,
      生效版本: 'v1.0',
      附注: `压测年度汇总第 ${i} 条`,
    })
  }
  saveRows('summary', rows)
  return rows
}
