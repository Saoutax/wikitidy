---
layout: home

hero:
    name: wikitidy
    text: 格式化、安全修复并清理 MediaWiki wikitext。
    tagline: 站点无关、幂等可靠、零配置安全默认，基于 wikiparser-node 构建。
    actions:
        - theme: brand
          text: 快速入门
          link: /zh/getting-started
        - theme: alt
          text: 规则参考
          link: /zh/rules/
        - theme: alt
          text: API 参考
          link: /zh/api

features:
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 0 0 18 13.5 13.5 0 0 0 0-18"/></svg>'
      title: 站点无关
      details: 不修改全局 Parser.config，不硬编码特定维基站点的命名空间、魔术字或模板假设，完全尊重调用方配置。
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/></svg>'
      title: 分层规则体系
      details: 将格式整理（style）、明确语法修复（lint）与冗余清理（hygiene）清晰分层，支持按分类或单条规则组合。
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z"/><path d="m9.5 12 1.8 1.8 3.5-3.8"/></svg>'
      title: 零配置安全默认
      details: 默认仅启用安全且非主观的 style 规则；lint、hygiene、主观排版及 unsafe 规则均需显式开启。
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>'
      title: 幂等且保护上下文
      details: '所有 safe 规则单遍幂等，自动保护 &lt;nowiki&gt;、&lt;pre&gt;、&lt;syntaxhighlight&gt;、&lt;poem&gt;、&lt;math&gt; 与 HTML 注释。'
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>'
      title: 纯同步与零运行时依赖
      details: '全部公开 API 纯同步执行，sideEffects: false，wikiparser-node 作为 peerDependencies 由调用方掌控。'
    - icon: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M12 7.5v4m0 0-4.5 4.3M12 11.5l4.5 4.3"/></svg>'
      title: 原地 AST 整理
      details: 除纯文本入口 tidy() 与批处理实例 createTidier() 外，亦支持通过 tidyAst() 直接原地整理已有 AST。
---

<HomeOverview>
<template #install>

```sh
pnpm add wikitidy
```

</template>
<template #usage>

```ts
import { tidy } from 'wikitidy';

const result = tidy('==简介==\n*条目   ', {
    categories: { lint: 'on', hygiene: 'on' },
});

console.log(result.code);
// == 简介 ==
// * 条目
```

</template>
</HomeOverview>
