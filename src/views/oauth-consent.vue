<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getVerify } from '@/request/apis/kisso/html5';
import { decision } from '@/request/apis/oauth/consent';
import { Lock } from '@element-plus/icons-vue';
import PageShell from '@/components/layout/PageShell.vue'
import { resolveRedirect } from '@/utils/redirect';

// 平台授权确认页（类似 QQ 互联授权弹窗）：
// 未登录时先跳登录页并带回 redirect，登录后 afterLoginSuccess 同源回跳本页继续完成授权
const route = useRoute() as any;
const clientId = ref('');
const redirect = ref('');
const platformName = ref('');
const submitting = ref(false);
const denied = ref(false);

onMounted(async () => {
  clientId.value = typeof route.query.client_id === 'string' ? route.query.client_id : '';
  redirect.value = typeof route.query.redirect === 'string' ? route.query.redirect : '';
  platformName.value = typeof route.query.platform_name === 'string' ? route.query.platform_name : '';
  // 页面在路由白名单中（未登录可渲染），此处实时校验登录态：未登录跳登录页并保留完整回跳参数
  try {
    const res = await getVerify();
    if (!res || !res.data) {
      const current = window.location.pathname + window.location.search + window.location.hash;
      window.location.href = '/login?redirect=' + encodeURIComponent(current);
    }
  } catch (e) {
    const current = window.location.pathname + window.location.search + window.location.hash;
    window.location.href = '/login?redirect=' + encodeURIComponent(current);
  }
});

const onAllow = () => {
  if (!clientId.value) {
    ElMessage.error('缺少 client_id 参数');
    return;
  }
  submitting.value = true;
  decision(clientId.value, 'allow').then((res) => {
    if (res.success) {
      ElMessage.success('已同意授权');
      // 回跳 authorize 完成发码：只允许同源或 /oauth/authorize 地址，防开放重定向
      const target = resolveRedirect(redirect.value);
      window.location.href = target || '/';
    } else {
      ElMessage.error(res.message || res.msg || '授权失败，请稍后重试');
    }
  }).catch(() => {
    ElMessage.error('授权失败，请稍后重试');
  }).finally(() => {
    submitting.value = false;
  });
};

const onDeny = () => {
  submitting.value = true;
  decision(clientId.value, 'deny').then(() => {
    denied.value = true;
    ElMessage.info('已拒绝授权');
    setTimeout(() => {
      window.location.href = '/login';
    }, 1200);
  }).catch(() => {
    ElMessage.error('操作失败，请稍后重试');
  }).finally(() => {
    submitting.value = false;
  });
};
</script>

<template>
  <PageShell max-width="26rem">
    <section class="flex flex-col items-center gap-4 px-[clamp(1.5rem,5cqi,3rem)] py-[clamp(2rem,6cqi,3rem)] text-center">
      <div
        class="flex size-[4.5rem] items-center justify-center rounded-full bg-[var(--sso-accent-soft)] text-[var(--ds-color-accent)]"
        aria-hidden="true"
      >
        <el-icon :size="30"><Lock /></el-icon>
      </div>

      <template v-if="!denied">
        <h1 class="text-lg font-semibold text-[var(--ds-color-text)]">平台授权确认</h1>
        <p class="text-sm leading-relaxed text-[var(--ds-color-text)]">
          <span class="mx-0.5 font-semibold text-[var(--ds-color-accent)]">{{ platformName || '该平台' }}</span>
          将使用您的 SSO 账号登录
        </p>
        <p v-if="platformName" class="text-xs leading-relaxed text-[var(--ds-color-text-muted)]">
          确认后即代表您同意该平台获取您的 SSO 身份信息
        </p>
        <div class="mt-2 flex w-full justify-center gap-3">
          <el-button :disabled="submitting" class="min-w-[110px]" @click="onDeny">拒绝</el-button>
          <el-button type="primary" :loading="submitting" class="min-w-[110px]" @click="onAllow">同意授权</el-button>
        </div>
      </template>

      <template v-else>
        <h1 class="text-lg font-semibold text-[var(--ds-color-text)]">已拒绝授权</h1>
        <p class="text-xs text-[var(--ds-color-text-muted)]">即将返回登录页…</p>
      </template>
    </section>
  </PageShell>
</template>

