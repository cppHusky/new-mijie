import { api } from '@/tools/api'

let keys
export function getKeys() {
    return keys ??= api('/api/keys').catch(error => {
        keys = null
        throw error
    })
}

let scriptReady
export function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile)
    return scriptReady ??= new Promise((resolve, reject) => {
        const script = document.createElement('script')
        const timeout = setTimeout(fail, 15000)
        function fail() {
            clearTimeout(timeout)
            script.remove()
            scriptReady = null
            reject(new Error('无法加载验证服务'))
        }
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.onerror = fail
        script.onload = () => {
            clearTimeout(timeout)
            if (window.turnstile) resolve(window.turnstile)
            else fail()
        }
        document.head.appendChild(script)
    })
}
