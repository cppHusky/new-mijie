<template>
    <TitleCard title="注册"  :minHeight="100" class="mb-20">
        <template #subtitle><div class="mt-10"></div></template>
        <div class="form-control w-full max-w-xs flex flex-col m-auto mb-5">
            <label class="label">
                <span class="label-text">用户名</span>
            </label>
            <input type="text" class="input input-bordered w-full max-w-xs" autocomplete="username" v-model="username"/>
            <label class="label">
                <span class="label-text">QQ 号（选填）</span>
            </label>
            <input type="text" class="input input-bordered w-full max-w-xs" v-model="qq" placeholder="用于领奖核验，可在账户设置中补填"/>
            <label class="label">
                <span class="label-text">密码</span>
            </label>
            <input type="password" class="input input-bordered w-full max-w-xs" autocomplete="new-password" v-model="password"/>
            <label class="label">
                <span class="label-text-alt"></span>
                <span class="label-text-alt text-red-400 transition-opacity" :class="{ 
                    'opacity-0': !error.length,
                    'opacity-100': error.length
                }">{{ error }}</span>
            </label>
            <label class="label -mt-3 block text-left">
                <span class="label-text">重复密码</span>
            </label>
            <input type="password" class="input input-bordered w-full max-w-xs" autocomplete="new-password" v-model="password2"/>
            <label class="label">
                <span class="label-text-alt"></span>
                <span class="label-text-alt text-red-400 transition-opacity" :class="{ 
                    'opacity-0': !password2.length || password2 == password,
                    'opacity-100': password2.length && password2 != password
                }">密码不匹配</span>
            </label>
            <TurnstileWidget ref="widget" action="register" @token="token = $event" />
            <button class="btn btn-accent mt-5" @click="register"
                :disabled="loading || error.length || !username.length  || (qq.length > 0 && !/^[1-9]\d{4,10}$/.test(qq)) || !password.length || !password2.length || password != password2 || token === null">
                <span class="loading loading-dots loading-xs" v-if="loading"></span>
                注册 
            </button>
            <router-link tag="button" to="/login" class="btn btn-accent btn-outline mt-2">登录</router-link>
        </div>
    </TitleCard>
</template>
  
<script setup>
import TitleCard from '@/components/TitleCard.vue';
import { ref, watch } from 'vue'
import { api } from '@/tools/api'
import { useRouter } from 'vue-router'
import { user } from '@/tools/bus'
import TurnstileWidget from '@/components/TurnstileWidget.vue'
import notificationManager from '@/tools/notification.js'
const router = useRouter()
const username = ref('')
const qq = ref('')
const password = ref('')
const password2 = ref('')
const error = ref('')
const token = ref(null)
const widget = ref(null)
const loading = ref(false)

if (user.login.value) {
    notificationManager.add({
        message: '您已登录',
        type: 'info'
    })
    router.replace(history.state?.back || '/')
}
watch(password, () => {
    if (!password.value.length) {
        error.value = ''
        return
    }
    const hasUppercase = /[A-Z]/.test(password.value);
    const hasLowercase = /[a-z]/.test(password.value);
    const hasDigits = /\d/.test(password.value);
    const hasSpecial = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/.test(password.value);

    const isValid = [hasUppercase, hasLowercase, hasDigits, hasSpecial].filter(Boolean).length >= 3;
    if (password.value.length < 8) {
        error.value = '密码长度不足 8 位'
    } else if (password.value.length > 128) {
        error.value = '密码长度超过 128 位'
    } else {
        error.value = ''
    }
})
async function register() {
    loading.value = true
    try {
        await api('/api/register', {
            username: username.value,
            qq: qq.value || undefined,
            password: password.value,
            token: token.value
        })
        router.push('/login')
    } catch (err) {
        console.log(err)
        widget.value?.render()
    } finally {
        loading.value = false
    }
}
</script>
