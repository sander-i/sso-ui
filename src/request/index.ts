// SPDX-License-Identifier: MIT
// Copyright (c) 2026 sander

import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig } from 'axios'
import { runtimePath } from '@/config/runtime'
import { applyBasePrefix, DEFAULT_AM_PREFIX, DEFAULT_SSO_PREFIX } from './base-prefix'
import { adoptResponseTraceId, nextTraceId } from '@/utils/trace'

// silent 是本项目自定义字段，不在 axios 官方类型里；用模块扩展声明
declare module 'axios' {
  interface AxiosRequestConfig {
    silent?: boolean
  }
}

export type StrictAxiosConfig = {
  url: string
  method: 'get' | 'post' | 'put' | 'delete' | 'patch'
} & Omit<AxiosRequestConfig, 'url' | 'method'> // 保留其他配置属性

/** 运行时基地址：/app-config.js > 构建期 VITE_API_* > 默认同源前缀 */
const SSO_BASE = runtimePath(
  'ssoBasePath',
  import.meta.env.VITE_API_SSO_BASE as string | undefined,
  DEFAULT_SSO_PREFIX
)
const AM_BASE = runtimePath(
  'amBasePath',
  import.meta.env.VITE_API_AM_BASE as string | undefined,
  DEFAULT_AM_PREFIX
)

//创建一个axios实例
const service: AxiosInstance = axios.create({
  // 所有的请求地址前缀部分
  baseURL: '/',
  silent: true,
  // 请求超时时间毫秒
  timeout: 60000,
  // 异步请求携带cookie
  withCredentials: true,
  headers: {
    //  设置后端需要的传参类型
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  transformResponse: [function (data: any) {
    try {
      return data ? JSON.parse(data) : null;
    } catch (e) {
      return e;
    }
  }]
});

/**
 * 添加请求拦截器
 *
 * 注意：X-Internal-Token 不能在前端注入。任何 VITE_ 变量都会被静态打进产物，
 * 等于把「内部令牌」公开给所有下载 SPA 的人。该头必须由同源代理（nginx / server.mjs）
 * 在转发 /am/ 时添加，见 bash/ubuntu/deploy/deploy.sh 与 bash/windows/deploy/deploy.ps1。
 */
service.interceptors.request.use(
  function (config: any) {
    // 每个请求带一个新的链路 ID，放在最前面：后端拿不到 agent traceId 时会沿用它。
    // 整页共用一个 ID 会让该页所有请求塌缩成同一条链路。
    config.headers = config.headers || {}
    ;(config.headers as any)['X-Trace-Id'] = nextTraceId()
    // 运行时配置（/app-config.js）可把 /sso、/am 前缀换成绝对地址；未配置时保持同源代理
    if (typeof config.url === 'string') {
      config.url = applyBasePrefix(config.url, SSO_BASE, AM_BASE)
    }
    return config;
  },
  function (error: any) {
    // 对请求错误做些什么
    console.log(error);
    return Promise.reject(error);
  }
)

/**
 * 添加响应拦截器
 */
service.interceptors.response.use(
  function (response: any) {
    // 放第一行：后面的分支会提前 return，放后面会漏掉回收
    adoptResponseTraceId(response.headers as unknown as Record<string, unknown>)
    // 2xx 范围内的状态码都会触发该函数。
    // 对响应数据做点什么
    // dataAxios是axios 返回数据中的 data
    const dataAxios = response.data;
    // 这个状态码是和后端约定的
    const code = dataAxios.reset;
    return dataAxios;
  },
  function (error: any) {
    // 超出2xx范围的状态码都会触发该函数。
    // 对响应错误做点什么
    console.log("response error: {}", error);
    return Promise.reject(error);
  }
)

// export default service;
export default function httpRequest<T = any>(
  config: StrictAxiosConfig
): Promise<T> {
  // 响应拦截器已把 AxiosResponse 解包成 response.data，但 axios 的类型仍标为 AxiosResponse，
  // 故此处断言为业务泛型。不改拦截器语义（它已稳定），只让类型与实际一致。
  return service(config) as unknown as Promise<T>
}
