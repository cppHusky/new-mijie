<template>
    <div ref="container" v-show="visible && !failed" class="my-3"></div>
    <div v-if="failed" class="my-3 text-sm" role="alert">
        验证未完成或已过期。
        <button class="btn btn-sm btn-outline" type="button" @click="render">重新验证</button>
    </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getKeys, loadTurnstile } from '@/tools/keys'

const props = defineProps(['action', 'sitekey', 'cData'])
const emit = defineEmits(['token'])
const container = ref(null)
const visible = ref(false)
const failed = ref(false)
let widget

function remove() {
    if (widget != null) window.turnstile.remove(widget)
    widget = undefined
}

function fail() {
    failed.value = true
    emit('token', null)
    return true
}

async function render() {
    remove()
    failed.value = false
    emit('token', null)
    try {
        const sitekey = props.sitekey || (await getKeys()).turnstile
        if (!sitekey) {
            // 空串表示站点未启用验证，null 表示还在等待验证。
            emit('token', '')
            return
        }
        visible.value = true
        const turnstile = await loadTurnstile()
        if (!container.value) return
        widget = turnstile.render(container.value, {
            sitekey,
            action: props.action,
            ...(props.cData ? { cData: props.cData } : {}),
            size: container.value.clientWidth < 300 ? 'compact' : 'flexible',
            theme: 'dark',
            retry: 'never',
            'refresh-expired': 'manual',
            'refresh-timeout': 'manual',
            callback: token => emit('token', token),
            'expired-callback': fail,
            'timeout-callback': fail,
            'error-callback': fail,
        })
    } catch {
        fail()
    }
}

onMounted(render)
onBeforeUnmount(remove)
defineExpose({ render })
</script>
