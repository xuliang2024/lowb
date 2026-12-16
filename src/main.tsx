import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { installDemoFetchInterceptor } from './demo/fetchInterceptor'
import { DemoBanner } from './demo/DemoBanner'
import './styles.css'
import App from './App'

// 开源前端默认在未配置后端时启用只读演示数据；设置 VITE_DATA_MODE=api 时自动旁路。
installDemoFetchInterceptor()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DemoBanner />
    <App />
  </StrictMode>,
)
