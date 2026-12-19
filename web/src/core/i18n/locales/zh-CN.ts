import type { Translations } from "./types";

export const zhCN: Translations = {
  // Locale meta
  locale: {
    localName: "中文",
  },

  // Common
  common: {
    appName: "Dexter Full",
    loading: "加载中...",
    retry: "重试",
    back: "返回",
    copy: "复制",
    copied: "已复制",
    copyFailed: "复制失败",
    updatedAt: (time) => `更新于 ${time}`,
    switchTheme: "切换主题",
    switchLanguage: "切换语言",
  },

  // Navigation
  nav: {
    home: "首页",
    example: "示例",
  },

  // Home
  home: {
    title: "Dexter Full",
    subtitle:
      "前端：Vite + React + TypeScript，路由、数据请求、状态、国际化与主题已经接好，接口由同仓库的 Go 服务提供。",
    stackTitle: "技术栈",
    stack: {
      build: "Vite 8 + React 19 + TypeScript（strict），React Compiler",
      ui: "Tailwind CSS 4，shadcn 风格组件（Radix + cva），明暗主题",
      data: "axios（createRequest 封装）+ TanStack Query",
      state: "Zustand，React Router（懒加载路由）",
      quality: "ESLint、Prettier、Vitest，nginx 镜像部署",
    },
    exampleEntry: "打开示例页",
    exampleEntryDesc: "后端健康检查、Zustand 持久化状态、Toast 与剪贴板",
  },

  // Example feature
  example: {
    title: "示例",
    description:
      "演示各层怎么配合：services → hooks/queries → feature → route。复制它来开始新的业务域。",
    health: {
      title: "后端健康检查",
      hint: "GET /health，每 30 秒刷新；开发时由 Vite 代理到 DEV_API_PROXY_TARGET。",
      status: {
        checking: "检查中",
        ok: "正常",
        degraded: "部分依赖不可用",
        unreachable: "无法连接",
      },
      checks: "依赖",
      refresh: "刷新",
    },
    counter: {
      title: "计数器",
      hint: "Zustand + persist：刷新页面后数值仍在（localStorage）。",
      increment: "加一",
      reset: "清零",
      resetDone: "已清零",
    },
    apiBase: {
      title: "API 基址",
      sameOrigin: "VITE_API_BASE_URL 为空：请求发往当前域名，开发时 /api 由 Vite 代理。",
    },
  },
};
