---
layout: home

hero:
    name: wikitidy
    text: 站点无关的 MediaWiki Wikitext 整理库
    tagline: 基于 wikiparser-node，提供格式规范化、安全语法错误修复与冗余语法清理能力。
    actions:
        - theme: brand
          text: 快速入门
          link: /getting-started
        - theme: alt
          text: 规则参考
          link: /rules/
        - theme: alt
          text: API 参考
          link: /api

features:
    - title: 站点无关
      details: 不修改全局 Parser.config，不硬编码特定维基站点的魔术字、命名空间 ID 或模板假设，完全尊重调用方配置。
    - title: 分层规则体系
      details: 提供格式整理（style）、明确语法错误修复（lint）与冗余语法清理（hygiene）三类规则，支持按分类或单条规则精细组合。
    - title: 安全与零配置默认
      details: 零配置下仅启用安全且非主观的 style 规则；lint、hygiene、unsafe 及主观排版规则均需显式开启。
    - title: 幂等且保护上下文
      details: '所有 safe 规则满足单遍幂等，自动跳过 &lt;nowiki&gt;、&lt;pre&gt;、&lt;syntaxhighlight&gt;、&lt;poem&gt;、&lt;math&gt; 与 HTML 注释等受保护上下文。'
    - title: 纯同步与零运行时依赖
      details: '所有公开 API 均为纯同步调用，保持 sideEffects: false，wikiparser-node 作为 peerDependencies 由调用方统一管理。'
    - title: 原地 AST 整理
      details: 除纯文本入口 tidy() 与可复用实例 createTidier() 外，亦提供 tidyAst() 直接原地整理已解析的 AST 根节点。
---
