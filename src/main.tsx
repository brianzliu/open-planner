import { DEMO } from './demo-env'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { exposeDemoControl } from './demo-control'
import './styles.css'

if (DEMO) exposeDemoControl()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
