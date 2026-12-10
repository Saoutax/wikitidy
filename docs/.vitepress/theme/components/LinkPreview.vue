<script setup lang="ts">
import { useData, useRoute } from 'vitepress';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { data as previewMap, type LinkPreviewItem } from '../../data/link-preview.data.js';
import RuleBadge from './RuleBadge.vue';

const SHOW_DELAY_MS = 300;
const HIDE_DELAY_MS = 140;
const VIEWPORT_PADDING = 12;
const POPOVER_OFFSET = 8;
const POPOVER_ID = 'wt-link-preview-popover';

const { site, lang } = useData();
const isZh = computed<boolean>(() => lang.value.startsWith('zh'));
const route = useRoute();

const popoverEl = ref<HTMLDivElement | null>(null);
const activeItem = ref<LinkPreviewItem | null>(null);
const isVisible = ref(false);
const cardStyle = ref<Record<string, string>>({});

let activeAnchor: HTMLAnchorElement | null = null;
let anchorOwnedDescribedBy = false;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
let lastPointerType = 'mouse';

const clearTimers = (): void => {
    if (showTimer !== undefined) {
        clearTimeout(showTimer);
        showTimer = undefined;
    }
    if (hideTimer !== undefined) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
    }
};

const supportsNativePopover = (): boolean =>
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

const detachAriaFromAnchor = (): void => {
    if (activeAnchor && anchorOwnedDescribedBy) {
        activeAnchor.removeAttribute('aria-describedby');
    }
    anchorOwnedDescribedBy = false;
};

const hideImmediately = (): void => {
    clearTimers();
    detachAriaFromAnchor();
    activeAnchor = null;
    isVisible.value = false;
    activeItem.value = null;

    const el = popoverEl.value;
    if (el && supportsNativePopover() && el.matches(':popover-open')) {
        try {
            el.hidePopover();
        } catch {
            // 忽略已关闭状态
        }
    }
};

const scheduleHide = (): void => {
    if (showTimer !== undefined) {
        clearTimeout(showTimer);
        showTimer = undefined;
    }
    if (hideTimer !== undefined) {
        clearTimeout(hideTimer);
    }
    hideTimer = setTimeout(() => {
        hideImmediately();
    }, HIDE_DELAY_MS);
};

const cancelHide = (): void => {
    if (hideTimer !== undefined) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
    }
};

const normalizePathname = (pathname: string): string => {
    const base = site.value.base || '/';
    let normalized = pathname;
    if (base !== '/' && normalized.startsWith(base)) {
        normalized = `/${normalized.slice(base.length)}`;
    }
    if (normalized.endsWith('/index.html')) {
        normalized = normalized.slice(0, -'index.html'.length);
    } else if (normalized.endsWith('.html')) {
        normalized = normalized.slice(0, -'.html'.length);
    }
    if (!normalized.startsWith('/')) {
        normalized = `/${normalized}`;
    }
    return normalized;
};

const lookupPreview = (anchor: HTMLAnchorElement): LinkPreviewItem | undefined => {
    const rawHref = anchor.getAttribute('href');
    if (!rawHref || rawHref.startsWith('#')) {
        return undefined;
    }
    if (anchor.classList.contains('header-anchor')) {
        return undefined;
    }

    let resolved: URL;
    try {
        resolved = new URL(anchor.href, window.location.href);
    } catch {
        return undefined;
    }

    if (resolved.origin !== window.location.origin) {
        return undefined;
    }

    const targetPath = normalizePathname(resolved.pathname);
    const currentPath = normalizePathname(window.location.pathname);

    // 同页锚点或指向当前页自身时不弹出预览
    if (targetPath === currentPath) {
        return undefined;
    }

    const candidates = targetPath.endsWith('/')
        ? [targetPath, targetPath.slice(0, -1) || '/']
        : [targetPath, `${targetPath}/`];

    const decodedHash = resolved.hash ? decodeURIComponent(resolved.hash.slice(1)) : '';
    if (decodedHash) {
        for (const candidate of candidates) {
            const sectionHit = previewMap[`${candidate}#${decodedHash}`];
            if (sectionHit) {
                return sectionHit;
            }
        }
    }

    for (const candidate of candidates) {
        const pageHit = previewMap[candidate];
        if (pageHit) {
            return pageHit;
        }
    }

    return undefined;
};

const positionPopover = (anchor: HTMLAnchorElement): void => {
    const el = popoverEl.value;
    if (!el) {
        return;
    }
    const anchorRect = anchor.getBoundingClientRect();
    const cardRect = el.getBoundingClientRect();
    const cardWidth = cardRect.width || 340;
    const cardHeight = cardRect.height || 140;

    let { left } = anchorRect;
    if (left + cardWidth > window.innerWidth - VIEWPORT_PADDING) {
        left = window.innerWidth - cardWidth - VIEWPORT_PADDING;
    }
    left = Math.max(VIEWPORT_PADDING, left);

    const spaceBelow = window.innerHeight - anchorRect.bottom;
    const placeAbove =
        spaceBelow < cardHeight + POPOVER_OFFSET + VIEWPORT_PADDING && anchorRect.top > spaceBelow;
    const top = placeAbove
        ? Math.max(VIEWPORT_PADDING, anchorRect.top - cardHeight - POPOVER_OFFSET)
        : Math.min(
              window.innerHeight - cardHeight - VIEWPORT_PADDING,
              anchorRect.bottom + POPOVER_OFFSET,
          );

    cardStyle.value = {
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
    };
};

const showForAnchor = async (anchor: HTMLAnchorElement, item: LinkPreviewItem): Promise<void> => {
    detachAriaFromAnchor();
    activeAnchor = anchor;
    activeItem.value = item;
    isVisible.value = true;

    if (!anchor.hasAttribute('aria-describedby')) {
        anchor.setAttribute('aria-describedby', POPOVER_ID);
        anchorOwnedDescribedBy = true;
    }

    await nextTick();
    const el = popoverEl.value;
    if (!el || activeAnchor !== anchor) {
        return;
    }

    if (supportsNativePopover() && !el.matches(':popover-open')) {
        try {
            el.showPopover();
        } catch {
            // 降级为普通固定定位展示
        }
    }

    positionPopover(anchor);
};

const isTouchOnlyEnvironment = (): boolean =>
    lastPointerType === 'touch' ||
    (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches);

const findDocAnchor = (target: EventTarget | null): HTMLAnchorElement | null => {
    if (!(target instanceof Element)) {
        return null;
    }
    const anchor = target.closest('.vp-doc a[href]');
    return anchor instanceof HTMLAnchorElement ? anchor : null;
};

const scheduleShow = (anchor: HTMLAnchorElement, delayMs: number): void => {
    const item = lookupPreview(anchor);
    if (!item) {
        return;
    }
    cancelHide();
    if (activeAnchor === anchor && isVisible.value) {
        return;
    }
    if (showTimer !== undefined) {
        clearTimeout(showTimer);
    }
    showTimer = setTimeout(() => {
        showTimer = undefined;
        void showForAnchor(anchor, item);
    }, delayMs);
};

const onPointerDown = (event: PointerEvent): void => {
    lastPointerType = event.pointerType;
    if (event.pointerType === 'touch') {
        hideImmediately();
    }
};

const onPointerOver = (event: PointerEvent): void => {
    lastPointerType = event.pointerType;
    if (isTouchOnlyEnvironment()) {
        return;
    }
    const anchor = findDocAnchor(event.target);
    if (!anchor) {
        return;
    }
    scheduleShow(anchor, SHOW_DELAY_MS);
};

const onPointerOut = (event: PointerEvent): void => {
    const anchor = findDocAnchor(event.target);
    if (!anchor || anchor !== activeAnchor) {
        if (anchor && showTimer !== undefined) {
            clearTimeout(showTimer);
            showTimer = undefined;
        }
        return;
    }
    const related = event.relatedTarget;
    if (
        related instanceof Node &&
        (anchor.contains(related) || popoverEl.value?.contains(related))
    ) {
        return;
    }
    scheduleHide();
};

const onFocusIn = (event: FocusEvent): void => {
    if (isTouchOnlyEnvironment()) {
        return;
    }
    const anchor = findDocAnchor(event.target);
    if (!anchor || !anchor.matches(':focus-visible')) {
        return;
    }
    scheduleShow(anchor, SHOW_DELAY_MS);
};

const onFocusOut = (event: FocusEvent): void => {
    const anchor = findDocAnchor(event.target);
    if (!anchor) {
        return;
    }
    if (anchor === activeAnchor) {
        scheduleHide();
    } else if (showTimer !== undefined) {
        clearTimeout(showTimer);
        showTimer = undefined;
    }
};

const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && isVisible.value) {
        hideImmediately();
    }
};

const onDocumentClick = (event: MouseEvent): void => {
    const anchor = findDocAnchor(event.target);
    if (anchor) {
        hideImmediately();
    }
};

const onViewportChange = (): void => {
    if (isVisible.value) {
        hideImmediately();
    }
};

watch(
    () => route.path,
    () => {
        hideImmediately();
    },
);

onMounted(() => {
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('click', onDocumentClick, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
});

onBeforeUnmount(() => {
    hideImmediately();
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('pointerover', onPointerOver, true);
    document.removeEventListener('pointerout', onPointerOut, true);
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('focusout', onFocusOut, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('click', onDocumentClick, true);
    window.removeEventListener('scroll', onViewportChange, true);
    window.removeEventListener('resize', onViewportChange);
});
</script>

<template>
    <div
        :id="POPOVER_ID"
        ref="popoverEl"
        popover="manual"
        role="tooltip"
        class="wt-link-preview"
        :class="{ 'is-visible': isVisible }"
        :style="cardStyle"
        @pointerenter="cancelHide"
        @pointerleave="scheduleHide"
    >
        <template v-if="activeItem">
            <div v-if="activeItem.pageTitle" class="wt-link-preview__breadcrumb">
                {{ activeItem.pageTitle }}
            </div>
            <div class="wt-link-preview__header">
                <!-- 内容在构建期经 markdown-it 生成并剥离嵌套链接 -->
                <div class="wt-link-preview__title" v-html="activeItem.titleHtml" />
            </div>
            <div v-if="activeItem.ruleMeta" class="wt-link-preview__meta">
                <RuleBadge kind="category" :value="activeItem.ruleMeta.category" />
                <RuleBadge kind="safety" :value="activeItem.ruleMeta.safety" />
                <span
                    class="wt-link-preview__default-pill"
                    :class="activeItem.ruleMeta.zeroConfigEnabled ? 'is-on' : 'is-off'"
                >
                    {{
                        activeItem.ruleMeta.zeroConfigEnabled
                            ? isZh
                                ? '默认开启'
                                : 'Default on'
                            : isZh
                              ? '默认关闭'
                              : 'Default off'
                    }}
                </span>
            </div>
            <p
                v-if="activeItem.summaryHtml"
                class="wt-link-preview__summary"
                v-html="activeItem.summaryHtml"
            />
        </template>
    </div>
</template>
