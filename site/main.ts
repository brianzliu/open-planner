import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource/ibm-plex-mono/400.css'
import './site.css'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

/* Scroll and pointer motion. Content stays visible if any of this doesn't run. */
function setupMotion() {
  const nav = document.querySelector<HTMLElement>('.nav')
  let frame = 0
  const progress = () => {
    frame = 0
    const max = document.documentElement.scrollHeight - innerHeight
    nav?.style.setProperty('--p', String(max > 0 ? Math.min(1, scrollY / max) : 0))
  }
  addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(progress) }, { passive: true })
  progress()

  if (reducedMotion || !('IntersectionObserver' in window)) return
  const targets = document.querySelectorAll<HTMLElement>(
    '.section-title, .sub-title, .demo-text h3, .flow, .privacy-points li, .answer, .steps li, .demo-text, .frame, .facts li, .signup-form, .terminal, .plugin-demo, .make-host')
  document.documentElement.classList.add('js')
  const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return
    entry.target.classList.add('in')
    seen.unobserve(entry.target)
  }), { threshold: 0.15, rootMargin: '0px 0px -8% 0px' })
  targets.forEach((target) => {
    // Headings rise in word by word, which is the text that used to be baked into the recordings.
    if (target.matches('.section-title, .sub-title, .demo-text h3') && !target.children.length) {
      const words = (target.textContent ?? '').trim().split(/\s+/)
      target.setAttribute('aria-label', words.join(' '))
      target.replaceChildren(...words.flatMap((word, index) => {
        const span = document.createElement('span')
        span.className = 'w'
        span.setAttribute('aria-hidden', 'true')
        span.style.setProperty('--w', String(index))
        span.textContent = word
        return index ? [' ', span] : [span]
      }))
      target.classList.add('words')
    }
    const siblings = target.parentElement ? [...target.parentElement.children].filter((child) => child.matches(target.tagName.toLowerCase())) : []
    target.style.setProperty('--d', String(Math.max(0, siblings.indexOf(target))))
    target.classList.add('reveal')
    seen.observe(target)
  })
}

/* Count up and scramble: small proofs that the numbers and ciphertext are live. */
function setupCounters() {
  const count = document.querySelector<HTMLElement>('.count')
  const cipher = document.querySelector<HTMLElement>('.cipher')
  const hex = () => Array.from({ length: 12 }, (_, index) => (index && index % 4 === 0 ? ' ' : '') + '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
  if (cipher) cipher.textContent = hex()
  if (reducedMotion || !('IntersectionObserver' in window)) return
  if (count) {
    const to = Number(count.dataset.to ?? count.textContent)
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      const start = performance.now()
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / 1200)
        count.textContent = String(Math.round(to * (1 - Math.pow(1 - progress, 3))))
        if (progress < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }, { threshold: 0.6 })
    seen.observe(count)
  }
  if (cipher) {
    let timer = 0
    new IntersectionObserver(([entry]) => {
      clearInterval(timer)
      if (entry.isIntersecting) timer = window.setInterval(() => { cipher.textContent = hex() }, 650)
    }).observe(cipher)
  }
}

/* Demo recordings play while visible. */
function setupVideos() {
  const videos = [...document.querySelectorAll<HTMLVideoElement>('video[data-autoplay]')]
  if (reducedMotion || !('IntersectionObserver' in window)) {
    videos.forEach((video) => { video.controls = true; video.preload = 'metadata' })
    return
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const video = entry.target as HTMLVideoElement
      if (entry.isIntersecting) void video.play().catch(() => { video.controls = true })
      else video.pause()
    })
  }, { threshold: 0.35 })
  videos.forEach((video) => observer.observe(video))
}

/* Hosted account sign-up. Uses the same Supabase project as the planner's hosted sync. */
const FULL_MESSAGE = 'Hosted sign-up is full right now. You can use your own Supabase project, or keep using Open Planner in your browser.'
const OWN_PROJECT_URL = 'https://github.com/brianzliu/open-planner/blob/main/docs/SUPABASE.md#connect-a-project-you-own'

function hostedProject() {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
  const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim()
  if (!url || !key) return null
  try {
    const address = new URL(url)
    const local = ['127.0.0.1', 'localhost'].includes(address.hostname)
    if (address.protocol !== 'https:' && !(local && address.protocol === 'http:')) return null
    return { url: address.origin, key }
  } catch { return null }
}

function setupSignup() {
  const form = document.getElementById('signup-form') as HTMLFormElement | null
  const status = document.getElementById('signup-status')
  if (!form || !status) return
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const project = hostedProject()
  const planner = new URL('./app/', location.href).href

  function show(kind: 'info' | 'error' | 'success', html: string) {
    status!.dataset.kind = kind
    status!.innerHTML = html
  }

  if (!project) {
    form.querySelectorAll('input').forEach((input) => { input.disabled = true })
    submit.disabled = true
    show('info', `Hosted sign-up isn’t set up on this site yet. You can <a href="${OWN_PROJECT_URL}">connect your own Supabase project</a> from Settings → Connections in the planner.`)
    return
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    status.textContent = ''
    const data = new FormData(form)
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const fields = [...form.querySelectorAll('input')]
    fields.forEach((input) => input.removeAttribute('aria-invalid'))
    if (!form.checkValidity()) {
      const bad = fields.find((input) => !input.checkValidity())!
      bad.setAttribute('aria-invalid', 'true')
      bad.focus()
      show('error', bad.type === 'email' ? 'Enter a valid email address.' : 'Use a password of at least 8 characters.')
      return
    }

    submit.disabled = true
    submit.textContent = 'Creating account…'
    try {
      const { createClient } = await import('@supabase/supabase-js')
      const client = createClient(project.url, project.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
      const { data: result, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: planner } })
      if (error) {
        if (error.message.includes('This Open Planner project is full')
          || (error.code === 'unexpected_failure' && /database error saving new user/i.test(error.message))) {
          show('error', `${FULL_MESSAGE} <a href="${OWN_PROJECT_URL}">Set up your own project</a>.`)
        } else if (error.code === 'weak_password') {
          show('error', 'Choose a stronger password and try again.')
        } else if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
          show('error', 'Too many sign-up emails were sent. Wait a few minutes and try again.')
        } else {
          show('error', error.message || 'Could not create your account. Try again.')
        }
        return
      }
      form.reset()
      show('success', result.session
        ? `Your account is ready. <a href="${planner}">Open the planner</a> and sign in from Settings → Connections.`
        : `Check ${email.replace(/[<>&"]/g, '')} for a confirmation link. It opens the planner, where you’ll sign in and choose a workspace passphrase.`)
    } catch {
      show('error', 'Could not reach the sign-up service. Check your connection and try again.')
    } finally {
      submit.disabled = false
      submit.textContent = 'Create account'
    }
  })
}

setupMotion()
setupCounters()
setupVideos()
setupSignup()

// The planner's own previews load after the page is interactive.
void import('./stage')
