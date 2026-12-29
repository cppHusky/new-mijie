<template>
  <div class="navbar fixed z-50 bg-base-100 shadow-sm">
    <router-link tabindex="0" @keydown.enter="$router.push('/')" @click="$router.push('/')" to = '/'
      class="btn btn-ghost sm:text-lg px-2 sm:px-4">
      首页
    </router-link>
    <div class="sm:block hidden">
      <router-link v-if="!reviewMode" tabindex="0" @keydown.enter="$router.push('/rank')"
        @click.stop="$router.push('/rank')" to = '/rank'
        class="btn btn-ghost text-lg ml-3">
        <font-awesome-icon :icon="['fas', 'ranking-star']" />
        排行榜
      </router-link>
      <router-link tabindex="0" @keydown.enter="$router.push('/problems')" @click.stop="$router.push('/problems')"
        to = '/problems'
        class="btn btn-ghost text-lg ml-3">
        <font-awesome-icon :icon="['fas', 'puzzle-piece']" />
        题目
      </router-link>
      <router-link tabindex="0" @keydown.enter="$router.push('/notice')" @click.stop="$router.push('/notice')"
        to = '/notice'
        class="btn btn-ghost text-lg ml-3">
        <font-awesome-icon :icon="['fas', 'note-sticky']" />
        公告
      </router-link>
    </div>

    <div class="sm:hidden" >
      <div class="flex items-stretch">
        <div class="dropdown dropdown-hover dropdown-bottom">
          <a tabindex="0" class="btn btn-ghost sm:text-lg px-2 sm:px-4">
            功能
          </a>
          <ul tabindex="0" class="dropdown-content z-[1] menu p-2 shadow bg-base-300 rounded-box w-[8rem]">
            <li v-if="!reviewMode">
              <router-link to="/rank">
                <font-awesome-icon :icon="['fas', 'ranking-star']" />
                排行榜
              </router-link>
            </li>
            <li>
              <router-link to="/problems">
                <font-awesome-icon :icon="['fas', 'puzzle-piece']" />
                <span class="ml-1">题目</span>
              </router-link>
            </li>
            <li>
              <router-link to="/notice">
                <font-awesome-icon :icon="['fas', 'note-sticky']" />
                <span class="ml-1">公告</span>
              </router-link>
            </li>
          </ul>
        </div>
      </div>
    </div>
    <span tabindex="-1" style="font-family: 'Neutraface Text', sans-serif;" class="text-sm flex justify-end flex-1" v-if="user.login.value">
      <font-awesome-icon class="mr-2" :icon="['fas', 'chart-bar']" />
      {{ `通关 ${user.passedCount?.value ?? 0} 题 · ${user.totalPoints?.value ?? 0} 分` }}
    </span>
    <div v-if="user.login.value" class="flex justify-end" >
      <div class="flex items-stretch">
        <div class="dropdown dropdown-hover dropdown-bottom dropdown-end">
          <label tabindex="0" class="btn m-1 btn-ghost normal-case text-sm sm:text-lg" style="font-family: 'Neutraface Text', sans-serif;">
            <font-awesome-icon :icon="['fas', 'user']" />
            {{ user.username.value }}
          </label>
          <ul class="dropdown-content z-[1] menu p-2 shadow bg-base-300 rounded-box w-[8rem]">
            <li>
              <router-link to="/settings"  tabindex="0">
                <font-awesome-icon :icon="['fas', 'gear']" />
                账户设置
              </router-link>
            </li>
            <li v-if="user.admin.value > 0">
              <router-link to="/users" tabindex="0">
                <font-awesome-icon :icon="['fas', 'address-book']" />
                用户列表
              </router-link>
            </li>
            <li v-if="user.admin.value > 0">
              <router-link to="/admin" tabindex="0">
                <font-awesome-icon :icon="['fas', 'chalkboard']" />
                管理面板
              </router-link>
            </li>
            <li>
              <router-link to="/record" tabindex="0">
                <font-awesome-icon :icon="['fas', 'bars-staggered']" />
                提交记录
              </router-link>
            </li>
            <li>
              <a @click="logout" tabindex="0">
                <font-awesome-icon :icon="['fas', 'right-from-bracket']" />
                退出登录
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
    <div v-else class="flex justify-end flex-1">
      <router-link tabindex="0" @keydown.enter="$router.push('/login')" to="/login" 
        @click="setAfterLogin"
        v-if="$router.currentRoute.value.path != '/login'"
        class="btn btn-ghost">
        登录
      </router-link>
      <router-link tabindex="0" @keydown.enter="$router.push('/register')" to="/register" 
        @click="setAfterLogin"
        v-if="$router.currentRoute.value.path != '/register'"
        class="btn btn-ghost ml-3">
        注册
      </router-link>
    </div>
  </div>
  <div class="h-[72px]"></div>
  <router-view :key="$route.fullPath"></router-view>
  <VerificationDialog v-if="challenge" :challenge="challenge" />
  <NotificationContainer />
</template>

<script setup>
import NotificationContainer from '@/components/NotificationContainer.vue'
import VerificationDialog from '@/components/VerificationDialog.vue'
import { challenge } from '@/tools/verification'
import notificationManager from '@/tools/notification.js'
import { user, noticeEventListener, rankEventListener } from '@/tools/bus'
import { reviewMode, loadMode } from '@/tools/mode'
import { useRouter } from 'vue-router'
import { subscribe } from './tools/subscribe'
const router = useRouter()
loadMode()
const setAfterLogin = () => {
  localStorage.setItem('afterLogin', router.currentRoute.value.fullPath)
}
function logout() {
  localStorage.removeItem('token')
  user.update()
  notificationManager.add({
    message: '成功退出登录',
    type: 'success'
  })
  router.push('/')
}
subscribe('rank', function (message) {
  rankEventListener.dispatchEvent(new CustomEvent('update', {
    detail: message.data
  }))
});
subscribe('notice', function (message) {
  notificationManager.add({
    message: message.data.content ? ('点击查看新公告: ' + message.data.content) : '有新公告，点击查看',
    type: 'success',
    onclick: () => {
      router.push('/notice')
    },
    time: -1
  })
  noticeEventListener.dispatchEvent(new Event('update'))
});



</script>

<style scoped>
.textarea {
  animation: fadeIn var(--animation-duration, 0.5s) ease;
}
</style>
