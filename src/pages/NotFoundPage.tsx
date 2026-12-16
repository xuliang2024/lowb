import { Link, useLocation } from 'react-router-dom'
import { SITE_NAME, usePageSeo } from '../lib/seo'

export function NotFoundPage() {
  const { pathname } = useLocation()
  usePageSeo({
    title: `页面未找到 (404) · ${SITE_NAME}`,
    description: '您访问的商品、小店、中转站或分类页面不存在或已下架，请返回 Lowb.cc 行情浏览最新公开行情。',
    canonicalPath: pathname || '/',
    robots: 'noindex, nofollow',
  })

  return (
    <section className="panel" style={{ textAlign: 'center', padding: '44px 24px' }}>
      <span className="kicker">HTTP 404</span>
      <h1 style={{ margin: '8px 0 10px' }}>页面未找到或已下架</h1>
      <p className="muted" style={{ maxWidth: 520, margin: '0 auto 20px' }}>
        路径 <code className="mono">{pathname}</code> 暂无对应的公开行情记录，可能是商品已下架或链接拼写有误。
      </p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/" className="btn primary">
          返回标准分类行情
        </Link>
        <Link to="/changes" className="btn">
          查看实时降价异动
        </Link>
        <Link to="/shops" className="btn">
          浏览自助小店榜
        </Link>
        <Link to="/relays" className="btn">
          API 中转站监控
        </Link>
      </div>
    </section>
  )
}
