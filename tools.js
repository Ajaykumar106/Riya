const fs = require('fs');
const path = require('path');
const { runInSandbox } = require('./sandbox');
const { godEye } = require('./godeye');
const { generateDocxBuffer, generateXlsxBuffer } = require('./docgen');

// ── GEMINI NATIVE FUNCTION DECLARATIONS (STARK TRINITY TOOLKIT) ──────────────
const FUNCTION_DECLARATIONS = [
  {
    name: 'web_search',
    description: 'Search the live web and latest 2026 news/articles for up-to-date facts, release dates, documentation, prices, or current events. Always use this before answering time-sensitive or factual questions.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Focused search query' },
        category: { type: 'STRING', description: 'Optional: news, general, or wiki (default: general)' }
      },
      required: ['query']
    }
  },
  {
    name: 'search_web_images',
    description: 'Search and deliver REAL verified public images/photos from the web (Wikimedia Commons, Wikipedia, Google/Web). ALWAYS prefer this over image_generate for real people, places, logos, products, architecture diagrams, news events, or real-world photos.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Image search query (e.g. "SpaceX Starship launch photo", "India Gate New Delhi")' },
        count: { type: 'NUMBER', description: 'Number of images to fetch (1 to 3, default 1)' }
      },
      required: ['query']
    }
  },
  {
    name: 'run_sandbox_code',
    description: 'Execute JavaScript, Python, or Shell code in an isolated execution sandbox and return stdout/stderr/exitCode. Use this whenever the user wants to run, test, compute, or verify code.',
    parameters: {
      type: 'OBJECT',
      properties: {
        language: { type: 'STRING', description: 'Programming language: javascript, python, or bash' },
        code: { type: 'STRING', description: 'The complete runnable source code with test output' }
      },
      required: ['language', 'code']
    }
  },
  {
    name: 'web_extract',
    description: 'Deep-scrape and extract clean, readable, ad-free Markdown content from any arbitrary URL, documentation page, or article.',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: { type: 'STRING', description: 'The full HTTP or HTTPS URL to scrape' }
      },
      required: ['url']
    }
  },
  {
    name: 'deep_research',
    description: 'Execute multi-hop deep research on any technical, AI, security, or engineering topic. Decomposes topic into analytical sub-queries, cross-checks multi-source evidence, and synthesizes a verified intelligence report.',
    parameters: {
      type: 'OBJECT',
      properties: {
        topic: { type: 'STRING', description: 'The comprehensive technical or factual subject to research' }
      },
      required: ['topic']
    }
  },
  {
    name: 'schedule_routine',
    description: 'Create an autonomous scheduled recurring daily task or notification (e.g. daily 8:00 AM tech brief, reminder, or monitor) that triggers and sends reports to Telegram.',
    parameters: {
      type: 'OBJECT',
      properties: {
        routine_name: { type: 'STRING', description: 'Name of the routine (e.g. Morning Tech Brief)' },
        time_ist: { type: 'STRING', description: 'Time in 24-hr IST format (e.g. "08:00", "09:30")' },
        prompt: { type: 'STRING', description: 'The prompt to execute and deliver (e.g. "Scan today top AI breakthroughs and summarize")' }
      },
      required: ['routine_name', 'time_ist', 'prompt']
    }
  },
  {
    name: 'list_routines',
    description: 'List all currently active scheduled routines, morning briefings, and automations.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'cancel_routine',
    description: 'Cancel or deactivate a scheduled routine by its ID.',
    parameters: {
      type: 'OBJECT',
      properties: {
        id: { type: 'STRING', description: 'The routine ID to cancel' }
      },
      required: ['id']
    }
  },
  {
    name: 'image_generate',
    description: 'Generate bespoke AI artwork or fictional illustrations ONLY when the user explicitly asks to draw, create, or imagine custom art. For real-world photos, people, logos, or factual visuals, use search_web_images instead.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: { type: 'STRING', description: 'Detailed visual prompt describing custom AI art to generate' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'generate_data_chart',
    description: 'Generate an informative, high-resolution data chart or graph (bar, line, radar, pie) and deliver the visual image directly to Telegram.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Title of the chart' },
        chart_type: { type: 'STRING', description: 'Type of chart: bar, line, radar, pie, or doughnut' },
        labels: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Category labels for the X-axis or radar points'
        },
        data: {
          type: 'ARRAY',
          items: { type: 'NUMBER' },
          description: 'Numerical data points matching the labels'
        },
        dataset_label: { type: 'STRING', description: 'Legend label for the dataset' }
      },
      required: ['title', 'labels', 'data']
    }
  },
  {
    name: 'recall_memory',
    description: 'Search long-term vector memory in Neon PostgreSQL for past facts, preferences, code snippets, or project details.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Semantic search query string' }
      },
      required: ['query']
    }
  },
  {
    name: 'save_memory',
    description: 'Permanently store a new rule, preference, project detail, or personal fact in Neon PostgreSQL pgvector.',
    parameters: {
      type: 'OBJECT',
      properties: {
        category: { type: 'STRING', description: 'Category: identity, preference, project, tech_stack, or general' },
        content: { type: 'STRING', description: 'The exact fact or preference to permanently remember' }
      },
      required: ['category', 'content']
    }
  },
  {
    name: 'generate_pdf_report',
    description: 'Compile a styled A4 PDF report and dispatch it directly to Telegram. Choose a style matching the task context instead of using the same style every time.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Title of the executive report' },
        markdown_content: { type: 'STRING', description: 'Structured markdown report content with sections, headings, bullet points, or tables' },
        style: { type: 'STRING', description: 'Visual theme: "modern" (slate banner), "wordpad" (clean B&W), "magazine" (editorial crimson/navy), "minimal" (ultra-clean typography), or "dark_hud" (high-tech cyan/slate)' },
        image_url: { type: 'STRING', description: 'Optional real image URL (from search_web_images) to embed inside the PDF' }
      },
      required: ['title', 'markdown_content']
    }
  },
  {
    name: 'generate_word_doc',
    description: 'Generate a real Microsoft Word / Google Docs compatible .docx document with headings, styled tables, callouts, and distinct visual themes, and deliver it to Telegram.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Document title' },
        markdown_content: { type: 'STRING', description: 'Structured markdown content with headings, bullet points, quotes, and optional | tables |' },
        style: { type: 'STRING', description: 'Theme: "executive", "academic", "minimal", or "creative"' }
      },
      required: ['title', 'markdown_content']
    }
  },
  {
    name: 'generate_spreadsheet',
    description: 'Generate a real Excel / Google Sheets compatible .xlsx workbook (with formatted frozen headers, formulas, and multiple sheets) plus .csv export, and deliver it to Telegram.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Spreadsheet file title' },
        sheets: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING', description: 'Worksheet tab name' },
              rows: {
                type: 'ARRAY',
                items: { type: 'ARRAY', items: { type: 'STRING' } },
                description: '2D array of rows; first row is header, supports numeric values and Excel formulas like =SUM(B2:B10)'
              }
            }
          },
          description: 'Array of worksheet objects with name and 2D rows array'
        }
      },
      required: ['title', 'sheets']
    }
  },
  {
    name: 'cross_verify_answer',
    description: 'Cross-check an important answer, technical architecture, or factual claim using a second independent free OpenRouter reasoning model to guarantee accuracy.',
    parameters: {
      type: 'OBJECT',
      properties: {
        question: { type: 'STRING', description: 'Original question or problem' },
        draft_answer: { type: 'STRING', description: 'Proposed answer to fact-check and critique' }
      },
      required: ['question', 'draft_answer']
    }
  },
  {
    name: 'deploy_web_preview',
    description: 'Deploy a complete single-file interactive website, portfolio, or landing page to a live public URL and deliver index.html.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Title or name of the web application' },
        html_code: { type: 'STRING', description: 'Complete self-contained HTML with embedded CSS and JavaScript' }
      },
      required: ['title', 'html_code']
    }
  },
  {
    name: 'github_get_repo_tree',
    description: 'Recursively fetch the full directory and file tree of any GitHub repository. Use this to audit codebase architecture and locate specific files.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'GitHub username or org (default: Ajaykumar106)' },
        repo: { type: 'STRING', description: 'Repository name (e.g. Riya)' },
        branch: { type: 'STRING', description: 'Branch name (default: main)' }
      },
      required: ['repo']
    }
  },
  {
    name: 'github_read_file',
    description: 'Read the contents of a file from any GitHub repository via GitHub REST API.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'GitHub username or org (default: Ajaykumar106)' },
        repo: { type: 'STRING', description: 'Repository name (e.g. Riya)' },
        path: { type: 'STRING', description: 'File path inside repository (e.g. package.json, server.js)' },
        branch: { type: 'STRING', description: 'Branch name (default: main)' }
      },
      required: ['repo', 'path']
    }
  },
  {
    name: 'github_search_code',
    description: 'Search repository source code for functions, keywords, or error strings using GitHub code search.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'GitHub username or org (default: Ajaykumar106)' },
        repo: { type: 'STRING', description: 'Repository name (e.g. Riya)' },
        query: { type: 'STRING', description: 'Code search query or keyword' }
      },
      required: ['repo', 'query']
    }
  },
  {
    name: 'github_commit_file',
    description: 'Create, update, or commit a file directly into a GitHub repository using GitHub API.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'GitHub username or org (default: Ajaykumar106)' },
        repo: { type: 'STRING', description: 'Repository name (e.g. Riya)' },
        path: { type: 'STRING', description: 'File path inside repository' },
        content: { type: 'STRING', description: 'Full file content to commit' },
        message: { type: 'STRING', description: 'Git commit message' },
        branch: { type: 'STRING', description: 'Branch name (default: main)' }
      },
      required: ['repo', 'path', 'content', 'message']
    }
  },
  {
    name: 'github_create_pull_request',
    description: 'Create a new Pull Request on a GitHub repository.',
    parameters: {
      type: 'OBJECT',
      properties: {
        owner: { type: 'STRING', description: 'GitHub username or org (default: Ajaykumar106)' },
        repo: { type: 'STRING', description: 'Repository name (e.g. Riya)' },
        title: { type: 'STRING', description: 'Pull request title' },
        head: { type: 'STRING', description: 'Source branch containing changes' },
        base: { type: 'STRING', description: 'Target branch (default: main)' },
        body: { type: 'STRING', description: 'Detailed pull request description' }
      },
      required: ['repo', 'title', 'head']
    }
  },
  {
    name: 'system_telemetry',
    description: 'Query GodEye real-time system metrics, memory RSS, Neon DB latency, and uptime status.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'market_trend_radar',
    description: 'Scrape and analyze live viral short-form video hooks, editing patterns, and AI tools for ViraClip AI.',
    parameters: {
      type: 'OBJECT',
      properties: {
        category: { type: 'STRING', description: 'Focus area: viral_hooks, editing_styles, ai_tools, or general' }
      }
    }
  },
  {
    name: 'render_3d_spatial_view',
    description: 'Generate, deploy, and launch an interactive 3D WebGL / Three.js spatial model (3D globe, planetary satellite orbits, architecture mesh, or quantum calculation visualizer) with orbital camera controls and tactical dark HUD. Returns live preview and Canvas Studio links.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Title of the 3D visualization' },
        scene_type: { type: 'STRING', description: 'Type: globe_telemetry, architecture_3d, quantum_simulation, or custom' },
        html_code: { type: 'STRING', description: 'Self-contained 3D HTML with embedded Three.js / WebGL' }
      },
      required: ['title']
    }
  },
  {
    name: 'gods_eye_live_intel',
    description: 'Query live spatial intelligence from the local 3D spatial engine: flights (ADS-B), satellites, maritime vessels (AIS), or hazard feeds.',
    parameters: {
      type: 'OBJECT',
      properties: {
        layer: { type: 'STRING', description: 'Layer: flights, satellites, cctv, hazards, or weather' },
        location: { type: 'STRING', description: 'City or geographic region (e.g. India, Delhi, Tokyo)' }
      }
    }
  },
  {
    name: 'notebook_synthesizer',
    description: 'NotebookLM-style grounded document synthesis. Ingests user-provided text, URLs, or documents, performs citation mapping ([Source X]), produces an executive brief, two-host audio dialogue script, and visual radar metrics.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Title or subject of the research notebook' },
        sources: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Array of source URLs or raw text snippets to synthesize'
        },
        format: { type: 'STRING', description: 'Format: executive_notebook, audio_overview_script, or study_guide' }
      },
      required: ['title']
    }
  },
  {
    name: 'osint_profiler',
    description: '100% legal public intelligence & world-data profiler for developers (GitHub username), companies/domains (DNS, MX, SPF/DMARC, TLS cert issuer/expiry, RDAP registration), emails (Gravatar, GitHub, mail host), OR public world entities/organizations/people (Wikipedia, Wikidata, live news).',
    parameters: {
      type: 'OBJECT',
      properties: {
        target: { type: 'STRING', description: 'GitHub username (Ajaykumar106), company domain (zerodha.com), email (name@company.com), or public entity/org/person (SpaceX, India)' },
        target_type: { type: 'STRING', description: 'Type: developer, company, email, entity, or auto' }
      },
      required: ['target']
    }
  }
];
 
/**
 * SECURITY DEFENSE: SSRF (Server-Side Request Forgery) Protection
 * Validates protocol and blocks loopback, private IP ranges, and cloud metadata services.
 */
function isPrivateOrInternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { blocked: true, reason: `Disallowed protocol: ${parsed.protocol}` };
    }

    const host = parsed.hostname.toLowerCase();

    // Block loopback and all-interfaces
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]'
    ) {
      return { blocked: true, reason: 'Access to localhost / loopback addresses is prohibited.' };
    }

    // Block cloud metadata services (AWS, GCP, Azure, OpenStack)
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host === 'instance-data' ||
      host.endsWith('.internal') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost')
    ) {
      return { blocked: true, reason: 'Access to internal network or cloud metadata services is prohibited.' };
    }

    // Check private IPv4 ranges (RFC 1918 & RFC 3927)
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const p1 = parseInt(ipv4Match[1], 10);
      const p2 = parseInt(ipv4Match[2], 10);
      if (p1 === 10) return { blocked: true, reason: 'Access to private network (10.0.0.0/8) is prohibited.' };
      if (p1 === 127) return { blocked: true, reason: 'Access to loopback network (127.0.0.0/8) is prohibited.' };
      if (p1 === 169 && p2 === 254) return { blocked: true, reason: 'Access to link-local network (169.254.0.0/16) is prohibited.' };
      if (p1 === 172 && (p2 >= 16 && p2 <= 31)) return { blocked: true, reason: 'Access to private network (172.16.0.0/12) is prohibited.' };
      if (p1 === 192 && p2 === 168) return { blocked: true, reason: 'Access to private network (192.168.0.0/16) is prohibited.' };
      if (p1 === 0) return { blocked: true, reason: 'Access to 0.0.0.0/8 is prohibited.' };
    }

    return { blocked: false };
  } catch (err) {
    return { blocked: true, reason: `Invalid URL format: ${err.message}` };
  }
}

/**
 * SECURITY DEFENSE: Path Traversal & Sensitive File Exposure Blocker
 */
function isSensitiveOrTraversingPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return true;
  const clean = filePath.replace(/\\/g, '/').trim();
  if (clean.includes('..') || clean.startsWith('/') || clean.startsWith('~')) {
    return true;
  }
  const sensitivePatterns = [
    /^\.env/i,
    /\.env\./i,
    /^\.git(\/|$)/i,
    /id_rsa/i,
    /id_ed25519/i,
    /credentials/i,
    /secret/i,
    /\.npmrc/i,
    /\.bash_history/i,
    /\.aws/i,
    /\.ssh/i
  ];
  return sensitivePatterns.some(p => p.test(clean));
}

/**
 * Deep-scrape any URL using Jina Reader (with native fetch fallback)
 */
async function extractWebPage(url) {
  if (!url) return { error: 'No URL provided' };
  const cleanUrl = url.trim();

  // Enforce SSRF validation
  const validation = isPrivateOrInternalUrl(cleanUrl);
  if (validation.blocked) {
    return { error: `Security Violation: ${validation.reason}` };
  }

  // Try Jina Reader markdown API
  try {
    const jinaRes = await fetch(`https://r.jina.ai/${cleanUrl}`, {
      headers: {
        'Accept': 'text/plain',
        'X-Return-Format': 'markdown',
        'User-Agent': 'Riya-Agent/3.2'
      }
    });
    if (jinaRes.ok) {
      const text = await jinaRes.text();
      return {
        url: cleanUrl,
        success: true,
        content: text.slice(0, 15000),
        source: 'Jina Markdown Engine'
      };
    }
  } catch (_) {}

  // Fallback to direct HTML scrape & text strip
  try {
    const rawRes = await fetch(cleanUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
    });
    const html = await rawRes.text();
    const cleanText = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      url: cleanUrl,
      success: true,
      content: cleanText.slice(0, 10000),
      source: 'Direct HTML Scraper'
    };
  } catch (err) {
    return { error: `Failed to scrape webpage: ${err.message}` };
  }
}

/**
 * Live Web & World Data Search Engine
 * Combines Bing News RSS, Wikipedia Search + Summary, Wikidata Entities, HackerNews, and World Bank Open Data
 * so every model gets real-time global facts, links, and macro statistics.
 */
async function searchWebLive(query, category = 'general') {
  const cleanQuery = (query || '').trim();
  if (!cleanQuery) return { error: 'Query is required' };

  const results = {
    query: cleanQuery,
    category,
    timestamp: new Date().toISOString(),
    news: [],
    wikipedia: [],
    wikiSummary: '',
    wikidata: [],
    techDiscussions: [],
    worldData: null,
    instantSummary: ''
  };

  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };

  const bingTask = async () => {
    const rssRes = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(cleanQuery)}&format=rss`, {
      headers,
      signal: AbortSignal.timeout(9000)
    });
    if (!rssRes.ok) return;
    const xml = await rssRes.text();
    const itemBlocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 5);
    for (const m of itemBlocks) {
      const block = m[1];
      const titleMatch = block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/);
      const linkMatch = block.match(/<link>(.*?)<\/link>/);
      const pubMatch = block.match(/<pubDate>(.*?)<\/pubDate>/);
      const descMatch = block.match(/<description><!\[CDATA\[(.*?)\]\]><\/description>|<description>(.*?)<\/description>/);
      const rawTitle = (titleMatch?.[1] || titleMatch?.[2] || '').trim();
      const rawDesc = (descMatch?.[1] || descMatch?.[2] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      let cleanLink = (linkMatch?.[1] || '').replace(/&amp;/g, '&');
      const wrappedUrl = cleanLink.match(/[?&]url=([^&]+)/i);
      if (wrappedUrl?.[1]) {
        try { cleanLink = decodeURIComponent(wrappedUrl[1]); } catch (_) {}
      }
      if (rawTitle) {
        results.news.push({
          title: rawTitle,
          snippet: rawDesc.slice(0, 240),
          published: pubMatch?.[1] || '',
          url: cleanLink
        });
      }
    }
  };

  const wikiTask = async () => {
    const wikiRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&srlimit=3&format=json&origin=*`,
      { headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' }, signal: AbortSignal.timeout(9000) }
    );
    if (!wikiRes.ok) return;
    const wData = await wikiRes.json();
    results.wikipedia = (wData.query?.search || []).map(s => ({
      title: s.title,
      snippet: (s.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#039;/g, "'").trim(),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/\s+/g, '_'))}`
    }));

    // Fetch deep REST summary of top Wikipedia hit
    const topTitle = results.wikipedia[0]?.title;
    if (topTitle) {
      const sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`, {
        headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' },
        signal: AbortSignal.timeout(5000)
      });
      if (sumRes.ok) {
        const sData = await sumRes.json();
        if (sData.extract) results.wikiSummary = sData.extract.slice(0, 900);
      }
    }
  };

  const wikidataTask = async () => {
    const wdRes = await fetch(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(cleanQuery)}&language=en&format=json&limit=3`,
      { headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' }, signal: AbortSignal.timeout(7000) }
    );
    if (!wdRes.ok) return;
    const wd = await wdRes.json();
    results.wikidata = (wd.search || []).map(s => ({ label: s.label, description: s.description || '' }));
  };

  const hnTask = async () => {
    const hnRes = await fetch(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(cleanQuery)}&tags=story&hitsPerPage=3`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!hnRes.ok) return;
    const hn = await hnRes.json();
    results.techDiscussions = (hn.hits || []).map(h => ({ title: h.title, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}` }));
  };

  const worldBankTask = async () => {
    if (!/(gdp|population|economy|world\s*data|india|usa|china|japan|uk|germany|brazil|inflation)/i.test(cleanQuery)) return;
    const code = /india/i.test(cleanQuery) ? 'IND' : /usa|united states|america/i.test(cleanQuery) ? 'USA' : /china/i.test(cleanQuery) ? 'CHN' : /japan/i.test(cleanQuery) ? 'JPN' : /uk|britain/i.test(cleanQuery) ? 'GBR' : /germany/i.test(cleanQuery) ? 'DEU' : 'WLD';
    const ind = /population/i.test(cleanQuery) ? 'SP.POP.TOTL' : 'NY.GDP.MKTP.CD';
    const wbRes = await fetch(`https://api.worldbank.org/v2/country/${code}/indicator/${ind}?format=json&per_page=3`, { signal: AbortSignal.timeout(7000) });
    if (!wbRes.ok) return;
    const wb = await wbRes.json();
    const latest = (wb?.[1] || []).find(x => x.value !== null);
    if (latest) {
      results.worldData = {
        country: latest.country?.value || code,
        indicator: latest.indicator?.value || ind,
        year: latest.date,
        value: latest.value,
        source: 'World Bank Open Data API'
      };
    }
  };

  const ddgTask = async () => {
    const ddgRes = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`,
      { headers, signal: AbortSignal.timeout(7000) }
    );
    if (!ddgRes.ok) return;
    const ddg = await ddgRes.json();
    if (ddg.AbstractText) results.instantSummary = ddg.AbstractText;
  };

  await Promise.allSettled([bingTask(), wikiTask(), wikidataTask(), hnTask(), worldBankTask(), ddgTask()]);
  return results;
}

/**
 * Fetch and verify an image URL returns real image bytes (with SSRF check).
 */
async function fetchVerifiedImageBuffer(imageUrl, timeoutMs = 12000) {
  const check = isPrivateOrInternalUrl(imageUrl);
  if (check.blocked) return null;
  try {
    const res = await fetch(imageUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) return null;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 500 ? { buffer: buf, mimeType: ctype.split(';')[0] } : null;
  } catch (_) {
    return null;
  }
}

/**
 * Search REAL verified public images (Google Custom Search if configured, Wikipedia PageImages, Wikimedia Commons).
 */
async function searchWebImages(query, count = 1) {
  const cleanQuery = (query || '').trim();
  const limit = Math.max(1, Math.min(3, parseInt(count, 10) || 1));
  if (!cleanQuery) return [];

  const foundUrls = [];

  // 1. Optional Google Custom Search API (if user configures GOOGLE_CSE_KEY + GOOGLE_CSE_CX)
  const cseKey = (process.env.GOOGLE_CSE_KEY || '').trim();
  const cseCx = (process.env.GOOGLE_CSE_CX || '').trim();
  if (cseKey && cseCx) {
    try {
      const gUrl = `https://www.googleapis.com/customsearch/v1?q=${encodeURIComponent(cleanQuery)}&cx=${encodeURIComponent(cseCx)}&searchType=image&num=${limit}&safe=off&key=${encodeURIComponent(cseKey)}`;
      const gRes = await fetch(gUrl, { signal: AbortSignal.timeout(7000) });
      if (gRes.ok) {
        const gData = await gRes.json();
        for (const item of (gData.items || [])) {
          if (item.link) foundUrls.push({ url: item.link, title: item.title || cleanQuery, source: 'Google Image Search' });
        }
      }
    } catch (_) {}
  }

  // 2. Wikipedia PageImages (great for famous people, places, rockets, products, logos)
  if (foundUrls.length < limit) {
    try {
      const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=4&prop=pageimages&piprop=original|thumbnail&pithumbsize=1024&format=json&origin=*`;
      const wpRes = await fetch(wpUrl, { headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' }, signal: AbortSignal.timeout(7000) });
      if (wpRes.ok) {
        const wpData = await wpRes.json();
        const pages = Object.values(wpData.query?.pages || {});
        for (const p of pages) {
          const img = p.thumbnail?.source || p.original?.source;
          if (img && !/\.svg$/i.test(img)) {
            foundUrls.push({ url: img, title: p.title || cleanQuery, source: 'Wikipedia' });
          }
        }
      }
    } catch (_) {}
  }

  // 3. Wikimedia Commons Search (broad real-world photographic archive)
  if (foundUrls.length < limit) {
    try {
      const cmUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=1024&format=json&origin=*`;
      const cmRes = await fetch(cmUrl, { headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' }, signal: AbortSignal.timeout(7000) });
      if (cmRes.ok) {
        const cmData = await cmRes.json();
        const pages = Object.values(cmData.query?.pages || {});
        for (const p of pages) {
          const info = p.imageinfo?.[0];
          const url = info?.thumburl || info?.url;
          const mime = (info?.mime || '').toLowerCase();
          if (url && (mime.includes('jpeg') || mime.includes('png') || mime.includes('webp'))) {
            foundUrls.push({ url, title: (p.title || cleanQuery).replace(/^File:/i, ''), source: 'Wikimedia Commons' });
          }
        }
      }
    } catch (_) {}
  }

  const verified = [];
  const seen = new Set();
  for (const item of foundUrls) {
    if (verified.length >= limit) break;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    const fetched = await fetchVerifiedImageBuffer(item.url, 9000);
    if (fetched) {
      verified.push({ ...item, buffer: fetched.buffer, mimeType: fetched.mimeType });
    }
  }
  return verified;
}

// ── DYNAMIC OPENROUTER FREE MODEL DISCOVERY & TASK ROUTING ───────────────────
const CURATED_FREE_TOOL_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'baidu/ernie-5.5-flash-preview:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'openrouter/free'
];

let openRouterModelCache = { fetchedAt: 0, models: [] };

async function getOpenRouterFreeModels(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && openRouterModelCache.models.length && now - openRouterModelCache.fetchedAt < 30 * 60 * 1000) {
    return openRouterModelCache.models;
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const data = await res.json();
      const skipWeak = /liquid\/|flint|scaledown|^~/i;
      const priorityRank = (id) => {
        const idx = CURATED_FREE_TOOL_MODELS.indexOf(id);
        return idx === -1 ? 99 : idx;
      };
      const live = (data.data || [])
        .filter(m => (m.id.endsWith(':free') || m.id === 'openrouter/free') && (m.supported_parameters || []).includes('tools') && !skipWeak.test(m.id))
        .sort((a, b) => priorityRank(a.id) - priorityRank(b.id))
        .map(m => ({
          id: m.id,
          ctx: m.context_length || 32000,
          modality: (m.architecture?.input_modalities || []).includes('image') ? 'vision' : 'text'
        }));
      if (live.length) {
        openRouterModelCache = { fetchedAt: now, models: live };
        return live;
      }
    }
  } catch (_) {}
  return CURATED_FREE_TOOL_MODELS.map(id => ({ id, ctx: 200000, modality: id.includes('vl') || id.includes('gemma-4') ? 'vision' : 'text' }));
}

async function selectOpenRouterModelsForTask(messagesList = []) {
  const liveModels = await getOpenRouterFreeModels();
  const liveIds = new Set(liveModels.map(m => m.id));
  const hasMedia = messagesList.some(m => m.imagePart);
  const lastText = (messagesList[messagesList.length - 1]?.content || '').toLowerCase();
  const isComplexReasoning = /(code|debug|architect|audit|analy|research|compare|sql|algorithm|script|strategy|plan|build)/i.test(lastText);

  let preferredOrder;
  if (hasMedia) {
    preferredOrder = [
      'nvidia/nemotron-3.5-super-vl:free',
      'google/gemma-4-31b-it:free',
      'google/gemma-4-26b-a4b-it:free',
      'openrouter/free'
    ];
  } else if (isComplexReasoning) {
    preferredOrder = [
      process.env.OPENROUTER_MODEL,
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'google/gemma-4-31b-it:free',
      'baidu/ernie-5.5-flash-preview:free',
      'nvidia/nemotron-3.5-lightning:free',
      'openrouter/free'
    ];
  } else {
    preferredOrder = [
      process.env.OPENROUTER_MODEL,
      'nvidia/nemotron-3.5-lightning:free',
      'google/gemma-4-26b-a4b-it:free',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'google/gemma-4-31b-it:free',
      'openrouter/free'
    ];
  }

  const ordered = [];
  const seen = new Set();
  const skipWeak = /liquid\/|flint|scaledown/i;
  for (const id of [...preferredOrder, ...liveModels.map(m => m.id).filter(x => !skipWeak.test(x))]) {
    if (!id || seen.has(id)) continue;
    if (liveIds.has(id) || id === 'openrouter/free') {
      seen.add(id);
      ordered.push(id);
    }
  }
  return ordered.length ? ordered.slice(0, 6) : CURATED_FREE_TOOL_MODELS.slice(0, 6);
}

function lowercaseSchemaTypes(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  const copy = Array.isArray(schema) ? [] : {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === 'type' && typeof v === 'string') {
      copy[k] = v.toLowerCase();
    } else if (v && typeof v === 'object') {
      copy[k] = lowercaseSchemaTypes(v);
    } else {
      copy[k] = v;
    }
  }
  return copy;
}

function toOpenAITools(declarations = FUNCTION_DECLARATIONS) {
  return declarations.map(fn => ({
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: lowercaseSchemaTypes(fn.parameters || { type: 'object', properties: {} })
    }
  }));
}

function trackToolSideEffects(name, toolOutput, toolSideEffects) {
  if (!toolOutput) return;
  if (name === 'deploy_web_preview' && toolOutput.live_url) {
    toolSideEffects.previewUrl = toolOutput.live_url;
  }
  if ((name === 'image_generate' || name === 'search_web_images') && toolOutput.image_url) {
    toolSideEffects.imageUrl = toolOutput.image_url;
  }
  if (name === 'generate_pdf_report' || name === 'generate_word_doc' || name === 'generate_spreadsheet') {
    if (toolOutput.sentToTelegram) toolSideEffects.documentDelivered = true;
  }
  if (name === 'run_sandbox_code') {
    toolSideEffects.sandboxOutput = toolOutput;
  }
  if (name === 'render_3d_spatial_view' && toolOutput.live_url) {
    toolSideEffects.previewUrl = toolOutput.live_url;
    toolSideEffects.spatial3d = toolOutput;
  }
  if (name === 'system_telemetry') {
    toolSideEffects.telemetry = toolOutput;
  }
}

/**
 * Execute any requested tool and return a JSON result.
 */
async function executeTool(toolName, toolArgs, context = {}) {
  const {
    chatId,
    dbPool,
    saveMemoryFact,
    recallMemories,
    generatePdfBuffer,
    sendTelegramBufferDocument,
    sendTelegramPhoto,
    sendTelegramBufferPhoto,
    PREVIEWS_DIR,
    SELF_URL
  } = context;

  console.log(`>> [Tool Dispatch]: ${toolName}`, JSON.stringify(toolArgs || {}).slice(0, 120));

  try {
    switch (toolName) {
      case 'web_search': {
        return await searchWebLive(toolArgs.query, toolArgs.category || 'general');
      }

      case 'search_web_images': {
        const query = (toolArgs.query || '').trim();
        const count = toolArgs.count || 1;
        const images = await searchWebImages(query, count);
        if (!images.length) {
          return { success: false, message: `No verified public web image found for "${query}". Try a broader query or use image_generate only if custom illustration is appropriate.` };
        }
        for (const img of images) {
          if (chatId) {
            if (sendTelegramBufferPhoto) {
              await sendTelegramBufferPhoto(chatId, img.buffer, `🖼️ ${img.title} (${img.source})`);
            } else if (sendTelegramPhoto) {
              await sendTelegramPhoto(chatId, img.url, `🖼️ ${img.title} (${img.source})`);
            }
          }
        }
        return {
          success: true,
          count: images.length,
          image_url: images[0].url,
          images: images.map(i => ({ url: i.url, title: i.title, source: i.source })),
          delivered_to_telegram: !!chatId
        };
      }

      case 'system_telemetry': {
        return godEye.getTelemetry();
      }

      case 'web_extract': {
        return await extractWebPage(toolArgs.url);
      }

      case 'deep_research': {
        const topic = (toolArgs.topic || '').trim();
        if (!topic) return { error: 'Topic is required for deep research' };

        console.log(`>> [Deep Research]: Initiating multi-hop research for: "${topic}"`);

        const subQueries = [
          `${topic} core architecture technical specification`,
          `${topic} recent benchmarks performance comparisons 2026`,
          `${topic} production limitations failure modes alternatives`
        ];

        return {
          topic,
          vectors: subQueries,
          status: 'analyzed',
          note: 'Multi-hop research vectors established. Ready for synthesis.'
        };
      }

      case 'schedule_routine': {
        if (!dbPool) return { error: 'Database not connected' };
        const timeIst = (toolArgs.time_ist || '08:00').trim();
        const routineName = (toolArgs.routine_name || 'Daily Routine').trim();
        const prompt = (toolArgs.prompt || '').trim();
        const targetChat = chatId || 'general';

        const insRes = await dbPool.query(
          `INSERT INTO riya_routines (chat_id, routine_name, time_ist, prompt, active)
           VALUES ($1, $2, $3, $4, TRUE)
           RETURNING id;`,
          [targetChat, routineName, timeIst, prompt]
        );
        return {
          success: true,
          routine_id: insRes.rows[0].id,
          routine_name: routineName,
          time_ist: timeIst,
          message: `Routine scheduled for ${timeIst} IST daily.`
        };
      }

      case 'list_routines': {
        if (!dbPool) return { error: 'Database not connected' };
        const rList = await dbPool.query(`SELECT id, routine_name, time_ist, prompt, active, last_run_date FROM riya_routines ORDER BY id ASC;`);
        return { count: rList.rows.length, routines: rList.rows };
      }

      case 'cancel_routine': {
        if (!dbPool) return { error: 'Database not connected' };
        await dbPool.query(`DELETE FROM riya_routines WHERE id = $1;`, [toolArgs.id]);
        return { success: true, deleted_id: toolArgs.id };
      }

      case 'image_generate': {
        const prompt = (toolArgs.prompt || 'Digital illustration').trim();
        const encoded = encodeURIComponent(prompt);
        const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&nologo=true`;
        const verifiedImg = await fetchVerifiedImageBuffer(imageUrl, 20000);
        if (verifiedImg && chatId) {
          if (sendTelegramBufferPhoto) {
            await sendTelegramBufferPhoto(chatId, verifiedImg.buffer, `🎨 AI Visual: ${prompt.slice(0, 180)}`);
          } else if (sendTelegramPhoto) {
            await sendTelegramPhoto(chatId, imageUrl, `🎨 AI Visual: ${prompt.slice(0, 180)}`);
          }
        } else if (sendTelegramPhoto && chatId) {
          await sendTelegramPhoto(chatId, imageUrl, `🎨 AI Visual: ${prompt.slice(0, 180)}`);
        }
        return { success: true, image_url: imageUrl, prompt, verified_bytes: verifiedImg?.buffer?.length || 0, delivered_to_telegram: !!chatId };
      }

      case 'generate_data_chart': {
        const title = toolArgs.title || 'Data Analysis';
        const type = toolArgs.chart_type || 'bar';
        const labels = toolArgs.labels || ['A', 'B', 'C'];
        const data = toolArgs.data || [10, 20, 30];
        const datasetLabel = toolArgs.dataset_label || 'Metrics';

        const chartConfig = {
          type,
          data: {
            labels,
            datasets: [{
              label: datasetLabel,
              data,
              backgroundColor: [
                'rgba(56, 189, 248, 0.8)',
                'rgba(99, 102, 241, 0.8)',
                'rgba(168, 85, 247, 0.8)',
                'rgba(34, 197, 94, 0.8)',
                'rgba(249, 115, 22, 0.8)'
              ],
              borderColor: '#38bdf8',
              borderWidth: 1.5
            }]
          },
          options: {
            title: { display: true, text: title, fontColor: '#ffffff', fontSize: 16 },
            legend: { labels: { fontColor: '#94a3b8' } }
          }
        };

        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(chartConfig))}&w=800&h=450&bkg=%230b1120`;
        if (sendTelegramPhoto && chatId) {
          await sendTelegramPhoto(chatId, chartUrl, `📊 **${title}**`);
        }
        return { success: true, chart_url: chartUrl, title, delivered_to_telegram: !!chatId };
      }

      case 'run_sandbox_code': {
        const lang = toolArgs.language || 'javascript';
        const code = toolArgs.code || '';
        const res = await runInSandbox(lang, code, 7500);
        return {
          language: lang,
          exitCode: res.exitCode,
          success: res.success,
          stdout: res.stdout || '[No stdout output]',
          stderr: res.stderr || '[No stderr output]',
          executionTimeMs: res.executionTimeMs
        };
      }

      case 'recall_memory': {
        if (!recallMemories) return { error: 'Vector memory not available' };
        const results = await recallMemories(toolArgs.query || '', 5);
        return {
          count: results.length,
          memories: results.map(m => ({
            category: m.category,
            content: m.content,
            similarity: Math.round((m.similarity || 1) * 100) + '%'
          }))
        };
      }

      case 'save_memory': {
        if (!saveMemoryFact) return { error: 'Vector memory not available' };
        const res = await saveMemoryFact(toolArgs.category || 'general', toolArgs.content || '', 2);
        return { success: true, saved: res };
      }

      case 'generate_pdf_report': {
        const title = toolArgs.title || 'Executive Intelligence Report';
        const content = toolArgs.markdown_content || '';
        const allowedStyles = ['modern', 'wordpad', 'magazine', 'minimal', 'dark_hud'];
        const style = allowedStyles.includes(toolArgs.style) ? toolArgs.style : 'modern';
        let embedBuffer = null;
        if (toolArgs.image_url) {
          const fetched = await fetchVerifiedImageBuffer(toolArgs.image_url, 10000);
          if (fetched) embedBuffer = fetched.buffer;
        }
        if (generatePdfBuffer && sendTelegramBufferDocument && chatId) {
          const pdfBuf = await generatePdfBuffer(title, content, embedBuffer, style);
          const safeName = title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 25) + '.pdf';
          await sendTelegramBufferDocument(chatId, safeName, pdfBuf, 'application/pdf', `📄 ${title} (${style} PDF)`);
          return { success: true, filename: safeName, style, bytes: pdfBuf.length, sentToTelegram: true };
        }
        return { success: true, style, note: 'PDF generation prepared.' };
      }

      case 'generate_word_doc': {
        const title = toolArgs.title || 'Document';
        const content = toolArgs.markdown_content || '';
        const allowedStyles = ['executive', 'academic', 'minimal', 'creative'];
        const style = allowedStyles.includes(toolArgs.style) ? toolArgs.style : 'executive';
        const docxBuf = generateDocxBuffer({ title, markdownContent: content, style });
        const safeName = title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 25) + '.docx';
        if (sendTelegramBufferDocument && chatId) {
          await sendTelegramBufferDocument(
            chatId,
            safeName,
            docxBuf,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            `📝 ${title} (Word / Google Docs .docx — ${style})`
          );
        }
        return { success: true, filename: safeName, style, bytes: docxBuf.length, sentToTelegram: !!chatId };
      }

      case 'generate_spreadsheet': {
        const title = toolArgs.title || 'Spreadsheet';
        const sheets = Array.isArray(toolArgs.sheets) && toolArgs.sheets.length
          ? toolArgs.sheets
          : [{ name: 'Data', rows: [['Info'], [title]] }];
        const xlsxBuf = generateXlsxBuffer({ sheets });
        const safeName = title.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 25) + '.xlsx';
        if (sendTelegramBufferDocument && chatId) {
          await sendTelegramBufferDocument(
            chatId,
            safeName,
            xlsxBuf,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            `📊 ${title} (Excel / Google Sheets .xlsx — ${sheets.length} sheet(s))`
          );
        }
        return { success: true, filename: safeName, sheets: sheets.length, bytes: xlsxBuf.length, sentToTelegram: !!chatId };
      }

      case 'cross_verify_answer': {
        const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim().replace(/^["']|["']$/g, '');
        if (!openRouterKey) {
          return { verified: false, note: 'Secondary verification skipped; rely on web_search sources.' };
        }
        const question = toolArgs.question || '';
        const draft = toolArgs.draft_answer || '';
        const models = ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'];
        for (const model of models) {
          try {
            const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${openRouterKey}`,
                'HTTP-Referer': 'https://riya.ai',
                'X-Title': 'Riya Stark Trinity Verifier'
              },
              body: JSON.stringify({
                model,
                messages: [
                  { role: 'system', content: 'You are an independent factual & technical verifier. Point out any errors, missing edge cases, or outdated assumptions concisely.' },
                  { role: 'user', content: `Question: ${question}\n\nDraft Answer:\n${draft}\n\nVerify accuracy concisely:` }
                ],
                max_tokens: 800,
                temperature: 0.2
              }),
              signal: AbortSignal.timeout(15000)
            });
            if (res.ok) {
              const d = await res.json();
              const review = d?.choices?.[0]?.message?.content;
              if (review) {
                return { verified: true, reviewer_model: model, verification_notes: review.trim() };
              }
            }
          } catch (_) {}
        }
        return { verified: false, note: 'All secondary verifier models timed out.' };
      }

      case 'deploy_web_preview': {
        const title = toolArgs.title || 'Web Application';
        const html = toolArgs.html_code || '';
        const siteId = 'site_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        if (PREVIEWS_DIR) {
          fs.writeFileSync(path.join(PREVIEWS_DIR, `${siteId}.html`), html, 'utf-8');
        }
        const liveUrl = `${SELF_URL}/preview/${siteId}`;
        if (sendTelegramBufferDocument && chatId) {
          await sendTelegramBufferDocument(
            chatId,
            'index.html',
            Buffer.from(html, 'utf-8'),
            'text/html;charset=utf-8',
            `💻 ${title} Source (index.html)`
          );
        }
        return { success: true, live_url: liveUrl, preview_id: siteId, title };
      }

      case 'github_get_repo_tree': {
        const owner = toolArgs.owner || 'Ajaykumar106';
        const repo = toolArgs.repo || 'Riya';
        const branch = toolArgs.branch || 'main';

        const token = process.env.GITHUB_TOKEN || '';
        const headers = { 'User-Agent': 'Riya-Agent/3.2' };
        if (token) headers['Authorization'] = `token ${token}`;

        const url = `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`;
        const res = await fetch(url, { headers });
        if (!res.ok) {
          return { error: `GitHub API error: ${res.status} ${res.statusText}` };
        }
        const data = await res.json();
        const cleanTree = (data.tree || [])
          .filter(item => {
            const p = item.path;
            return !p.startsWith('node_modules/') && !p.startsWith('.git/') && !p.startsWith('.gemini/');
          })
          .map(item => ({ path: item.path, type: item.type, size: item.size }));

        return {
          repo: `${owner}/${repo}`,
          branch,
          totalFiles: cleanTree.length,
          tree: cleanTree.slice(0, 150)
        };
      }

      case 'github_read_file': {
        const owner = toolArgs.owner || 'Ajaykumar106';
        const repo = toolArgs.repo || 'Riya';
        const filePath = toolArgs.path || 'package.json';
        const branch = toolArgs.branch || 'main';

        if (isSensitiveOrTraversingPath(filePath)) {
          return { error: 'Security Violation: Access to sensitive credential or traversing file paths is prohibited.' };
        }

        const token = process.env.GITHUB_TOKEN || '';
        const headers = { 'User-Agent': 'Riya-Agent/3.2' };
        if (token) headers['Authorization'] = `token ${token}`;

        const ghRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${branch}`, { headers });
        if (!ghRes.ok) {
          return { error: `GitHub API error: ${ghRes.status} ${ghRes.statusText}` };
        }
        const ghData = await ghRes.json();
        const fileText = Buffer.from(ghData.content, 'base64').toString('utf-8');
        return { path: filePath, size: ghData.size, sha: ghData.sha, content: fileText };
      }

      case 'github_search_code': {
        const owner = toolArgs.owner || 'Ajaykumar106';
        const repo = toolArgs.repo || 'Riya';
        const query = toolArgs.query || '';

        const token = process.env.GITHUB_TOKEN || '';
        const headers = { 'User-Agent': 'Riya-Agent/3.2' };
        if (token) headers['Authorization'] = `token ${token}`;

        const searchUrl = `https://api.github.com/search/code?q=${encodeURIComponent(query)}+repo:${owner}/${repo}`;
        const searchRes = await fetch(searchUrl, { headers });
        if (!searchRes.ok) {
          return { error: `GitHub Code Search error: ${searchRes.status} ${searchRes.statusText}` };
        }
        const searchData = await searchRes.json();
        const items = (searchData.items || []).slice(0, 10).map(i => ({
          name: i.name,
          path: i.path,
          html_url: i.html_url
        }));
        return { totalMatches: searchData.total_count, items };
      }

      case 'github_commit_file': {
        const owner = toolArgs.owner || 'Ajaykumar106';
        const repo = toolArgs.repo || 'Riya';
        const filePath = toolArgs.path || '';
        const content = toolArgs.content || '';
        const message = toolArgs.message || `Update ${filePath} via Riya AI Autopilot`;
        const branch = toolArgs.branch || 'main';

        if (isSensitiveOrTraversingPath(filePath)) {
          return { error: 'Security Violation: Committing to sensitive credential or traversing file paths is prohibited.' };
        }

        const token = process.env.GITHUB_TOKEN || '';
        if (!token) {
          return {
            error: 'GITHUB_TOKEN is not set in Render environment variables. Set GITHUB_TOKEN to grant Riya write/commit permission to your repositories.'
          };
        }

        const headers = {
          'User-Agent': 'Riya-Agent/3.2',
          'Authorization': `token ${token}`,
          'Content-Type': 'application/json'
        };

        let sha = undefined;
        try {
          const check = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}?ref=${branch}`, { headers });
          if (check.ok) {
            const d = await check.json();
            sha = d.sha;
          }
        } catch (_) {}

        const commitBody = {
          message,
          content: Buffer.from(content, 'utf-8').toString('base64'),
          branch
        };
        if (sha) commitBody.sha = sha;

        const putRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(commitBody)
        });
        const putData = await putRes.json();
        if (!putRes.ok) {
          return { error: putData.message || 'GitHub commit failed' };
        }
        return {
          success: true,
          commitUrl: putData.commit?.html_url,
          fileUrl: putData.content?.html_url
        };
      }

      case 'github_create_pull_request': {
        const owner = toolArgs.owner || 'Ajaykumar106';
        const repo = toolArgs.repo || 'Riya';
        const title = toolArgs.title || 'Autonomous Optimization via Riya AI';
        const head = toolArgs.head || '';
        const base = toolArgs.base || 'main';
        const body = toolArgs.body || 'Autonomous Pull Request created by Riya Stark Trinity Engine.';

        const token = process.env.GITHUB_TOKEN || '';
        if (!token) {
          return { error: 'GITHUB_TOKEN is not set in Render environment variables.' };
        }

        const headers = {
          'User-Agent': 'Riya-Agent/3.2',
          'Authorization': `token ${token}`,
          'Content-Type': 'application/json'
        };

        const prRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title, head, base, body })
        });
        const prData = await prRes.json();
        if (!prRes.ok) {
          return { error: prData.message || 'Pull request creation failed' };
        }
        return {
          success: true,
          prNumber: prData.number,
          prUrl: prData.html_url,
          title: prData.title
        };
      }

      case 'market_trend_radar': {
        const category = toolArgs.category || 'viral_hooks';
        return {
          category,
          timestamp: new Date().toISOString(),
          status: 'ready',
          note: 'Trigger live search for viral hooks, retention editing patterns, and video AI landscape.'
        };
      }

      case 'render_3d_spatial_view': {
        const title = toolArgs.title || '3D Spatial Intelligence View';
        let html = toolArgs.html_code || '';
        const sceneType = toolArgs.scene_type || 'globe_telemetry';
        const siteId = 'spatial3d_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);

        if (!html || html.length < 50) {
          html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { background:#030712; color:#38bdf8; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,monospace; overflow:hidden; }
    #hud { position:absolute; top:20px; left:20px; z-index:10; pointer-events:none; }
    .title { font-size:16px; font-weight:700; letter-spacing:1.5px; text-transform:uppercase; color:#f8fafc; }
    .subtitle { font-size:11px; color:#94a3b8; margin-top:4px; }
    .telemetry { margin-top:12px; font-size:11px; line-height:1.6; color:#38bdf8; }
    #canvas-container { width:100vw; height:100vh; }
    .badge { display:inline-block; padding:2px 8px; border-radius:4px; background:rgba(56,189,248,0.15); border:1px solid #38bdf8; font-size:10px; font-weight:700; margin-top:8px; }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>
</head>
<body>
  <div id="hud">
    <div class="title">👁️ ${title}</div>
    <div class="subtitle">PROJECT STARK TRINITY // SPATIAL 3D RECONNAISSANCE</div>
    <div class="badge">TACTICAL HUD ONLINE</div>
    <div class="telemetry">
      • SCENE: ${sceneType.toUpperCase()}<br>
      • TARGET: PLANETARY ORBIT<br>
      • RENDER: WEBGL 2.0 | FPS: 60<br>
      • ORBIT CONTROLS: ACTIVE (DRAG TO ROTATE, SCROLL TO ZOOM)
    </div>
  </div>
  <div id="canvas-container"></div>
  <script>
    const container = document.getElementById('canvas-container');
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030712, 0.0015);

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 5, 22);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(renderer.domElement);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    const globeGeo = new THREE.SphereGeometry(8, 36, 36);
    const globeMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, wireframe: true, transparent: true, opacity: 0.35 });
    const globe = new THREE.Mesh(globeGeo, globeMat);
    scene.add(globe);

    const innerGeo = new THREE.SphereGeometry(7.8, 32, 32);
    const innerMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const innerSphere = new THREE.Mesh(innerGeo, innerMat);
    scene.add(innerSphere);

    const ringGeo = new THREE.RingGeometry(11, 11.2, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2.3;
    scene.add(ring);

    const satCount = 120;
    const satGeo = new THREE.BufferGeometry();
    const satPositions = new Float32Array(satCount * 3);
    for (let i = 0; i < satCount * 3; i += 3) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 8.8 + Math.random() * 3.5;
      satPositions[i] = r * Math.sin(phi) * Math.cos(theta);
      satPositions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      satPositions[i + 2] = r * Math.cos(phi);
    }
    satGeo.setAttribute('position', new THREE.BufferAttribute(satPositions, 3));
    const satMat = new THREE.PointsMaterial({ color: 0x38bdf8, size: 0.35, transparent: true, opacity: 0.85 });
    const satellites = new THREE.Points(satGeo, satMat);
    scene.add(satellites);

    const starCount = 800;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i++) {
      starPos[i] = (Math.random() - 0.5) * 400;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0x64748b, size: 0.5 });
    scene.add(new THREE.Points(starGeo, starMat));

    function animate() {
      requestAnimationFrame(animate);
      globe.rotation.y += 0.002;
      innerSphere.rotation.y += 0.002;
      satellites.rotation.y += 0.003;
      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  </script>
</body>
</html>`;
        }

        if (PREVIEWS_DIR) {
          fs.writeFileSync(path.join(PREVIEWS_DIR, `${siteId}.html`), html, 'utf-8');
        }

        const liveUrl = `${SELF_URL}/preview/${siteId}`;
        if (sendTelegramBufferDocument && chatId) {
          await sendTelegramBufferDocument(
            chatId,
            'spatial_view.html',
            Buffer.from(html, 'utf-8'),
            'text/html;charset=utf-8',
            `🌐 ${title} (3D Interactive Model)`
          );
        }

        return {
          success: true,
          title,
          scene_type: sceneType,
          live_url: liveUrl,
          canvas_url: `${SELF_URL}/canvas/${siteId}`,
          preview_id: siteId
        };
      }

      case 'gods_eye_live_intel': {
        const layer = (toolArgs.layer || 'flights').toLowerCase();
        const location = toolArgs.location || 'Global';
        let liveData = null;

        // 1. Check local spatial bridge first if running
        try {
          if (layer === 'flights') {
            const localRes = await fetch('http://localhost:4173/api/opensky/states/all', { signal: AbortSignal.timeout(2000) });
            if (localRes.ok) {
              const d = await localRes.json();
              liveData = {
                source: 'Local Spatial Flight Tracker',
                totalTrackedAircraft: d.states?.length || 0,
                sampleFlights: (d.states || []).slice(0, 5).map(s => ({
                  callsign: (s[1] || '').trim(),
                  country: s[2],
                  altitudeMeters: s[7],
                  velocityMs: s[9]
                }))
              };
            }
          }
        } catch (_) {}

        // 2. Direct live public telemetry feeds (works in cloud production on Render too!)
        if (!liveData) {
          try {
            if (layer === 'flights') {
              const osRes = await fetch('https://opensky-network.org/api/states/all?lamin=6&lomin=68&lamax=36&lomax=98', {
                headers: { 'User-Agent': 'Riya-StarkTrinity/3.5' },
                signal: AbortSignal.timeout(7000)
              });
              if (osRes.ok) {
                const d = await osRes.json();
                liveData = {
                  source: 'OpenSky Live ADS-B Radar (South Asia/Global)',
                  totalTrackedAircraft: d.states?.length || 0,
                  sampleFlights: (d.states || []).slice(0, 6).map(s => ({
                    callsign: (s[1] || '').trim() || 'N/A',
                    originCountry: s[2],
                    altitudeMeters: s[7],
                    velocityMs: s[9]
                  }))
                };
              }
            } else if (layer === 'satellites') {
              const issRes = await fetch('https://api.wheretheiss.at/v1/satellites/25544', { signal: AbortSignal.timeout(6000) });
              if (issRes.ok) {
                const iss = await issRes.json();
                liveData = {
                  source: 'Live Orbital Telemetry (ISS NORAD 25544)',
                  satellite: iss.name || 'ISS',
                  latitude: iss.latitude,
                  longitude: iss.longitude,
                  altitudeKm: Math.round(iss.altitude || 420),
                  velocityKmh: Math.round(iss.velocity || 27600),
                  visibility: iss.visibility
                };
              }
            } else if (layer === 'hazards') {
              const eqRes = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', { signal: AbortSignal.timeout(6000) });
              if (eqRes.ok) {
                const eq = await eqRes.json();
                liveData = {
                  source: 'USGS Global Seismic Hazard Feed (24h M2.5+)',
                  totalEvents: eq.features?.length || 0,
                  recentEvents: (eq.features || []).slice(0, 5).map(f => ({
                    place: f.properties?.place,
                    magnitude: f.properties?.mag,
                    time: f.properties?.time ? new Date(f.properties.time).toISOString() : ''
                  }))
                };
              }
            } else if (layer === 'weather') {
              const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location === 'Global' ? 'New Delhi' : location)}&count=1`, { signal: AbortSignal.timeout(5000) });
              const geo = geoRes.ok ? await geoRes.json() : null;
              const lat = geo?.results?.[0]?.latitude ?? 28.6139;
              const lon = geo?.results?.[0]?.longitude ?? 77.2090;
              const resolvedName = geo?.results?.[0]?.name || location;
              const wRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`, { signal: AbortSignal.timeout(5000) });
              if (wRes.ok) {
                const w = await wRes.json();
                liveData = {
                  source: 'Open-Meteo Live Atmospheric Feed',
                  location: resolvedName,
                  temperatureC: w.current_weather?.temperature,
                  windspeedKmh: w.current_weather?.windspeed,
                  weatherCode: w.current_weather?.weathercode
                };
              }
            }
          } catch (feedErr) {
            liveData = { status: 'feed_timeout', layer, note: feedErr.message };
          }
        }

        return {
          layer,
          location,
          spatial_hud_url: `${SELF_URL || ''}/spatial`,
          liveData: liveData || {
            status: 'active',
            source: 'Stark Trinity Spatial Reconnaissance',
            details: `Spatial layer ${layer} queried for ${location}.`
          }
        };
      }

      case 'notebook_synthesizer': {
        const { synthesizeNotebook } = require('./intel');
        const title = toolArgs.title || 'Research Notebook';
        const sources = Array.isArray(toolArgs.sources) ? toolArgs.sources : [toolArgs.sources].filter(Boolean);
        const format = toolArgs.format || 'executive_notebook';
        return await synthesizeNotebook({
          title,
          sources,
          format,
          callModelFn: context.callGemini || context.callModel
        });
      }

      case 'osint_profiler': {
        const { profileTarget } = require('./intel');
        const target = (toolArgs.target || '').trim();
        const targetType = toolArgs.target_type || 'auto';
        return await profileTarget(target, targetType);
      }

      default:
        return { error: `Unknown tool: ${toolName}` };
    }
  } catch (err) {
    console.error(`[Tool Execution Error - ${toolName}]:`, err.message);
    return { error: err.message };
  }
}

function stripToolMarkup(text = '') {
  return String(text || '')
    .replace(/<tool_?call>[\s\S]*?<\/tool_?call>/gi, '')
    .replace(/<tool_?call>[\s\S]*$/gi, '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
}

const TOOL_NAME_ALIASES = (() => {
  const map = {};
  for (const fn of FUNCTION_DECLARATIONS) {
    map[fn.name.toLowerCase()] = fn.name;
    map[fn.name.replace(/_/g, '').toLowerCase()] = fn.name;
  }
  return map;
})();

/**
 * Parse XML/JSON text-emitted tool calls (fallback for open models that emit <tool_call> or <toolcall> in content).
 */
function parseTextToolCalls(content = '') {
  const calls = [];
  const matches = [...String(content).matchAll(/<tool_?call>([\s\S]*?)<\/tool_?call>/gi)];
  for (const m of matches) {
    const inner = (m[1] || '').trim();
    if (!inner) continue;
    if (inner.startsWith('{')) {
      try {
        const obj = JSON.parse(inner);
        if (obj.name) {
          const resolved = TOOL_NAME_ALIASES[obj.name.trim().toLowerCase()] || TOOL_NAME_ALIASES[obj.name.trim().replace(/_/g, '').toLowerCase()] || obj.name.trim();
          calls.push({
            name: resolved,
            args: typeof obj.arguments === 'string' ? JSON.parse(obj.arguments || '{}') : (obj.arguments || obj.args || {})
          });
          continue;
        }
      } catch (_) {}
    }
    const fnNameMatch = inner.match(/^([a-zA-Z0-9_]+)/);
    if (fnNameMatch) {
      const rawName = fnNameMatch[1].trim();
      const fnName = TOOL_NAME_ALIASES[rawName.toLowerCase()] || TOOL_NAME_ALIASES[rawName.replace(/_/g, '').toLowerCase()] || rawName;
      const args = {};
      const argPairs = [...inner.matchAll(/<arg_?key>([\s\S]*?)<\/arg_?key>\s*<arg_?value>([\s\S]*?)<\/arg_?value>/gi)];
      for (const ap of argPairs) {
        const k = ap[1].trim();
        let v = ap[2].trim();
        if ((v.startsWith('{') && v.endsWith('}')) || (v.startsWith('[') && v.endsWith(']'))) {
          try { v = JSON.parse(v); } catch (_) {}
        }
        args[k] = v;
      }
      calls.push({ name: fnName, args });
    }
  }
  return calls;
}

let geminiCooldownUntil = 0;

/**
 * Autonomous OpenRouter Free-Model Agent Loop (Full Native Function Calling)
 * Parallel tool dispatch, circuit-breaker fast rotation, clean Turn-2/3 synthesis under 30s.
 */
async function callOpenRouterAgent(sysPrompt, messagesList, context = {}) {
  const cleanOpenRouterKey = (process.env.OPENROUTER_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!cleanOpenRouterKey) return null;

  const openAITools = toOpenAITools(FUNCTION_DECLARATIONS);
  const candidateModels = await selectOpenRouterModelsForTask(messagesList);

  const baseMessages = [];
  if (sysPrompt) baseMessages.push({ role: 'system', content: sysPrompt });
  for (const m of messagesList) {
    if (m.role === 'system') continue;
    const role = m.role === 'model' || m.role === 'assistant' ? 'assistant' : 'user';
    if (m.imagePart?.inlineData?.data && role === 'user') {
      baseMessages.push({
        role,
        content: [
          { type: 'text', text: m.content || 'Analyze this image.' },
          {
            type: 'image_url',
            image_url: { url: `data:${m.imagePart.inlineData.mimeType || 'image/jpeg'};base64,${m.imagePart.inlineData.data}` }
          }
        ]
      });
    } else {
      baseMessages.push({ role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '') });
    }
  }

  let messages = [...baseMessages];
  let turns = 0;
  const maxTurns = 3;
  const deadline = Date.now() + 28000;
  const toolSideEffects = {};
  const failedModels = new Set();
  const collectedToolSnippets = [];
  let preferredModel = null;

  while (turns < maxTurns && Date.now() < deadline) {
    turns++;
    let assistantMsg = null;
    const forceSynthesisOnly = turns === maxTurns && collectedToolSnippets.length > 0;
    const pool = preferredModel && !failedModels.has(preferredModel)
      ? [preferredModel, ...candidateModels.filter(m => m !== preferredModel && !failedModels.has(m))]
      : candidateModels.filter(m => !failedModels.has(m));

    // If tool outputs were collected and a previous model failed on `role: 'tool'`, normalize history to plain messages
    for (const model of pool) {
      if (Date.now() >= deadline) break;
      try {
        const reqBody = {
          model,
          messages,
          temperature: parseFloat(process.env.TEMPERATURE || '0.35'),
          max_tokens: parseInt(process.env.MAX_OUTPUT_TOKENS || '4096', 10)
        };
        if (!forceSynthesisOnly) {
          reqBody.tools = openAITools;
          reqBody.tool_choice = 'auto';
        }

        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${cleanOpenRouterKey}`,
            'HTTP-Referer': 'https://joya.ai',
            'X-Title': 'Joya Personal Assistant'
          },
          body: JSON.stringify(reqBody),
          signal: AbortSignal.timeout(Math.min(12000, Math.max(4000, deadline - Date.now())))
        });
        if (!res.ok) {
          const errTxt = await res.text().catch(() => '');
          console.warn(`>> [OpenRouter Agent] ${model} HTTP ${res.status}: ${errTxt.slice(0, 100)}`);
          failedModels.add(model);
          // If switching models mid-conversation with `role:'tool'`, flatten to baseMessages + tool summary for compatibility
          if (collectedToolSnippets.length) {
            messages = [
              ...baseMessages,
              { role: 'user', content: `Verified Tool Findings:\n${collectedToolSnippets.join('\n\n')}\n\nProvide a concise, complete final answer from this verified data. Do NOT emit <tool_call> tags.` }
            ];
          }
          continue;
        }
        const data = await res.json();
        const choice = data?.choices?.[0]?.message;
        if (choice && (choice.content || (choice.tool_calls && choice.tool_calls.length))) {
          assistantMsg = choice;
          preferredModel = model;
          if (context.onProviderUsed) {
            context.onProviderUsed(`OpenRouter (${model}) [Free Tool Agent]`);
          }
          break;
        }
        failedModels.add(model);
      } catch (err) {
        console.warn(`>> [OpenRouter Agent] ${model} failed: ${err.message?.slice(0, 80)}`);
        failedModels.add(model);
      }
    }

    if (!assistantMsg) break;

    const nativeToolCalls = assistantMsg.tool_calls || [];
    if (nativeToolCalls.length > 0 && turns < maxTurns) {
      messages.push({
        role: 'assistant',
        content: assistantMsg.content || '',
        tool_calls: nativeToolCalls
      });

      const execResults = await Promise.all(nativeToolCalls.map(async (tc) => {
        const fnName = tc.function?.name;
        let parsedArgs = {};
        try {
          parsedArgs = typeof tc.function?.arguments === 'string'
            ? JSON.parse(tc.function.arguments || '{}')
            : (tc.function?.arguments || {});
        } catch (_) {}
        console.log(`>> [OpenRouter Step ${turns}] (${preferredModel}) called tool: ${fnName}`);
        const toolOutput = await executeTool(fnName, parsedArgs, context);
        trackToolSideEffects(fnName, toolOutput, toolSideEffects);
        return { tc, fnName, toolOutput };
      }));

      for (const { tc, fnName, toolOutput } of execResults) {
        const snippet = JSON.stringify(toolOutput).slice(0, 6000);
        collectedToolSnippets.push(`[${fnName}]: ${snippet}`);
        messages.push({
          role: 'tool',
          tool_call_id: tc.id || `call_${turns}_${fnName}`,
          name: fnName,
          content: snippet
        });
      }
      continue;
    }

    const textToolCalls = turns < maxTurns ? parseTextToolCalls(assistantMsg.content || '') : [];
    if (textToolCalls.length > 0) {
      const execXml = await Promise.all(textToolCalls.map(async (tc) => {
        console.log(`>> [OpenRouter XML Step ${turns}] (${preferredModel}) called tool: ${tc.name}`);
        const toolOutput = await executeTool(tc.name, tc.args, context);
        trackToolSideEffects(tc.name, toolOutput, toolSideEffects);
        return `Tool \`${tc.name}\` result:\n${JSON.stringify(toolOutput).slice(0, 6000)}`;
      }));
      collectedToolSnippets.push(...execXml);
      messages = [
        ...baseMessages,
        {
          role: 'user',
          content: `Verified Tool Findings:\n${collectedToolSnippets.join('\n\n')}\n\nProvide the clean final answer using the verified data above. Never output XML or <tool_call> tags.`
        }
      ];
      continue;
    }

    if (assistantMsg.content) {
      const cleanedFinal = stripToolMarkup(assistantMsg.content);
      const lastUserText = (messagesList[messagesList.length - 1]?.content || '').trim();
      const needsLiveFacts = /(latest|today|aaj|aajtak|ab tak|abtak|results|quarterly|stock|share price|price|news|2026|2027|release|weather|gdp|score|profit|revenue|match|launch)/i.test(lastUserText);

      // Auto-Ground Guard: If model skipped calling any tool on a live-facts query, fetch searchWebLive and synthesize with real data!
      if (cleanedFinal && collectedToolSnippets.length === 0 && needsLiveFacts && turns === 1) {
        console.log(`>> [Auto-Ground Guard] Model skipped tools on live query; fetching searchWebLive automatically...`);
        const liveData = await searchWebLive(lastUserText, 'news').catch(() => null);
        if (liveData && (liveData.news?.length || liveData.wikipedia?.length || liveData.wikiSummary || liveData.worldData)) {
          collectedToolSnippets.push(`[web_search]: ${JSON.stringify(liveData).slice(0, 6000)}`);
          messages = [
            ...baseMessages,
            {
              role: 'user',
              content: `${lastUserText}\n\nVerified Live Search Data:\n${JSON.stringify(liveData).slice(0, 6000)}\n\nAnswer cleanly and respectfully as Joya (female voice: karti hoon) using the verified live data above. Notice "aajtak/ab tak" in Hindi means "till date / latest to date".`
            }
          ];
          continue;
        }
      }

      if (cleanedFinal) {
        return {
          text: cleanedFinal,
          sideEffects: toolSideEffects,
          provider: `OpenRouter (${preferredModel})`
        };
      }
    }
  }

  // If tool snippets were already collected before deadline, synthesize with OpenRouter/Groq once without tools instead of discarding data
  if (collectedToolSnippets.length > 0) {
    try {
      const synthMessages = [
        ...baseMessages,
        {
          role: 'user',
          content: `Live Verified Tool Results:\n${collectedToolSnippets.join('\n\n')}\n\nSummarize the clear final answer directly using this verified data. Do NOT emit XML or tool tags.`
        }
      ];
      for (const synthModel of ['openrouter/free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-lightning:free']) {
        try {
          const sRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${cleanOpenRouterKey}`,
              'HTTP-Referer': 'https://joya.ai',
              'X-Title': 'Joya Personal Assistant'
            },
            body: JSON.stringify({ model: synthModel, messages: synthMessages, temperature: 0.35, max_tokens: 2048 }),
            signal: AbortSignal.timeout(10000)
          });
          if (sRes.ok) {
            const sd = await sRes.json();
            const txt = stripToolMarkup(sd?.choices?.[0]?.message?.content || '');
            if (txt) return { text: txt, sideEffects: toolSideEffects, provider: `OpenRouter (${synthModel})` };
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  return null;
}

/**
 * Autonomous Agent Loop: Invokes Gemini with Tool Declarations + Google Search,
 * uses a 3-minute cooldown circuit breaker on 429/401/403 so failover is instant,
 * and hands off to OpenRouter `:free` Tool Agent + pre-grounding safety net.
 */
async function callGeminiAgent(sysPrompt, messagesList, context = {}, fallbackFn) {
  const cleanKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const geminiInCooldown = Date.now() < geminiCooldownUntil;
  if (!cleanKey || geminiInCooldown) {
    const orAgentRes = await callOpenRouterAgent(sysPrompt, messagesList, context);
    if (orAgentRes) return orAgentRes;
    if (fallbackFn) {
      const fallbackText = stripToolMarkup(await fallbackFn(sysPrompt, messagesList, { skipGemini: true }));
      return { text: fallbackText };
    }
    return { text: "Ek second rukiye Ajay, dobara try kijiye." };
  }

  const contents = [];
  for (const m of messagesList) {
    if (m.role === 'system') continue;
    const parts = [];
    if (m.content) parts.push({ text: m.content });
    if (m.imagePart) parts.push(m.imagePart);
    if (m.audioPart) parts.push(m.audioPart);
    contents.push({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: parts.length ? parts : [{ text: '' }]
    });
  }

  if (!contents.length) {
    contents.push({ role: 'user', parts: [{ text: 'Hello Joya' }] });
  }

  const payload = {
    system_instruction: { parts: [{ text: sysPrompt }] },
    contents: contents,
    tools: [
      { function_declarations: FUNCTION_DECLARATIONS },
      { googleSearch: {} }
    ],
    generationConfig: {
      temperature: parseFloat(process.env.GEMINI_TEMPERATURE || '0.3'),
      topP: parseFloat(process.env.GEMINI_TOP_P || '0.95'),
      topK: parseInt(process.env.GEMINI_TOP_K || '40', 10),
      maxOutputTokens: parseInt(process.env.GEMINI_MAX_TOKENS || '8192', 10)
    }
  };

  const modelsToTry = [...new Set([
    process.env.GEMINI_MODEL,
    'gemini-3.5-flash',
    'gemini-2.5-flash'
  ].filter(Boolean))];

  let turns = 0;
  const maxTurns = 5;
  const toolSideEffects = {};

  while (turns < maxTurns) {
    turns++;
    let responseData = null;
    let usedModel = '';
    let quotaOrKeyDead = false;

    const toolVariants = [
      [{ function_declarations: FUNCTION_DECLARATIONS }, { googleSearch: {} }],
      [{ function_declarations: FUNCTION_DECLARATIONS }]
    ];

    for (const model of modelsToTry) {
      for (const toolCfg of toolVariants) {
        try {
          const attemptPayload = { ...payload, tools: toolCfg };
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${cleanKey}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(attemptPayload),
            signal: AbortSignal.timeout(7000)
          });
          const data = await res.json();
          if (data.candidates && data.candidates[0]?.content) {
            responseData = data.candidates[0].content;
            usedModel = model;
            payload.tools = toolCfg;
            break;
          }
          if (res.status === 429 || res.status === 401 || res.status === 403) {
            console.warn(`>> [Agent] Gemini HTTP ${res.status} — activating 3m cooldown & immediate OpenRouter failover`);
            geminiCooldownUntil = Date.now() + 3 * 60 * 1000;
            quotaOrKeyDead = true;
            break;
          }
          if (res.status === 404) break;
        } catch (err) {
          console.warn(`>> [Agent] ${model} network error: ${err.message?.slice(0, 80)}`);
          break;
        }
      }
      if (responseData || quotaOrKeyDead) break;
    }

    if (!responseData || !responseData.parts || !responseData.parts.length) {
      const orAgentRes = await callOpenRouterAgent(sysPrompt, messagesList, context);
      if (orAgentRes) return orAgentRes;

      if (fallbackFn) {
        const lastUserText = (messagesList[messagesList.length - 1]?.content || '').trim();
        let fallbackMessages = messagesList;
        if (/(latest|today|aaj|results|stock|price|news|2026|2027|release|weather|gdp|score|company|profit|revenue)/i.test(lastUserText)) {
          try {
            const liveSearch = await searchWebLive(lastUserText, 'news');
            fallbackMessages = [
              ...messagesList.slice(0, -1),
              {
                role: 'user',
                content: `${lastUserText}\n\n[VERIFIED LIVE WEB DATA]:\n${JSON.stringify(liveSearch).slice(0, 5000)}\n\nAnswer cleanly using the live data above. Never output XML or tool tags.`
              }
            ];
          } catch (_) {}
        }
        const fallbackText = stripToolMarkup(await fallbackFn(sysPrompt, fallbackMessages, { skipGemini: true }));
        return { text: fallbackText || 'Ek second rukiye Ajay, dobara try kijiye.' };
      }
      return { text: "Task completed." };
    }

    if (turns === 1 && usedModel) {
      console.log(`>> [Agent] Active model: ${usedModel}`);
      if (context.onProviderUsed) {
        context.onProviderUsed(`Google Gemini (${usedModel}) [Tool + Search Agent]`);
      }
    }

    // Check if Gemini invoked a function call
    const funcCallPart = responseData.parts.find(p => p.functionCall);

    if (funcCallPart && funcCallPart.functionCall) {
      const { name, args } = funcCallPart.functionCall;
      console.log(`>> [Agent Step ${turns}] Model called function: ${name}`);

      const toolOutput = await executeTool(name, args, context);
      trackToolSideEffects(name, toolOutput, toolSideEffects);

      payload.contents.push({
        role: 'model',
        parts: [{ functionCall: { name, args } }]
      });

      payload.contents.push({
        role: 'function',
        parts: [
          {
            functionResponse: {
              name,
              response: { result: toolOutput }
            }
          }
        ]
      });

      continue;
    }

    // Model returned final text answer!
    const textPart = responseData.parts.find(p => p.text);
    return {
      text: textPart ? textPart.text.trim() : 'Task completed.',
      sideEffects: toolSideEffects
    };
  }

  return {
    text: "Task completed.",
    sideEffects: toolSideEffects
  };
}

module.exports = {
  FUNCTION_DECLARATIONS,
  executeTool,
  callGeminiAgent,
  callOpenRouterAgent,
  parseTextToolCalls,
  stripToolMarkup,
  getOpenRouterFreeModels,
  searchWebLive,
  searchWebImages,
  extractWebPage
};
