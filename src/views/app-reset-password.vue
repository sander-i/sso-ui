<script lang="ts" setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Iphone, Lock, Message, User } from '@element-plus/icons-vue'
import { postResetPassword } from '@/request/apis/kisso/html5'
import { extractErrorMessage } from '@/utils/loginError'
import LoginShell from '@/components/layout/LoginShell.vue'

const route = useRoute()
const router = useRouter()

const form = reactive({
  username: '',
  mobile: '',
  email: '',
  newPassword: '',
  confirmPassword: '',
})
const loading = ref(false)

const backToLogin = () => {
  // 带回 redirect / client_id，重置后仍能回跳应用
  router.replace({ path: '/app/login', query: route.query })
}

const onSubmit = () => {
  if (loading.value) return
  const username = form.username.trim()
  const mobile = form.mobile.trim()
  const email = form.email.trim()

  if (!username) {
    ElMessage.warning('请输入用户名')
    return
  }
  if (!mobile && !email) {
    ElMessage.warning('手机号或邮箱至少填写一项')
    return
  }
  if (mobile && !/^1[3-9]\d{9}$/.test(mobile)) {
    ElMessage.warning('手机号格式不正确')
    return
  }
  if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    ElMessage.warning('邮箱格式不正确')
    return
  }
  if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,20}$/.test(form.newPassword)) {
    ElMessage.warning('密码需为8-20位字母数字组合')
    return
  }
  if (form.newPassword !== form.confirmPassword) {
    ElMessage.warning('两次输入的密码不一致')
    return
  }

  loading.value = true
  postResetPassword(username, mobile, email, form.newPassword).then(res => {
    if (res && res.success) {
      ElMessage.success('密码已重置，请用新密码登录')
      router.replace({ path: '/app/login', query: route.query })
      return
    }
    ElMessage.error((res && (res.message || res.msg)) || '重置失败，请稍后重试')
  }).catch(err => {
    console.error(err)
    ElMessage.error(extractErrorMessage(err) || '重置失败，请稍后重试')
  }).finally(() => {
    loading.value = false
  })
}
</script>

<template>
  <LoginShell variant="mobile" :show-footer="false" banner>
    <div class="mb-2 grid grid-cols-1 border-b border-[var(--ds-color-border)] py-3">
      <h1 class="text-center text-base font-medium text-[var(--ds-color-text)]">重置密码</h1>
    </div>

    <div class="mt-4 flex w-full flex-col items-center">
      <div class="w-full max-w-[20rem]">
        <el-form class="sso-login-form" @submit.prevent="onSubmit">
          <el-form-item>
            <el-input
              v-model="form.username"
              placeholder="用户名"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              :prefix-icon="User"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              v-model="form.mobile"
              placeholder="手机号（与邮箱二选一）"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              :prefix-icon="Iphone"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              v-model="form.email"
              placeholder="邮箱（与手机号二选一）"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              :prefix-icon="Message"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              v-model="form.newPassword"
              placeholder="新密码（8-20位字母数字）"
              type="password"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              show-password
              :prefix-icon="Lock"
            />
          </el-form-item>
          <el-form-item>
            <el-input
              v-model="form.confirmPassword"
              placeholder="确认新密码"
              type="password"
              size="large"
              class="sso-login-field"
              autocomplete="off"
              show-password
              :prefix-icon="Lock"
            />
          </el-form-item>
          <el-button
            class="sso-login-submit sso-login-field mt-1 w-full"
            type="primary"
            size="large"
            native-type="submit"
            :loading="loading"
          >
            重置密码
          </el-button>
          <div class="mt-4 text-center">
            <button
              type="button"
              class="sso-focus-ring cursor-pointer appearance-none rounded-[var(--ds-radius-sm)] border-0 bg-transparent p-0 text-sm font-medium text-[var(--ds-color-accent)] hover:underline"
              @click="backToLogin"
            >
              返回登录
            </button>
          </div>
        </el-form>
      </div>
    </div>
  </LoginShell>
</template>
