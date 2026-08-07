import { defineConfig } from 'vitepress'

const repo = 'starcloud530/open-themis'
const gh = (path: string) => `https://github.com/${repo}/blob/main/${path}`

const gettingStarted = [
  { text: 'Getting started', link: '/getting-started' },
  { text: 'Local stack', link: '/guides/local-stack' },
  { text: 'Configuration', link: '/guides/config' },
  { text: 'Group policy UI', link: '/guides/group-policy-ui' },
  { text: 'Self-hosting', link: '/guides/self-hosting' },
  { text: 'G-themis (dogfooding)', link: gh('examples/G-themis/README.md') },
  { text: 'G-demo (mechanism line)', link: gh('examples/G-demo/README.md') },
  { text: 'deploy/', link: gh('deploy/README.md') },
]

const concepts = [
  { text: 'Architecture', link: '/concepts/architecture' },
  { text: 'input_type', link: '/concepts/input-type' },
  { text: 'Evidence & hard gate', link: '/concepts/evidence-and-gate' },
  { text: 'Multi-KB isolation', link: '/concepts/multi-kb-isolation' },
  { text: 'P0 eval gate', link: '/concepts/eval-gate' },
]

const guides = [
  { text: 'Local stack', link: '/guides/local-stack' },
  { text: 'Group policy UI', link: '/guides/group-policy-ui' },
  { text: 'Run evals', link: '/guides/evals' },
  { text: 'Write eval cases', link: '/guides/writing-evals' },
  { text: 'evals/ layout', link: gh('evals/README.md') },
]

const api = [{ text: 'POST /api/v1/reply', link: '/api/reply' }]

const other = [
  { text: 'Changelog notes', link: '/changelog-notes' },
  { text: 'INTERNAL', link: '/INTERNAL' },
  { text: 'Contributing', link: gh('CONTRIBUTING.md') },
  { text: 'Project home', link: gh('README.md') },
]

const gettingStartedZh = [
  { text: '入门指南', link: '/zh-CN/getting-started' },
  { text: '本地技术栈', link: '/zh-CN/guides/local-stack' },
  { text: '配置项', link: '/zh-CN/guides/config' },
  { text: '组策略界面', link: '/zh-CN/guides/group-policy-ui' },
  { text: '自托管部署', link: '/zh-CN/guides/self-hosting' },
  { text: 'G-demo 演示资产', link: gh('examples/G-demo/README.md') },
  { text: 'deploy/', link: gh('deploy/README.md') },
]

const conceptsZh = [
  { text: '架构', link: '/zh-CN/concepts/architecture' },
  { text: 'input_type', link: '/zh-CN/concepts/input-type' },
  { text: '证据与硬 gate', link: '/zh-CN/concepts/evidence-and-gate' },
  { text: '多库隔离', link: '/zh-CN/concepts/multi-kb-isolation' },
  { text: 'P0 评测闸门', link: '/zh-CN/concepts/eval-gate' },
]

const guidesZh = [
  { text: '本地技术栈', link: '/zh-CN/guides/local-stack' },
  { text: '组策略界面', link: '/zh-CN/guides/group-policy-ui' },
  { text: '运行评测', link: '/zh-CN/guides/evals' },
  { text: '编写评测用例', link: '/zh-CN/guides/writing-evals' },
  { text: 'evals/ 目录', link: gh('evals/README.md') },
]

const apiZh = [{ text: 'POST /api/v1/reply', link: '/zh-CN/api/reply' }]

const otherZh = [
  { text: '变更说明', link: '/zh-CN/changelog-notes' },
  { text: 'INTERNAL', link: '/zh-CN/INTERNAL' },
  { text: '参与贡献', link: gh('CONTRIBUTING.zh-CN.md') },
  { text: '项目首页', link: gh('README.zh-CN.md') },
]

export default defineConfig({
  title: 'Themis',
  description: 'Eval-gated AI Customer Service Framework',
  base: '/open-themis/',
  srcDir: '.',
  cleanUrls: true,
  lastUpdated: true,

  rewrites: {
    'README.md': 'index.md',
    'zh-CN/README.md': 'zh-CN/index.md',
  },

  // Links to repo paths outside docs/ (../examples/, ../evals/, etc.),
  // cross-locale ./zh-CN/… links, and localhost dev URLs in prose.
  ignoreDeadLinks: [
    /\/\.\.\//,
    /^https?:\/\/github\.com\//,
    /^https?:\/\/localhost/,
    /zh-CN\//,
  ],

  locales: {
    root: {
      label: 'English',
      lang: 'en-US',
      themeConfig: {
        nav: [
          { text: 'Getting started', link: '/getting-started' },
          { text: 'Concepts', link: '/concepts/architecture' },
          { text: 'Guides', link: '/guides/local-stack' },
          { text: 'API', link: '/api/reply' },
          {
            text: 'GitHub',
            link: `https://github.com/${repo}`,
          },
        ],
        sidebar: [
          { text: 'Home', link: '/' },
          { text: 'Getting started', items: gettingStarted },
          { text: 'Core concepts', items: concepts },
          { text: 'Guides', items: guides },
          { text: 'API', items: api },
          { text: 'Other', items: other },
        ],
      },
    },
    'zh-CN': {
      label: '简体中文',
      lang: 'zh-CN',
      link: '/zh-CN/',
      themeConfig: {
        nav: [
          { text: '入门', link: '/zh-CN/getting-started' },
          { text: '概念', link: '/zh-CN/concepts/architecture' },
          { text: '指南', link: '/zh-CN/guides/local-stack' },
          { text: 'API', link: '/zh-CN/api/reply' },
          {
            text: 'GitHub',
            link: `https://github.com/${repo}`,
          },
        ],
        sidebar: [
          { text: '首页', link: '/zh-CN/' },
          { text: '入门', items: gettingStartedZh },
          { text: '核心概念', items: conceptsZh },
          { text: '指南', items: guidesZh },
          { text: 'API', items: apiZh },
          { text: '其它', items: otherZh },
        ],
      },
    },
  },

  themeConfig: {
    socialLinks: [{ icon: 'github', link: `https://github.com/${repo}` }],
    footer: {
      message: 'Apache-2.0 Licensed',
      copyright: 'Copyright © Themis contributors',
    },
  },
})
