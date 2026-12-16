#!/usr/bin/env node

import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'

const DEFAULT_REPOSITORY = process.env.STAR_HISTORY_REPOSITORY || 'xuliang2024/lowb'
const DEFAULT_OUTPUT = process.env.STAR_HISTORY_OUTPUT || 'assets/lowb-star-history.svg'
const DEFAULT_TITLE = 'Lowb.cc Star History'

async function main() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || ''
  const data = await fetchStarHistory(DEFAULT_REPOSITORY, token)
  const svg = renderStarHistorySvg(data, { title: DEFAULT_TITLE, generatedAt: new Date() })
  await mkdir(path.dirname(DEFAULT_OUTPUT), { recursive: true })
  await writeFile(DEFAULT_OUTPUT, `${svg}\n`, 'utf8')
  console.log(`Updated ${DEFAULT_OUTPUT} (${data.stargazers.length} stars) for ${data.repository.fullName}`)
}

async function fetchStarHistory(repository, token) {
  const [owner, repo] = repository.split('/')
  if (!owner || !repo) throw new Error(`Invalid repository: ${repository}`)
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
  const meta = await fetchJson(apiBase, token, 'application/vnd.github+json')
  const stargazers = []

  for (let page = 1; page <= 100; page += 1) {
    const items = await fetchJson(
      `${apiBase}/stargazers?per_page=100&page=${page}`,
      token,
      'application/vnd.github.star+json',
    )
    if (!Array.isArray(items) || items.length === 0) break
    for (const item of items) {
      if (item?.starred_at) {
        stargazers.push(new Date(item.starred_at))
      }
    }
    if (items.length < 100) break
  }

  stargazers.sort((a, b) => a.getTime() - b.getTime())
  return {
    repository: {
      fullName: meta.full_name || repository,
      createdAt: new Date(meta.created_at || Date.now()),
      stargazersCount: Number(meta.stargazers_count ?? stargazers.length),
    },
    stargazers,
  }
}

async function fetchJson(url, token, accept) {
  const headers = {
    accept,
    'user-agent': 'lowb-star-history-updater',
    'x-github-api-version': '2022-11-28',
  }
  if (token) headers.authorization = `Bearer ${token}`
  const resp = await fetch(url, { headers })
  const text = await resp.text()
  if (!resp.ok) throw new Error(`GitHub API HTTP ${resp.status}: ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

function niceMax(val) {
  const target = Math.max(10, val)
  const mag = 10 ** Math.floor(Math.log10(target))
  const norm = target / mag
  if (norm <= 1.2) return Math.ceil(1.2 * mag)
  if (norm <= 2) return 2 * mag
  if (norm <= 5) return 5 * mag
  return 10 * mag
}

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function fmtDate(d) {
  return d.toISOString().slice(0, 10)
}

function renderStarHistorySvg(data, options) {
  const width = 960
  const height = 460
  const plot = { left: 76, right: 36, top: 68, bottom: 64 }
  const pw = width - plot.left - plot.right
  const ph = height - plot.top - plot.bottom

  const start = new Date(Date.UTC(
    data.repository.createdAt.getUTCFullYear(),
    data.repository.createdAt.getUTCMonth(),
    data.repository.createdAt.getUTCDate(),
  ))
  const lastStar = data.stargazers.at(-1) || start
  const end = new Date(Math.max(options.generatedAt.getTime(), lastStar.getTime(), start.getTime() + 86_400_000))
  const totalStars = Math.max(data.stargazers.length, data.repository.stargazersCount)
  const yMax = niceMax(totalStars)
  const range = Math.max(1, end.getTime() - start.getTime())

  const sx = (d) => plot.left + ((d.getTime() - start.getTime()) / range) * pw
  const sy = (v) => plot.top + ph - (v / yMax) * ph

  const points = [{ x: sx(start), y: sy(0) }]
  data.stargazers.forEach((d, idx) => {
    points.push({ x: sx(d), y: sy(idx + 1) })
  })
  points.push({ x: sx(end), y: sy(totalStars) })

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ')
  const areaPath = `${linePath} L${sx(end).toFixed(1)},${sy(0).toFixed(1)} L${sx(start).toFixed(1)},${sy(0).toFixed(1)} Z`

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yMax * r))
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => new Date(start.getTime() + range * r))

  const yGrid = yTicks
    .map((val) => {
      const y = sy(val).toFixed(1)
      return `
    <line x1="${plot.left}" y1="${y}" x2="${width - plot.right}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4 4" />
    <text x="${plot.left - 12}" y="${Number(y) + 4}" text-anchor="end" fill="#64748b" font-size="12">${val}</text>`
    })
    .join('')

  const xLabels = xTicks
    .map((d) => {
      const x = sx(d).toFixed(1)
      return `
    <text x="${x}" y="${height - 28}" text-anchor="middle" fill="#64748b" font-size="12">${fmtDate(d)}</text>`
    })
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(options.title)}">
  <defs>
    <linearGradient id="lowbArea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#227bff" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#227bff" stop-opacity="0.02" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" rx="14" fill="#ffffff" stroke="#e2e8f0" />
  <text x="${plot.left}" y="38" fill="#0f172a" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="18" font-weight="700">${escapeXml(options.title)}</text>
  <text x="${width - plot.right}" y="38" text-anchor="end" fill="#475569" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" font-size="13">${escapeXml(data.repository.fullName)} · ${totalStars.toLocaleString('en-US')} Stars · Updated ${fmtDate(options.generatedAt)}</text>
  <g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif">
    ${yGrid}
    <path d="${areaPath}" fill="url(#lowbArea)" />
    <path d="${linePath}" fill="none" stroke="#227bff" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
    <circle cx="${sx(end).toFixed(1)}" cy="${sy(totalStars).toFixed(1)}" r="4.5" fill="#227bff" stroke="#ffffff" stroke-width="2" />
    ${xLabels}
  </g>
</svg>`
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exitCode = 1
})
