<template>
    <dialog ref="dialog" class="modal" aria-labelledby="verify-title" @cancel.prevent="challenge.cancel()">
        <div class="modal-box max-w-sm p-5 text-left">
            <h2 id="verify-title" class="text-lg font-bold">人机验证</h2>
            <p class="mt-2 text-sm">验证通过后将自动继续，无需重复操作。</p>
            <p v-if="error" role="alert" class="mt-4 text-sm text-error">{{ error }}</p>
            <TurnstileWidget v-else :sitekey="challenge.sitekey" :action="`game_${challenge.scope}`"
                :c-data="challenge.cData" @token="onToken" />
            <div class="mt-3 flex items-center justify-between gap-3">
                <button v-if="error" type="button" class="btn btn-sm btn-outline" @click="error = ''">重新验证</button>
                <span role="status" class="text-sm">
                    <template v-if="busy"><span class="loading loading-spinner loading-xs"></span> 正在验证…</template>
                </span>
                <button class="btn btn-ghost btn-sm" type="button" @click="challenge.cancel()">取消</button>
            </div>
        </div>
    </dialog>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import TurnstileWidget from './TurnstileWidget.vue'

const props = defineProps(['challenge'])
const dialog = ref(null)
const busy = ref(false)
const error = ref('')
const route = useRoute()
watch(() => route.fullPath, () => props.challenge.cancel())
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => dialog.value.close())

async function onToken(token) {
    if (!token || busy.value) return
    busy.value = true
    try {
        await props.challenge.submit(token)
    } catch (err) {
        busy.value = false
        error.value = err instanceof TypeError ? '无法连接验证服务，请检查网络' : err.message
    }
}
</script>
