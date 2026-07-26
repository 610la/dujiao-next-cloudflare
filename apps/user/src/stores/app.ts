import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { configAPI } from '../api'
import { applyCustomScripts } from '../utils/customScripts'
import { getImageUrl } from '../utils/image'
import { getLocalizedText } from '../utils/resellerSiteConfig'
import { detectLocale, setI18nLocale } from '../i18n'
import { useHead } from '@unhead/vue'

const PUBLIC_CONFIG_CACHE_TTL_MS = 5 * 60 * 1000

type CachedPublicConfig = {
    savedAt: number
    serverTimeOffset: number
    value: any
}

const publicConfigCacheKey = () => {
    if (typeof window === 'undefined') return ''
    return `dujiao:public-config:${window.location.host}`
}

const readCachedPublicConfig = (): CachedPublicConfig | null => {
    if (typeof window === 'undefined') return null
    try {
        const raw = window.sessionStorage.getItem(publicConfigCacheKey())
        if (!raw) return null
        const cached = JSON.parse(raw) as CachedPublicConfig
        if (!cached?.value || typeof cached.value !== 'object') return null
        if (!Number.isFinite(cached.savedAt) || Date.now() - cached.savedAt > PUBLIC_CONFIG_CACHE_TTL_MS) return null
        return cached
    } catch {
        return null
    }
}

const writeCachedPublicConfig = (value: any, serverTimeOffset: number) => {
    if (typeof window === 'undefined') return
    try {
        window.sessionStorage.setItem(publicConfigCacheKey(), JSON.stringify({
            savedAt: Date.now(),
            serverTimeOffset,
            value,
        } satisfies CachedPublicConfig))
    } catch {
        // Storage may be unavailable in private browsing; network loading still works.
    }
}

export const useAppStore = defineStore('app', () => {
    // 与 vue-i18n 复用同一套语言检测逻辑，避免首次访问时
    // UI 语言（vue-i18n）与商品多语言取值（appStore.locale）不一致
    const locale = ref(detectLocale())
    const cachedConfig = readCachedPublicConfig()
    const config = ref<any>(cachedConfig?.value || null)
    const loading = ref(false)
    // 服务器与客户端的时间偏移量（毫秒），serverTime = clientTime + offset
    const serverTimeOffset = ref(cachedConfig?.serverTimeOffset || 0)
    let configRequest: Promise<void> | null = null
    let cachedConfigRefreshStarted = false
    const siteIconHref = computed(() => {
        const siteIcon = String(config.value?.brand?.site_icon || '').trim()
        return siteIcon ? getImageUrl(siteIcon) : '/dj.svg'
    })
    const isResellerTenant = computed(() => {
        return String(config.value?.tenant?.mode || '').trim().toLowerCase() === 'reseller'
    })
    const canAccessResellerConsole = computed(() => !!config.value && !isResellerTenant.value)

    // 设置语言
    const setLocale = (newLocale: string) => {
        locale.value = newLocale
        localStorage.setItem('locale', newLocale)
        void setI18nLocale(newLocale)
    }

    // 全局 head 默认值（标题/描述/keywords/favicon/html lang）。
    // canonical / og / twitter 等页面级别字段交由各页面通过 usePageSeo 接管，
    // 避免与页面级 useHead 冲突或产生重复标签。
    useHead({
        htmlAttrs: { lang: computed(() => locale.value) },
        title: () => {
            const seo = config.value?.seo
            const lang = locale.value
            const localized = getLocalizedText(seo?.title, lang)
            if (localized) return String(localized).trim() || undefined
            const siteName = String(config.value?.brand?.site_name || '').trim()
            return siteName || undefined
        },
        link: () => [{ key: 'favicon', rel: 'icon', href: siteIconHref.value }],
        meta: () => {
            const seo = config.value?.seo
            if (!seo) return []
            const lang = locale.value
            const tags: Array<{ name?: string; property?: string; content: string }> = []
            const keywords = getLocalizedText(seo.keywords, lang)
            if (keywords) {
                tags.push({ name: 'keywords', content: keywords })
            }
            const description = getLocalizedText(seo.description, lang)
            if (description) {
                tags.push({ name: 'description', content: description })
            }
            return tags
        }
    })

    // 更新SEO信息 (向后兼容的方法)
    const applySEO = () => {
        // 由于 useHead 已经是响应式的，这里不再需要显式调用
        // 留空函数以防其他组件出错
    }

    const requestConfig = (showLoading: boolean) => {
        if (configRequest) return configRequest
        if (showLoading) loading.value = true
        configRequest = (async () => {
          try {
            const requestTime = Date.now()
            const response = await configAPI.get()
            config.value = response.data.data
            // 计算服务器与客户端的时间偏移量
            if (config.value?.server_time) {
                const responseTime = Date.now()
                const roundTripTime = responseTime - requestTime
                const estimatedServerNow = config.value.server_time + roundTripTime / 2
                serverTimeOffset.value = estimatedServerNow - responseTime
            }
            writeCachedPublicConfig(config.value, serverTimeOffset.value)
            applySEO()
            applyCustomScripts(config.value?.scripts)
            // Print version to console
            if (config.value?.app_version) {
                console.log(
                    '%c Version %c ' + config.value.app_version + ' %c',
                    'background:#34c759;color:#fff;padding:2px 6px;border-radius:4px 0 0 4px;font-weight:bold;',
                    'background:#1d1d1f;color:#f5f5f7;padding:2px 6px;border-radius:0 4px 4px 0;',
                    'background:transparent;',
                )
            }
          } catch (error) {
            console.error('Failed to load config:', error)
          } finally {
            if (showLoading) loading.value = false
          }
        })().finally(() => {
          configRequest = null
        })
        return configRequest
    }

    // 冷启动可直接使用本标签页内的公开配置快照，同时后台刷新。
    // 没有快照时仍等待服务端配置，保持原有首屏行为。
    const loadConfig = async (force = false) => {
        if (config.value && !force) {
            applySEO()
            applyCustomScripts(config.value?.scripts)
            if (cachedConfig && !cachedConfigRefreshStarted) {
                cachedConfigRefreshStarted = true
                void requestConfig(false)
            }
            return
        }
        await requestConfig(!force && !config.value)
    }

    // 获取校正后的服务器当前时间（毫秒时间戳）
    const getServerTime = () => Date.now() + serverTimeOffset.value

    // 获取校正后的服务器当前 Date 对象
    const getServerDate = () => new Date(getServerTime())

    return {
        locale,
        config,
        loading,
        serverTimeOffset,
        isResellerTenant,
        canAccessResellerConsole,
        setLocale,
        loadConfig,
        applySEO,
        getServerTime,
        getServerDate,
    }
})
