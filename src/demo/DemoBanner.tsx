import { useState } from 'react'
import { IS_DEMO_MODE, OFFICIAL_SITE_URL } from './mode'
import './demo-banner.css'

export function DemoBanner() {
  const [dismissed, setDismissed] = useState(false)

  if (!IS_DEMO_MODE || dismissed) return null

  return (
    <div className="oss-demo-banner" role="region" aria-label="本地演示模式提示">
      <div className="oss-demo-banner-inner">
        <span className="oss-demo-pill">DEMO</span>
        <span className="oss-demo-text">
          当前为开源前端本地演示模式（内置示例数据），如需查询 <strong>39,500+ 实时商品报价</strong>、90 天调价历史与 170+ API 中转站监测：
        </span>
        <a
          className="oss-demo-cta"
          href={OFFICIAL_SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          访问官方主站 lowb.cc ↗
        </a>
        <button
          type="button"
          className="oss-demo-close"
          aria-label="关闭演示提示"
          onClick={() => setDismissed(true)}
        >
          ×
        </button>
      </div>
    </div>
  )
}
