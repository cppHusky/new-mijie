<template>
    <div class="text-left w-full" :class="{'markdown-body': markdown}">
        <div v-if="loadError" role="alert">
            <p>{{ loadError }}</p>
            <button class="btn btn-outline btn-sm" @click="retry">重新加载题面</button>
        </div>
        <Content v-else @vue:mounted="ready = true" />
    </div>
</template>

<script setup>
import mdvc from 'mdvc'
import { defineAsyncComponent, onErrorCaptured, ref } from 'vue';
import * as vue from 'vue'

import hljs from 'markdown-it-highlightjs'
import latex from 'markdown-it-katex'
import '@/assets/css/hljs-github-dark.min.css'
import 'github-markdown-css/github-markdown-dark.css'
const markdown = ref(false)

function join(...paths) {
    let parts = [];
    for (let i = 0, l = paths.length; i < l; i++) {
        parts = parts.concat(paths[i].split("/"));
    }
    let newParts = [];
    for (let i = 0, l = parts.length; i < l; i++) {
        let part = parts[i];
        if (!part || part === ".") continue;
        if (part === "..") newParts.pop();
        else newParts.push(part);
    }
    if (parts[0] === "") newParts.unshift("");
    return newParts.join("/") || (newParts.length ? "/" : ".");
}

const props = defineProps(['description'])
if (!props?.description?.mdv?.main) throw new Error("No main mdv provided")
if (props.description.mdv.main.endsWith(".md")) markdown.value = true
const ready = ref(false)
const loadError = ref('')

// 题面可能在异步 setup 中等待首次交互。加载失败或取消验证后允许手动重试；
// 已挂载的题面保留现场，避免因后续交互失败而重新执行 init。
onErrorCaptured(error => {
    if (ready.value) return
    loadError.value = error?.message || '题面加载失败'
    return false
})
function retry() {
    ready.value = false
    loadError.value = ''
}

const Content = defineAsyncComponent(() => mdvc(props.description.mdv.main, {
    async getFile(path) {
        const headers = {
            'X-Application-Id': 'mdv',
        }
        if (localStorage.getItem('token')) headers['Authorization'] = 'Bearer ' + localStorage.getItem('token');
        const target = join("/api/file/", props.description.pid, path)
        const res = await fetch(target, { headers })
        if (!res.ok) {
            const body = await res.json().catch(() => null)
            throw new Error(body?.error || `题面文件加载失败 (${res.status})`)
        }
        if (path.endsWith(".vue") || path.endsWith(".ts") || path.endsWith(".js")) {
            return await res.text()
        }
        return res
    },
    extend: (md) => {
        md.use(hljs).use(latex)
    },
    imports: {
        vue
    }
}))
</script>
