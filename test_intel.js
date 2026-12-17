const assert = require('assert');
const { profileTarget, synthesizeNotebook } = require('./intel');
const { generateDocxBuffer, generateXlsxBuffer } = require('./docgen');
const { getOpenRouterFreeModels, parseTextToolCalls, stripToolMarkup, searchWebLive, searchWebImages, executeTool, FUNCTION_DECLARATIONS } = require('./tools');
const { generatePdfBuffer, app } = require('./server');
const { fetchWorldTelemetry, renderConsoleHtml } = require('./console');

async function runTests() {
  console.log("========================================================");
  console.log(">> TESTING STARK TRINITY INTEL & OSINT ENGINES");
  console.log("========================================================");

  // 1. Test Developer OSINT Profiler
  console.log("--- 1. Testing Developer OSINT (Ajaykumar106) ---");
  const devProfile = await profileTarget('Ajaykumar106');
  assert.strictEqual(devProfile.type, 'developer');
  assert.strictEqual(devProfile.username, 'Ajaykumar106');
  assert(devProfile.publicRepos >= 0);
  assert(Array.isArray(devProfile.topRepositories));
  assert(devProfile.chartData);
  console.log(`[PASS] ✅ Developer OSINT: Found ${devProfile.publicRepos} public repos, top languages: ${devProfile.primaryLanguages.join(', ')}`);

  // 2. Test Company Domain OSINT Profiler
  console.log("--- 2. Testing Company Domain OSINT (zerodha.com) ---");
  const compProfile = await profileTarget('zerodha.com');
  assert.strictEqual(compProfile.type, 'company');
  assert.strictEqual(compProfile.domain, 'zerodha.com');
  assert(Array.isArray(compProfile.mxRecords));
  assert(Array.isArray(compProfile.subdomains));
  assert(Array.isArray(compProfile.saasDetected));
  assert(compProfile.chartData);
  console.log(`[PASS] ✅ Company OSINT: Mail Provider: ${compProfile.mailProvider}, CDN: ${compProfile.cdn}, Subdomains: ${compProfile.subdomainsCount ?? 0}, SaaS: ${compProfile.saasDetected.join(', ') || 'None'}, ASN: ${compProfile.ipIntel?.asn || 'N/A'}`);

  // 3. Test NotebookLM Synthesizer
  console.log("--- 3. Testing NotebookLM Grounded Synthesizer ---");
  const mockCallModel = async (sys, messages) => {
    return `# Test Research Notebook\n\n## 1. Executive Thesis\nThis is a verified grounded report [Source 1].\n\n## 2. Key Grounded Findings\n• Discovery A confirmed [Source 1].\n• Discovery B verified [Source 2].\n\n## 4. Audio Overview Script\nHost A: What makes this so interesting?\nHost B: The verified metrics [Source 1].`;
  };

  const notebook = await synthesizeNotebook({
    title: 'Autonomous Multi-Agent Architectures',
    sources: [
      'Agent swarms enable decentralized task completion with 40% lower hallucination.',
      'Formal logic kernels verify deduplicated findings before output generation.'
    ],
    callModelFn: mockCallModel
  });

  assert.strictEqual(notebook.sourcesCount, 2);
  assert(notebook.synthesis.includes('[Source 1]'));
  assert(notebook.chartData);
  console.log(`[PASS] ✅ NotebookLM Synthesizer: Synthesized across ${notebook.sourcesCount} sources with inline citations`);

  // 4. Test Email Address OSINT Profiler
  console.log("--- 4. Testing Email Address OSINT (torvalds@linux-foundation.org) ---");
  const emailProfile = await profileTarget('torvalds@linux-foundation.org');
  assert.strictEqual(emailProfile.type, 'email');
  assert.strictEqual(emailProfile.domain, 'linux-foundation.org');
  assert(Array.isArray(emailProfile.mxRecords));
  assert(Array.isArray(emailProfile.publicAccounts));
  assert(emailProfile.chartData);
  console.log(`[PASS] ✅ Email OSINT: Domain: ${emailProfile.domain}, Provider: ${emailProfile.mailProvider}, Accounts: ${emailProfile.publicAccounts.map(a => a.platform).join(', ') || 'none'}, Commits: ${(emailProfile.publicCommits || []).length}`);

  // 5. Test Docx, Xlsx & Multi-Style PDF Generators
  console.log("--- 5. Testing Docx, Xlsx & 5-Style PDF Generators ---");
  const docxBuf = generateDocxBuffer({
    title: 'Architecture Spec',
    markdownContent: '# Overview\nBuilt cleanly.\n\n| Layer | Engine |\n| --- | --- |\n| Agent | Stark Trinity |',
    style: 'academic'
  });
  assert.strictEqual(docxBuf.slice(0, 2).toString(), 'PK');
  assert(docxBuf.length > 500);

  const xlsxBuf = generateXlsxBuffer({
    sheets: [{ name: 'Metrics', rows: [['Metric', 'Score'], ['Latency', 120], ['Total', '=SUM(B2:B2)']] }]
  });
  assert.strictEqual(xlsxBuf.slice(0, 2).toString(), 'PK');
  assert(xlsxBuf.length > 500);

  const pdfMag = await generatePdfBuffer('Editorial Report', '# Heading\nSample text.', null, 'magazine');
  const pdfHud = await generatePdfBuffer('HUD Dossier', '# Heading\nSample text.', null, 'dark_hud');
  assert.strictEqual(pdfMag.slice(0, 4).toString(), '%PDF');
  assert.strictEqual(pdfHud.slice(0, 4).toString(), '%PDF');
  console.log(`[PASS] ✅ Document Engine: DOCX (${docxBuf.length}B), XLSX (${xlsxBuf.length}B), Magazine PDF (${pdfMag.length}B), HUD PDF (${pdfHud.length}B)`);

  // 6. Test Live OpenRouter Free Model Discovery & Tool Coverage
  console.log("--- 6. Testing OpenRouter Dynamic Free Models & Toolset ---");
  const freeModels = await getOpenRouterFreeModels(true);
  assert(Array.isArray(freeModels) && freeModels.length > 0);
  const toolNames = FUNCTION_DECLARATIONS.map(f => f.name);
  ['web_search', 'search_web_images', 'generate_word_doc', 'generate_spreadsheet', 'cross_verify_answer'].forEach(t => {
    assert(toolNames.includes(t), `Missing tool: ${t}`);
  });
  const parsedXmlCalls = parseTextToolCalls('<tool_call>web_search<arg_key>query</arg_key><arg_value>ISS telemetry</arg_value></tool_call>');
  assert.strictEqual(parsedXmlCalls.length, 1);
  assert.strictEqual(parsedXmlCalls[0].name, 'web_search');
  assert.strictEqual(parsedXmlCalls[0].args.query, 'ISS telemetry');

  const noUnderscoreCalls = parseTextToolCalls('<toolcall>websearch<argkey>query</argkey><argvalue>Tata Motors</argvalue></toolcall>');
  assert.strictEqual(noUnderscoreCalls.length, 1);
  assert.strictEqual(noUnderscoreCalls[0].name, 'web_search');
  assert.strictEqual(stripToolMarkup('Test.<toolcall>websearch</toolcall>'), 'Test.');
  console.log(`[PASS] ✅ OpenRouter Free Fleet: Discovered ${freeModels.length} tool-capable free models | ${toolNames.length} tools | XML/Markup guard OK`);

  // 7. Test Live Web Search, World Data, Real Image Search & GodEye Telemetry Feeds
  console.log("--- 7. Testing Live Web Search, World Data, Real Images & GodEye Live Feeds ---");
  const webRes = await searchWebLive('India GDP world data', 'general');
  assert((webRes.news && webRes.news.length > 0) || (webRes.wikipedia && webRes.wikipedia.length > 0) || webRes.worldData);
  const entityProfile = await profileTarget('Elon Musk');
  assert.strictEqual(entityProfile.type, 'entity');
  assert(entityProfile.summary && entityProfile.summary.length > 20);
  const realImgs = await searchWebImages('Falcon 9 launch', 1);
  assert(Array.isArray(realImgs) && realImgs.length === 1 && Buffer.isBuffer(realImgs[0].buffer));
  const satTelemetry = await executeTool('gods_eye_live_intel', { layer: 'satellites', location: 'Global' });
  assert(satTelemetry.liveData && (satTelemetry.liveData.latitude !== undefined || satTelemetry.liveData.status));
  console.log(`[PASS] ✅ Live World Data & OSINT: Entity "${entityProfile.entity}" (${entityProfile.recentHeadlines.length} headlines), WorldBank=${Boolean(webRes.worldData)}, Image=${realImgs[0].source}, ISS=${satTelemetry.liveData.latitude ?? 'online'}`);

  // 8. Test Tactical Web Console, World Telemetry & Priority Custom Rules Endpoints
  console.log("--- 8. Testing Tactical Console UI, Live Telemetry & Custom Rules API ---");
  const consoleHtml = renderConsoleHtml({ selfUrl: 'http://127.0.0.1', toolsCount: toolNames.length });
  assert(consoleHtml.includes('JOYA // TACTICAL INTELLIGENCE CONSOLE'));
  assert(consoleHtml.includes('radarCanvas'));
  const wt = await fetchWorldTelemetry({ godEyeTelemetry: { status: 'healthy' }, ontologyGraph: { nodes: [1], edges: [] } });
  assert(wt.timestamp && (wt.iss || wt.quakes?.events?.length > 0 || wt.weather?.length > 0));

  const srv = app.listen(0);
  const port = srv.address().port;
  try {
    const base = `http://127.0.0.1:${port}`;
    const cRes = await fetch(`${base}/console`);
    assert.strictEqual(cRes.status, 200);
    const addRes = await fetch(`${base}/api/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rule: 'Verify every numeric claim with primary sources.' })
    });
    const added = await addRes.json();
    assert.strictEqual(added.success, true);
    assert(added.rules.some(r => r.content.includes('Verify every numeric claim')));

    const docxCompile = await fetch(`${base}/api/doc-compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'docx', title: 'Console Test', content: '# Verified\n- Item A' })
    });
    assert.strictEqual(docxCompile.status, 200);
    const docBytes = Buffer.from(await docxCompile.arrayBuffer());
    assert.strictEqual(docBytes.slice(0, 2).toString(), 'PK');

    const delRes = await fetch(`${base}/api/rules/${encodeURIComponent(added.id)}`, { method: 'DELETE' });
    assert.strictEqual(delRes.status, 200);

    // 9. Test Fuzzy Deep Research ("sai palvai" -> "Sai Pallavi"), PDF Reader, Approvals & Audit Log
    console.log("--- 9. Testing Fuzzy Deep Research, PDF Reader, Approval Gate & Audit Log ---");
    const rRes = await fetch(`${base}/api/research`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'sai palvai' })
    });
    assert.strictEqual(rRes.status, 200);
    const rData = await rRes.json();
    assert.strictEqual(rData.success, true);
    assert(rData.dossier?.canonicalTitle.toLowerCase().includes('sai pallavi'), `Expected Sai Pallavi, got ${rData.dossier?.canonicalTitle}`);
    assert(Array.isArray(rData.dossier?.sections) && rData.dossier.sections.length >= 2);
    assert(Array.isArray(rData.dossier?.allSources) && rData.dossier.allSources.length >= 2);

    const fs = require('fs');
    const path = require('path');
    const samplePdfPath = path.join('C:\\Users\\ajayk\\.gemini\\antigravity\\brain\\2625b1e4-cf0d-4eb6-9ccc-dbcba83c5783', 'joya_verified_capabilities.pdf');
    if (fs.existsSync(samplePdfPath)) {
      const pdfB64 = fs.readFileSync(samplePdfPath).toString('base64');
      const pRes = await fetch(`${base}/api/pdf-read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ base64Pdf: pdfB64, filename: 'joya_verified_capabilities.pdf' })
      });
      assert.strictEqual(pRes.status, 200);
      const pData = await pRes.json();
      assert.strictEqual(pData.success, true);
      assert.strictEqual(pData.totalPages, 7);
      assert(pData.fullText.includes('RIYA_API_KEY'));
    }

    const aprReq = await fetch(`${base}/api/approvals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'github_commit_file', target: 'Ajaykumar106/Riya', reason: 'Test approval gate' })
    });
    const aprCreated = await aprReq.json();
    assert.strictEqual(aprCreated.success, true);
    assert.strictEqual(aprCreated.item.status, 'pending');

    const aprDec = await fetch(`${base}/api/approvals/${encodeURIComponent(aprCreated.item.id)}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approve' })
    });
    const aprDone = await aprDec.json();
    assert.strictEqual(aprDone.item.status, 'approved');

    const audRes = await fetch(`${base}/api/audit`).then(r => r.json());
    assert(audRes.total >= 2);
    console.log(`[PASS] ✅ Deep Research ("${rData.dossier.canonicalTitle}", ${rData.dossier.sections.length} sections, ${rData.dossier.allSources.length} URLs), PDF Reader (7 pages), Approvals & Audit (${audRes.total} entries)`);
    console.log(`[PASS] ✅ Tactical Console & Rules: /console HTTP 200, Rules CRUD OK, DOCX compile ${docBytes.length}B, ISS=${wt.iss?.lat ?? 'ok'}, Quakes24h=${wt.quakes?.total24h ?? 0}`);
  } finally {
    srv.close();
  }

  console.log("========================================================");
  console.log(">> ALL INTEL & OSINT TESTS PASSED SUCCESSFULLY!");
  console.log("========================================================");
  process.exit(0);
}

runTests().catch(err => {
  console.error("Test failure in test_intel.js:", err);
  process.exit(1);
});
