const {themes} = require('prism-react-renderer');
const {
  canonicalizeDescriptionQuoting,
} = require('./scripts/validate-frontmatter');

const LOCALES = ['en', 'es', 'fr', 'de', 'nl', 'ja', 'pt-BR', 'ko', 'it', 'ar', 'hi-IN', 'zh-CN'];

/** @type {import('@docusaurus/types').DocusaurusConfig} */
module.exports = {
  title: 'WCPOS - Point of Sale for WooCommerce',
  clientModules: [
    require.resolve('./src/fontawesome.js'),
    require.resolve('./src/analytics/posthog.js'),
    require.resolve('./src/navbar-spotlight.js'),
  ],
  tagline: '',
  url: 'https://docs.wcpos.com',
  baseUrl: '/',
  // Matches vercel.json ("trailingSlash": false): hub pages are emitted as
  // /payment/gateways (not /payment/gateways/), so Vercel serves them without a
  // 308 and canonical/og:url name the final URL.
  trailingSlash: false,
  future: {
    // One eager git read instead of one git log per file.
    experimental_vcs: 'default-v2',
    // Docusaurus Faster uses rspack, SWC, LightningCSS, one MDX compile for
    // server and client, and SSG in worker threads. The cold-cache 12-locale
    // webpack build ran 30 to 46 minutes on Vercel and hit its 45-minute limit
    // (deploy for 8a6a679, 2026-11-09); the Faster build is about 5x quicker.
    // rspackPersistentCache is off because 12 locales of rspack cache can never
    // fit Vercel's 1.5 GB build-cache limit. gitEagerVcs is off because
    // experimental_vcs above already picks the eager reader.
    faster: {
      swcJsLoader: true,
      swcJsMinimizer: true,
      swcHtmlMinimizer: true,
      lightningCssMinimizer: true,
      mdxCrossCompilerCache: true,
      rspackBundler: true,
      rspackPersistentCache: false,
      ssgWorkerThreads: true,
      gitEagerVcs: false,
    },
    // ssgWorkerThreads requires this flag; no other v4 flag is turned on.
    v4: { removeLegacyPostBuildHeadAttribute: true },
  },
  onBrokenLinks: 'throw',
  favicon: 'img/favicon.ico',
  // iOS and crawlers request the root path regardless of markup.
  headTags: [
    {
      tagName: 'link',
      attributes: {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
    },
  ],
  markdown: {
    mermaid: true,
    async parseFrontMatter(params) {
      const fileContent = canonicalizeDescriptionQuoting(params.fileContent).content;
      return params.defaultParseFrontMatter({...params, fileContent});
    },
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  themes: ['@docusaurus/theme-mermaid'],
  organizationName: 'wcpos', // Usually your GitHub org/user name.
  projectName: 'docs', // Usually your repo name.
  themeConfig: {
     /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    // Default og:image / twitter:image for every page (1200x630). Source:
    // static/img/social-card.svg; regenerate the PNG whenever the SVG changes.
    image: 'img/social-card.png',
    docs: {
      sidebar: {
        hideable: false,
        autoCollapseCategories: true,
      },
    },
    // First visit follows the visitor's OS light/dark preference (and live-updates
    // if they change it), unless they've picked a theme explicitly in the footer.
    // The footer "System" button resets to this OS-following behaviour.
    colorMode: {
      defaultMode: 'light',
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'WCPOS',
      logo: {
        alt: 'WCPOS Logo',
        // The exact speech-bubble mark from the wcpos.com header (inline SVG there)
        src: 'img/wcpos-logo.svg',
        href: 'https://wcpos.com',
        // Same-tab: the marketing site and docs read as one site (not external)
        target: '_self',
      },
      items: [
        // Mirror the wcpos.com header order exactly so both sites read as one
        // nav: Downloads · Pro · Documentation · Support · Roadmap. target:_self
        // keeps the marketing links in the same tab — they're primary nav, not
        // external links. "Documentation" is the local docs (the marketing site
        // links it out to docs.wcpos.com; here it's the current site).
        {
          href: 'https://wcpos.com/downloads',
          target: '_self',
          position: 'left',
          label: 'Downloads',
        },
        {
          href: 'https://wcpos.com/pro',
          target: '_self',
          position: 'left',
          label: 'Pro',
          className: 'navbar-link-pro',
        },
        {
          type: 'doc',
          docId: 'getting-started/index',
          position: 'left',
          label: 'Documentation',
          // Statically marked as the active cross-site nav section: every page
          // on docs.wcpos.com is "Documentation" (search and 404 included), so
          // the spotlight/accent don't depend on Docusaurus's sidebar-scoped
          // navbar__link--active detection. Styled in custom.css; the
          // spotlight (src/navbar-spotlight.js) rests here.
          className: 'navbar-link-docs',
        },
        {
          href: 'https://wcpos.com/support',
          target: '_self',
          position: 'left',
          label: 'Support',
        },
        {
          href: 'https://wcpos.com/roadmap',
          target: '_self',
          position: 'left',
          label: 'Roadmap',
        },
        {
          type: 'docsVersionDropdown',
          position: 'right',
          dropdownActiveClassDisabled: true,
        },
        {
          type: 'search',
          position: 'right',
        },
        // The language switcher, theme toggle and GitHub link now live in the
        // footer (see src/theme/Footer/Layout), mirroring wcpos.com.
      ],
    },
    // Mirrors the wcpos.com footer (theme-aware; columns match the marketing site)
    footer: {
      style: 'light',
      links: [
        {
          title: 'Product',
          items: [
            // wcpos.com marketing pages stay in the same tab (target:_self);
            // subdomains/app links (Live Demo etc.) remain new-tab.
            {
              label: 'Downloads',
              href: 'https://wcpos.com/downloads',
              target: '_self',
            },
            {
              label: 'WCPOS Pro',
              href: 'https://wcpos.com/pro',
              target: '_self',
            },
            {
              label: 'Roadmap',
              href: 'https://wcpos.com/roadmap',
              target: '_self',
            },
            {
              label: 'Live Demo',
              href: 'https://demo.wcpos.com/pos',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'Discord',
              href: 'https://wcpos.com/discord',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/wcpos',
            },
            {
              label: 'WordPress.org',
              href: 'https://wordpress.org/plugins/woocommerce-pos/',
            },
            {
              label: 'Help us translate',
              href: 'https://github.com/wcpos/docs/issues/new?assignees=&labels=i18n&template=translation_request.yml&language=',
            },
          ],
        },
        {
          title: 'Support',
          items: [
            {
              label: 'Get Started',
              to: '/',
            },
            {
              label: 'Support',
              href: 'https://wcpos.com/support',
              target: '_self',
            },
            {
              label: 'Status',
              href: 'https://status.wcpos.com/',
            },
            {
              label: 'WordPress Forum',
              href: 'https://wordpress.org/support/plugin/woocommerce-pos/',
            },
          ],
        },
        {
          title: 'Company',
          items: [
            {
              label: 'About',
              href: 'https://wcpos.com/about-us',
              target: '_self',
            },
            {
              label: 'Privacy',
              href: 'https://wcpos.com/privacy',
              target: '_self',
            },
            {
              label: 'Terms',
              href: 'https://wcpos.com/terms',
              target: '_self',
            },
            {
              label: 'Refunds',
              href: 'https://wcpos.com/refunds',
              target: '_self',
            },
          ],
        },
        {
          title: 'Download',
          items: [
            {
              label: 'WordPress Plugin',
              href: 'https://wordpress.org/plugins/woocommerce-pos/',
            },
            {
              label: 'WCPOS for macOS',
              href: 'https://updates.wcpos.com/v1/electron/download/darwin-arm64',
            },
            {
              label: 'WCPOS for Windows',
              href: 'https://updates.wcpos.com/v1/electron/download/win32-x64',
            },
            {
              label: 'WCPOS for Linux',
              href: 'https://updates.wcpos.com/v1/electron/download/linux-x64',
            },
            {
              label: 'WCPOS for iOS & iPad',
              href: 'https://testflight.apple.com/join/JGBdVRrW',
            },
            {
              label: 'WCPOS for Android',
              href: 'https://play.google.com/apps/testing/com.wcpos.main',
            },
          ],
        },
      ],
      copyright: `© ${new Date().getFullYear()} WCPOS`,
    },
    mermaid: {
      theme: {light: 'neutral', dark: 'dark'},
    },
    prism: {
      theme: themes.github,
      // oneDark sits better on the near-black slate background than dracula's purple
      darkTheme: themes.oneDark,
      additionalLanguages: ['php'],
    },
    algolia: {
      // The application ID provided by Algolia
      appId: '9UQMJOIS5T',

      // Public API key: it is safe to commit it
      apiKey: '1739d8f0c7ec0af3167dd5af39d180d6',

      indexName: 'wcpos',

      // Optional: see doc section below
      contextualSearch: true,

      // Enable click analytics
      insights: true,

      // Optional: Specify domains where the navigation should occur through window.location instead on history.push. Useful when our Algolia config crawls multiple documentation sites and we want to navigate with window.location.href to them.
      // externalUrlRegex: 'external\\.com|domain\\.com',

      // Optional: Replace parts of the item URLs from Algolia. Useful when using the same search index for multiple deployments using a different baseUrl. You can use regexp or string in the `from` param. For example: localhost:3000 vs myCompany.com/docs
      // replaceSearchResultPathname: {
      //   from: '/docs/', // or as RegExp: /\/docs\//
      //   to: '/',
      // },

      // Optional: Algolia search parameters
      // searchParameters: {},

      // Optional: path for search page that enabled by default (`false` to disable it)
      // searchPagePath: false,

      //... other Algolia params
    },
  },
  presets: [
    [
      '@docusaurus/preset-classic',
       /** @type {import('@docusaurus/preset-classic').Options} */
      {
        docs: {
          // Resolve relative doc links across translated and English fallback pages.
          beforeDefaultRemarkPlugins: [require('./src/remark/localized-doc-links')],
          breadcrumbs: true,
          routeBasePath: '/',
          // Feeds the sitemap lastmod.
          showLastUpdateTime: true,
          // 2.x is the live version, served at the site root. 1.x stays complete
          // at /1.x, indexed and in the sitemap, for merchants who cannot upgrade
          // yet: 2.0 needs WooCommerce 9.0 or later (wcpos/roadmap#367). Its
          // banner is src/theme/DocVersionBanner. 0.4.x is no longer built; its
          // source stays in git and vercel.json sends /0.4.x/* to the root. Pages
          // only 1.x has (the legacy error codes) redirect from the
          // root to /1.x in vercel.json, because shipped 1.x apps link to them;
          // scripts/__tests__/launch-flip.test.js keeps those redirects complete.
          lastVersion: '2.x',
          includeCurrentVersion: false,
          onlyIncludeVersions: ['2.x', '1.x'],
          sidebarPath: require.resolve('./sidebars.js'),
          editUrl: 'https://github.com/wcpos/docs/edit/main/',
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
        sitemap: {
          lastmod: 'date',
          // The search page is noindex but the plugin still lists it. Exact paths,
          // so docs pages with "search" in their address stay in.
          ignorePatterns: LOCALES.map((locale) => (locale === 'en' ? '/search' : `/${locale}/search`)),
        },
        // Analytics: PostHog (self-hosted) via ./src/analytics/posthog.js,
        // replacing Google Analytics. See plans/2026-06-16-posthog-docs-analytics.md.
      },
    ],
  ],
  i18n: {
    defaultLocale: 'en',
    locales: LOCALES,
    // npm run build uses scripts/build-locales.js to build each locale in its own process.
    // A single --locale build drops the locale segment from an inferred baseUrl,
    // so pin each one to what an all-locales build infers.
    localeConfigs: Object.fromEntries(
      LOCALES.map((locale) => [locale, {
        baseUrl: locale === 'en' ? '/' : `/${locale}/`,
        ...{
          en: { htmlLang: 'en-GB', path: 'en', label: 'English' },
          nl: { label: 'Nederlands' },
          ar: { direction: 'rtl' },
        }[locale],
      }]),
    ),
  },
  plugins: [
    function silenceKnownWebpackWarnings() {
      return {
        name: 'silence-known-webpack-warnings',
        configureWebpack() {
          return {
            ignoreWarnings: [
              (warning) =>
                warning.module?.resource?.includes('vscode-languageserver-types/lib/umd/main.js') &&
                warning.message?.includes('Critical dependency: require function is used'),
            ],
          };
        },
      };
    },
    [
      '@docusaurus/plugin-ideal-image',
      {
        quality: 70,
        max: 1030, // max resized image's size.
        min: 640, // min resized image's size. if original is lower, use that size.
        steps: 2, // the max number of images generated between min and max (inclusive)
        disableInDev: false,
      },
    ],
    // Make the docs machine-readable for AI agents / LLMs.
    // Generates, per locale, during `build`:
    //   /llms.txt        - hierarchical index linking to the markdown sources
    //   /llms-full.txt   - the entire docs corpus in a single file
    //   /<route>.md      - a clean Markdown version of every page
    // Works off the rendered HTML, so it always matches what is actually
    // published (version 2.x at the root) and resolves MDX/partials/icons.
    [
      '@signalwire/docusaurus-plugin-llms-txt',
      {
        siteTitle: 'WCPOS Documentation',
        // The canonical product definition. It is the blockquote at the top of
        // llms.txt, so it is the first thing an agent reads about WCPOS. Keep it
        // word-for-word identical to the opening paragraph of
        // getting-started/is-wcpos-right-for-you.mdx and getting-started/index.mdx
        // for the version served at the root (2.x).
        siteDescription:
          'WCPOS is a point of sale (POS) for WooCommerce. It runs in a web browser or as a Windows, macOS or Linux desktop app, with iOS and Android apps in beta. It sells from the same catalogue, stock and prices as your online store and records every sale as a WooCommerce order. The free plugin takes cash, split and external card payments, runs a cash-drawer register and prints receipts; WCPOS Pro adds integrated card readers, refunds, stock editing, order history, the customer-facing display, and multiple registers and stores.',
        depth: 2,
        enableDescriptions: true,
        // Sidebar order, so the index reads top-down the way a reader would:
        // what it is and how to start, then the register, then everything else.
        includeOrder: [
          '/getting-started/**',
          '/pos/**',
          '/products/**',
          '/orders/**',
          '/customers/**',
          '/coupons/**',
          '/stores/**',
          '/reports/**',
          '/payment/**',
          '/receipts/**',
          '/hardware/**',
          '/settings/**',
          '/integrations/**',
          '/extensions/**',
          '/support/**',
          '/error-codes/**',
          '/reference/**',
        ],
        content: {
          enableMarkdownFiles: true,
          enableLlmsFullTxt: true,
          includeDocs: true,
          // Only the current version (2.x, served at the root). The /1.x/ pages
          // would add stale, contradictory answers for agents.
          includeVersionedDocs: false,
          includePages: false,
          includeBlog: false,
          // Docusaurus category index pages (/category/<slug>) are navigation,
          // not content; they only add a meaningless '## category' section.
          includeGeneratedIndex: false,
          // Drop the Algolia search page and any older version paths.
          excludeRoutes: ['/search', '/search/**', '/1.x/**'],
        },
        // Preserve the curated outbound links from the previous hand-written
        // static/llms.txt so agents still see the key entry points.
        optionalLinks: [
          {title: 'WCPOS Website', url: 'https://wcpos.com', description: 'Product website and downloads'},
          {title: 'GitHub', url: 'https://github.com/wcpos', description: 'Source code and issue tracker'},
          {title: 'Discord', url: 'https://wcpos.com/discord', description: 'Community support chat'},
          {title: 'WordPress.org plugin', url: 'https://wordpress.org/plugins/woocommerce-pos/', description: 'Free version on the WordPress plugin directory'},
          {title: 'WCPOS Pro', url: 'https://wcpos.com/pro', description: 'Pro features and licensing'},
          {title: 'Compare WooCommerce POS systems', url: 'https://wcpos.com/compare', description: 'WCPOS compared with Oliver POS, WooCommerce\'s official POS, Square, Jovvie, Vitepos, YITH and FooSales: pricing, offline support, hardware, and when each is the better choice'},
        ],
      },
    ],
    // Human-facing affordance: a "Copy page" button with one-click
    // "Open in ChatGPT / Claude / Perplexity / Gemini" actions on every doc page.
    [
      'docusaurus-plugin-copy-page-button',
      {
        enabledActions: ['copy', 'view', 'chatgpt', 'claude', 'perplexity', 'gemini'],
        // rendered in src/theme/DocItem/Layout: auto-injection raced hydration (React #418)
        injectButton: false,
      },
    ],
  ],
};
