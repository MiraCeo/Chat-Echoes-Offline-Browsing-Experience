#!/usr/bin/env node
/**
 * 敏感信息排查：把「公开仓库里不该出现的个人信息」做成可重复运行的检查。
 *
 *   npm run audit:privacy
 *
 * 检查项来自 2026-11-16 的第三方核查清单，只覆盖能在当前工作树里验证的部分。
 * Git 历史（旧提交里的链接、邮箱）不在这个脚本范围内——那要历史重写。
 */
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const projectRoot = resolve(import.meta.dirname, '..');
const findings = [];
const add = (level, area, detail) => findings.push({ level, area, detail });

// 只扫会进仓库的路径。
const SKIP = new Set(['archive', 'data', 'node_modules', 'dist', 'replay', '.git', 'official-assets']);

async function walk(dir, out = []) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const files = (await walk(projectRoot)).map(path => relative(projectRoot, path).replaceAll('\\', '/'));

// 1. 具体的 ChatGPT 分享链接（1111… 这类合成 ID 不算）。
//    合成 ID 的统一前缀是 11111111-1111-4111-8111-，后面跟序号或全 1。
const SYNTHETIC = /^(11111111-1111-4111-8111-\d{12}|12345678-1234-4123-8123-123456789abc)$/;
for (const file of files.filter(name => /\.(mjs|js|py|json|md|html)$/.test(name))) {
  const text = await readFile(join(projectRoot, file), 'utf8').catch(() => '');
  for (const match of text.matchAll(/chatgpt\.com\/share\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g)) {
    if (SYNTHETIC.test(match[1])) continue;
    add('error', 'share-link', `${file}: ${match[1]}`);
  }
}

// 2. 页面模板里的真实会话目录。
const shell = await readFile(join(projectRoot, 'official-templates/shell.html'), 'utf8').catch(() => '');
const shellIds = [...new Set([...shell.matchAll(/chatgpt\.com\/c\/([0-9a-f-]{36})/g)].map(m => m[1]))]
  .filter(id => !SYNTHETIC.test(id));
if (shellIds.length) add('error', 'template-catalog', `official-templates/shell.html: ${shellIds.length} 个真实会话 ID`);

// 2b. 跟踪文件里出现档案中真实存在的会话 ID。测试只需要「一个」会话 ID，
// 用 1111… 这类合成值即可；写真实值是把私有会话标识带进了仓库。
const archiveMapPath = join(projectRoot, 'data/private/memory-kernel/source/overlay/archive-map.json');
const archiveMap = JSON.parse(await readFile(archiveMapPath, 'utf8').catch(() => 'null'));
if (archiveMap?.sessions) {
  const realIds = new Map(archiveMap.sessions.map(session => [session.id, session.title]));
  const tracked = spawnSync('git', ['ls-files'], { cwd: projectRoot, encoding: 'utf8' }).stdout
    .trim().split('\n').filter(Boolean);
  for (const file of tracked.filter(name => /\.(mjs|js|py|json|html|md)$/.test(name))) {
    const text = await readFile(join(projectRoot, file), 'utf8').catch(() => '');
    for (const [id, title] of realIds) {
      const index = text.indexOf(id);
      if (index < 0) continue;
      const line = text.slice(0, index).split('\n').length;
      add('error', 'real-session-id', `${file}:${line} ${id.slice(0, 8)}「${title}」`);
    }
  }
}

// 3. 第三方昵称与内推关系。
for (const file of files.filter(name => /^(docs|scripts|tests)\//.test(name) && /\.(md|mjs|py)$/.test(name))) {
  if (file === 'scripts/audit-privacy.mjs') continue; // 本脚本自己写着这些词
  const text = await readFile(join(projectRoot, file), 'utf8').catch(() => '');
  for (const cue of ['内推人始终只有秋', '内推人']) {
    if (text.includes(cue)) add('warn', 'third-party', `${file}: 含「${cue}」`);
  }
}

// 4. 求职披露：公司 + 届别 + 投递日期。
for (const file of files.filter(name => /^docs\//.test(name) && name.endsWith('.md'))) {
  const text = await readFile(join(projectRoot, file), 'utf8').catch(() => '');
  for (const match of text.matchAll(/(鹰角|米哈游)[^\n]{0,40}(28 届|2028|投递|实习)/g)) {
    add('warn', 'job-search', `${file}: ${match[0].slice(0, 40)}`);
  }
}

// 5. CHANGELOG 里逐字写回的旧用户名 / 目录名。
const changelog = await readFile(join(projectRoot, 'CHANGELOG.md'), 'utf8').catch(() => '');
for (const literal of ['12782', 'KeJianBa']) {
  if (changelog.includes(literal)) add('error', 'changelog-literal', `CHANGELOG.md: 逐字写出「${literal}」`);
}

// 6. 抓取夹具里的账号与遥测字段。
const fixtureRoot = join(projectRoot, 'fixtures/chatgpt-share');
const fixtureDirs = await readdir(fixtureRoot, { withFileTypes: true }).catch(() => []);
for (const entry of fixtureDirs.filter(item => item.isDirectory())) {
  const html = await readFile(join(fixtureRoot, entry.name, 'share.html'), 'utf8').catch(() => '');
  if (html.includes('account_user_id')) add('warn', 'fixture-metadata', `${entry.name}: share.html 含 account_user_id`);
  const gate = [...new Set([...html.matchAll(/"(statsig[A-Za-z]+)"/g)].map(m => m[1]))];
  if (gate.length) add('warn', 'fixture-metadata', `${entry.name}: share.html 含 ${gate.length} 个 statsig 字段`);
}

// 7. 提交邮箱。
const log = spawnSync('git', ['log', '--format=%ae'], { cwd: projectRoot, encoding: 'utf8' });
if (log.status === 0) {
  const counts = new Map();
  for (const email of log.stdout.trim().split('\n').filter(Boolean)) {
    counts.set(email, (counts.get(email) || 0) + 1);
  }
  for (const [email, count] of counts) {
    if (/@qq\.com$/.test(email)) add('warn', 'commit-email', `${count} 次提交使用 QQ 邮箱（可关联 QQ 号）`);
  }
}

const errors = findings.filter(item => item.level === 'error');
const warnings = findings.filter(item => item.level === 'warn');
for (const item of findings) console.log(`${item.level === 'error' ? 'ERROR' : 'WARN '} ${item.area}: ${item.detail}`);
console.log(`\n${errors.length} 个 ERROR · ${warnings.length} 个 WARN`);
if (errors.length) process.exitCode = 1;
