import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = (process.env.CEOBE_TEST_URL || 'http://127.0.0.1:5173').replace(/\/$/, '') + '/';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(base + 'memory.html?group=gq', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-block');
  const memory = await page.evaluate(() => ({
    title: document.title,
    groups: [...document.querySelectorAll('[data-memory-group]')].map(node => node.textContent),
    blocks: [...document.querySelectorAll('.ceobe-memory-block h3')].map(node => node.textContent),
    items: document.querySelectorAll('.ceobe-memory-block li').length,
    mainlines: document.querySelectorAll('[data-memory-mainline]').length,
    status: document.querySelector('[data-memory-status]')?.textContent,
    active: document.querySelector('[data-ceobe-memory-row]')?.getAttribute('aria-current'),
  }));
  assert.equal(memory.title, '记忆');
  assert.deepEqual(memory.groups, ['全局', '国庆组', '01–10 组', '早期账号', 'LM 组']);
  assert.deepEqual(memory.blocks, ['我是谁', '在手的事', '等着的事', '近期变化']);
  assert.ok(memory.items > 0, '记忆库应有条目');
  assert.equal(memory.mainlines, 5, 'gq 应显示 5 条主线');
  assert.match(memory.status, /10 个会话/);
  assert.match(memory.status, /截至 2026-10-13/);
  assert.equal(memory.active, 'page', '侧栏记忆入口应标记当前页');
  assert.equal(await page.locator('[data-memory-layer-nav] button').count(), 4, '组视图应有层级导航');
  await page.locator('[data-memory-layer-target="memory-layer-mainlines"]').click();
  assert.equal(await page.locator('#memory-layer-mainlines').count(), 1);

  await page.locator('[data-memory-group="g1"]').click();
  await page.waitForFunction(() => document.querySelector('[data-memory-status]')?.textContent.includes('10 个会话'));
  assert.match(await page.evaluate(() => location.search), /group=g1/);
  await page.locator('[data-memory-group="global"]').click();
  await page.waitForSelector('.ceobe-memory-global-stats');

  await page.goto(base + 'memory.html?group=g1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-block');
  const g1memory = await page.evaluate(() => ({
    status: document.querySelector('[data-memory-status]')?.textContent,
    mainlines: document.querySelectorAll('[data-memory-mainline]').length,
    themes: [...document.querySelectorAll('.ceobe-memory-theme')].map(node => node.textContent),
    delta: document.querySelector('.ceobe-memory-delta summary')?.textContent,
  }));
  assert.match(g1memory.status, /10 个会话/);
  assert.match(g1memory.status, /截至 2026-11-12/);
  assert.equal(g1memory.mainlines, 6, 'g1 应显示 6 条主线');
  assert.match(g1memory.themes.join(' '), /设计心理学/);
  assert.match(g1memory.delta || '', /18 项/);

  await page.goto(base + 'memory.html?group=g-early', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-block');
  const early = await page.evaluate(() => ({
    status: document.querySelector('[data-memory-status]')?.textContent,
    flags: document.querySelector('.ceobe-memory-flags summary')?.textContent,
  }));
  assert.match(early.status, /11 个会话/);
  assert.match(early.status, /截至 2026-09-08/);
  assert.match(early.flags || '', /覆盖与证据说明/);

  await page.goto(base + 'memory.html?group=global', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-global-stats');
  const global = await page.evaluate(() => ({
    status: document.querySelector('[data-memory-status]')?.textContent,
    stats: [...document.querySelectorAll('.ceobe-memory-stat')].map(node => node.textContent),
    mainlines: document.querySelectorAll('[data-memory-mainline]').length,
    docs: document.querySelectorAll('.ceobe-memory-thread').length,
    sessions: document.querySelectorAll('[data-memory-session]').length,
    overview: document.querySelector('.ceobe-memory-overview summary')?.textContent,
    treeNodes: document.querySelectorAll('[data-tree-node]').length,
    treeEdges: document.querySelectorAll('.ceobe-memory-edge-list > li').length,
    title: document.querySelector('.ceobe-memory-bank-head h2')?.textContent,
  }));
  assert.equal(global.title, '全局记忆');
  assert.match(global.status, /38 个会话/);
  assert.match(global.status, /1993 轮/);
  assert.equal(global.mainlines, 15, '全局应有 15 条主线');
  assert.equal(global.docs, 15, '全局应有 12 份 Markdown 分册');
  assert.equal(global.sessions, 38, '全局应列 38 个会话');
  assert.match(global.overview || '', /全局总览正文/);
  assert.match(global.stats.join(' '), /664/);
  assert.match(global.stats.join(' '), /332/);
  assert.equal(global.treeNodes, 664, 'L5 应渲染 664 个节点');
  assert.equal(global.treeEdges, 332, 'L5 应渲染 332 条边');
  assert.equal(await page.locator('[data-memory-layer-nav] button').count(), 5, '全局视图应有层级导航');
  await page.locator('[data-memory-layer-target="memory-layer-tree"]').click();
  assert.equal(await page.locator('#memory-layer-tree').count(), 1);
  const sourceHref = await page.locator('.ceobe-memory-source-link').first().getAttribute('href');
  assert.match(sourceHref || '', /\/conversations\/[^/]+\.html#bookmark=/, 'L5 来源应指向具体消息锚点');

  // L5 time windows: superseded nodes show when they were overturned, and the
  // tree can be read at a point in time. The node list lives in a collapsed
  // <details>, so read textContent instead of innerText.
  const windowBadges = await page.evaluate(() => [...document.querySelectorAll('.ceobe-memory-tree-window')]
    .map(node => node.textContent));
  assert.ok(windowBadges.some(text => text.includes('已被推翻')), 'L5 节点应显示推翻时间');

  await page.goto(base + 'memory.html?group=global&as_of=2026-10-22', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-tree');
  const asOf = await page.evaluate(() => ({
    title: document.querySelector('#memory-layer-tree h3')?.textContent,
    status: document.querySelector('.ceobe-memory-tree-status')?.textContent,
    nodes: document.querySelectorAll('[data-tree-node]').length,
    edges: document.querySelectorAll('.ceobe-memory-edge-list > li').length,
    input: document.querySelector('[data-memory-asof]')?.value,
  }));
  assert.match(asOf.title || '', /截至 2026-10-22/);
  assert.ok(asOf.nodes > 0 && asOf.nodes < 500, 'as_of 应过滤掉之后的节点');
  assert.ok(asOf.edges > 0 && asOf.edges < 251, 'as_of 应过滤掉之后的边');
  assert.match(asOf.status || '', /个节点在此之后/);
  assert.equal(asOf.input, '2026-10-22');

  await page.goto(base + 'memory.html?group=global&as_of=2026-10-15', { waitUntil: 'networkidle' });
  await page.waitForSelector('.ceobe-memory-tree');
  const laterText = await page.evaluate(() => [...document.querySelectorAll('.ceobe-memory-tree-window')]
    .map(node => node.textContent));
  assert.ok(laterText.some(text => text.includes('当时成立，后来被推翻')), 'as_of 应标出当时成立、后来被推翻的节点');

  await page.locator('.ceobe-memory-tree-clear').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-tree-node]').length === 664);
  assert.doesNotMatch(await page.evaluate(() => location.search), /as_of=/);

  await page.locator('.ceobe-memory-thread').first().locator('summary').click();
  assert.ok(await page.locator('.ceobe-memory-thread').first().locator('.ceobe-memory-prose h1').count(), '分册正文应可展开');

  await page.locator('[data-memory-session]').first().click();
  await page.waitForSelector('.ceobe-memory-session-summary');
  const session = await page.evaluate(() => ({
    path: location.search,
    title: document.querySelector('.ceobe-memory-bank-head h2')?.textContent,
    l1: document.querySelector('.ceobe-memory-session-summary p')?.textContent,
    l2: document.querySelector('.ceobe-memory-session-section .ceobe-memory-prose h1')?.textContent,
    l4: document.querySelectorAll('.ceobe-event-node').length,
    edges: document.querySelectorAll('.ceobe-event-edge').length,
    back: document.querySelector('.ceobe-memory-back')?.textContent,
  }));
  assert.match(session.path, /session=/);
  assert.ok(session.title?.length > 0);
  assert.ok(session.l1?.length > 0);
  assert.ok(session.l2?.length > 0, 'L2 Markdown 应渲染出标题');
  assert.ok(session.l4 > 0, 'L4 应渲染事件节点');
  assert.ok(session.edges > 0, 'L4 应渲染事件边');
  assert.match(session.back || '', /返回/);
  await page.locator('.ceobe-event-node').first().click();
  const eventJump = await page.locator('.ceobe-event-tree-source').first().getAttribute('href');
  assert.match(eventJump || '', /#bookmark=/, 'L4 节点应能跳到原文');
  const allNodes = await page.locator('.ceobe-event-node').count();
  await page.locator('[data-event-status-filter]').selectOption('superseded');
  await page.waitForFunction(count => document.querySelectorAll('.ceobe-event-node').length < count, allNodes);
  assert.ok(await page.locator('.ceobe-event-node').count() > 0, 'L4 状态筛选应保留匹配节点');

  await page.goto(base + 'project.html?id=4a801995-cd88-4b62-9686-d21ed87e2980', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-project-memory]');
  const gq = await page.evaluate(() => ({
    href: document.querySelector('[data-project-memory]')?.getAttribute('href'),
    hidden: document.querySelector('[data-project-memory]')?.hidden,
    label: document.querySelector('[data-project-memory]')?.textContent.trim(),
  }));
  assert.equal(gq.href, './memory.html?group=gq');
  assert.equal(gq.hidden, false);
  assert.equal(gq.label, '打开组记忆');
  await page.waitForSelector('[data-project-memory-summary]');
  const gqSummary = await page.evaluate(() => ({
    text: document.querySelector('[data-project-memory-summary]')?.textContent,
    mainlines: document.querySelectorAll('.ceobe-project-memory-mainlines span').length,
    link: document.querySelector('.ceobe-project-memory-link')?.getAttribute('href'),
  }));
  assert.match(gqSummary.text || '', /国庆组/);
  assert.match(gqSummary.text || '', /10 个会话/);
  assert.equal(gqSummary.mainlines, 5);
  assert.equal(gqSummary.link, './memory.html?group=gq');

  await page.goto(base + 'project.html?id=fe24db15-b1ce-4f1a-9c4b-0db48f0b3089', { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-project-memory]');
  const g1 = await page.evaluate(() => ({
    href: document.querySelector('[data-project-memory]')?.getAttribute('href'),
    hidden: document.querySelector('[data-project-memory]')?.hidden,
  }));
  assert.equal(g1.href, './memory.html?group=g1');
  assert.equal(g1.hidden, false);
  await page.waitForSelector('[data-project-memory-summary]');
  assert.match(await page.locator('[data-project-memory-summary]').innerText(), /01–10 组/);
  assert.match(await page.locator('[data-project-memory-summary]').innerText(), /10 个会话/);

  await page.goto(base + 'memory.html?group=global', { waitUntil: 'networkidle' });
  await page.locator('.ceobe-memory-tree-details').first().locator('summary').click();
  await page.locator('.ceobe-memory-source-link').first().click();
  await page.waitForSelector('.ceobe-bookmark-highlight', { timeout: 6000 });
  const evidence = await page.evaluate(() => ({
    path: location.pathname,
    hash: location.hash,
    highlight: Boolean(document.querySelector('.ceobe-bookmark-highlight')),
  }));
  assert.match(evidence.path, /\/conversations\/[^/]+\.html$/);
  assert.match(evidence.hash, /^#bookmark=/);
  assert.equal(evidence.highlight, true, 'L5 来源应定位并高亮原消息');
  const entry = page.locator('[data-reader-memory]');
  assert.equal(await entry.count(), 1, '会话页应有本会话记忆入口');
  const entryHref = await entry.getAttribute('href');
  assert.match(entryHref || '', /memory\.html\?group=.+&session=/);
  await entry.click();
  await page.waitForSelector('.ceobe-memory-session-summary');
  assert.match(await page.evaluate(() => location.search), /session=/);

  await page.goto(base + 'memory.html?group=global', { waitUntil: 'networkidle' });
  await page.locator('[data-memory-search]').fill('TourGrid');
  await page.waitForSelector('.ceobe-memory-search-hit');
  const search = await page.evaluate(() => ({
    hits: document.querySelectorAll('.ceobe-memory-search-hit').length,
    status: document.querySelector('[data-memory-search-status]')?.textContent,
    contentHidden: document.querySelector('[data-memory-content]')?.hidden,
  }));
  assert.ok(search.hits > 0, '记忆搜索应有结果');
  assert.match(search.status || '', /条结果/);
  assert.equal(search.contentHidden, true);
  await page.locator('.ceobe-memory-search-hit').first().click();
  await page.waitForFunction(() => !document.querySelector('[data-memory-content]')?.hidden);

  assert.deepEqual(errors, [], '记忆页和项目跳转不应产生页面错误');
  console.log('PASS memory v4: global + four groups, L1/L2/L4 details, L5 tree, 12 thread docs, group memory links and evidence highlight');
} finally {
  await browser.close();
}
