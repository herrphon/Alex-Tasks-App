import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './theme.css'
import './styles.css'

if (location.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  const secure = new URL(location.href)
  secure.protocol = 'https:'
  location.replace(secure.href)
} else {
  ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
}
