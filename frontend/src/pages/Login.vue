<template>
    <TitleCard title="登录" :minHeight="100" class="mb-20">
        <template #subtitle><div class="mt-10"></div></template>
        <div class="form-control w-full max-w-xs flex flex-col m-auto mb-5">
            <label class="label">
                <span class="label-text">用户名</span>
            </label>
            <input type="text" class="input input-bordered w-full max-w-xs" autocomplete="username" v-model="username"/>
            <label class="label">
                <span class="label-text">密码</span>
            </label>
            <input type="password" class="input input-bordered w-full max-w-xs" autocomplete="current-password" v-model="password"/>
            <TurnstileWidget ref="widget" action="login" @token="token = $event" />
            <button class="btn btn-accent mt-8" @click="login" :disabled="username.length == 0 || password.length < 8 || loading || token === null">
                <span class="loading loading-dots loading-xs" v-if="loading"></span>
                登录
            </button>
            <router-link tag="button" to="/register" class="btn btn-accent btn-outline mt-2">注册</router-link>
        </div>
    </TitleCard>
</template>
  
<script setup>
import TitleCard from '@/components/TitleCard.vue';
import { ref } from 'vue'
import { api } from '@/tools/api'
import { user } from '@/tools/bus'
import { useRouter } from 'vue-router'
import TurnstileWidget from '@/components/TurnstileWidget.vue'

import notificationManager from '@/tools/notification.js'
const router = useRouter()
const loading = ref(false)
if (user.login.value) {
    notificationManager.add({
        message: '您已登录，无需重复登录',
        type: 'info'
    })
    router.replace(history.state?.back || '/')
}
const token = ref(null)
const widget = ref(null)

const username = ref('')
const password = ref('')
async function login() {
    loading.value = true
    
    try {
        const res = await api('/api/login', {
            username: username.value,
            password: password.value,
            token: token.value
        })
        const afterLogin = localStorage.getItem("afterLogin")
        localStorage.removeItem("afterLogin")
        user.update();
        if (afterLogin && !afterLogin.startsWith('/login') && !afterLogin.startsWith('/register')) {
            router.push(afterLogin)
        } else {
            router.push('/')
        }
    } catch (err) {
        console.log(err)
        widget.value?.render()
    } finally {
        loading.value = false;
    }
}
</script>
