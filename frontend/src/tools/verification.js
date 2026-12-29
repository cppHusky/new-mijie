import { shallowRef } from 'vue'

// 同一个登录会话、同类请求共享一次验证。原请求始终留在各自的调用栈中。
export const challenge = shallowRef(null)

function sameSession(authorization) {
    return authorization === 'Bearer ' + localStorage.getItem('token')
}

function verify(details, authorization) {
    const current = challenge.value
    if (current) {
        if (current.scope === details.scope && current.cData === details.cData) return current.done
        throw new Error('请先完成当前验证，再重试此操作')
    }
    const pending = { ...details }
    const controller = new AbortController()
    pending.done = new Promise((resolve, reject) => {
        pending.cancel = () => {
            controller.abort()
            reject(new Error('验证已取消，本次操作未执行'))
        }
        pending.submit = async token => {
            if (!sameSession(authorization)) return pending.cancel()
            const response = await fetch('/api/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: authorization },
                body: JSON.stringify({ scope: details.scope, token }),
                signal: controller.signal,
            })
            // 临时错误留在弹窗内重试验证；登录过期、冷却等交给常规 API 错误处理。
            if (response.status === 403 || response.status === 503) {
                const result = await response.json()
                throw new Error(result.error)
            }
            if (!response.ok) return resolve(response)
            const result = await response.clone().json()
            if (result.action === 'logout') return resolve(response)
            if (result.verified !== true) throw new Error('验证失败，请重试')
            resolve(null)
        }
    }).finally(() => { challenge.value = null })
    challenge.value = pending
    return pending.done
}

export async function fetchWithVerification(url, options) {
    const page = location.href
    const authorization = options.headers.Authorization
    const response = await fetch(url, options)
    if (response.status !== 403 || !authorization) return response
    const details = await response.clone().json().catch(() => null)
    if (details?.action !== 'challenge' || details.executed !== false) return response

    // 只有框架明确确认未执行时才重发一次；网络异常、429、普通 403 均不重发。
    const stale = () => location.href !== page || !sameSession(authorization)
    if (stale()) return response
    const failure = await verify(details, authorization)
    if (stale()) throw new Error('页面或账号已切换，本次操作未执行')
    if (failure) return failure.clone()
    return fetch(url, options)
}
