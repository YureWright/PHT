#!/usr/bin/env node
/**
 * Power HTML · Windows 桌面版打包脚本
 *
 * 产物：
 *   release/PowerHTML/                        可直接运行的 Windows 桌面软件（绿色版目录）
 *   release/PowerHTML/Power HTML.exe          主程序
 *   release/PowerHTML-Windows-x64.zip         压缩包
 *
 * 说明：
 *   - 使用 @electron/packager 生成 win32-x64 应用，asar 关闭以保证 ESM 服务端与 express 可靠加载
 *   - 优先从本机 Electron 缓存查找 win32-x64 zip（离线可用）；找不到时再由 packager 联网下载
 */
import path from 'node:path';
import fs from 'node:fs';
import fss from 'node:fs/promises';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { packager } from '@electron/packager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const RELEASE = path.join(ROOT, 'release');
const FINAL_DIR = path.join(RELEASE, 'PowerHTML');
const ZIP_PATH = path.join(RELEASE, 'PowerHTML-Windows-x64.zip');

function log(msg) { console.log(`[package] ${msg}`); }

function findCachedElectronZip(version) {
  const cacheRoots = [
    process.env.electron_config_cache,
    path.join(process.env.LOCALAPPDATA || '', 'electron', 'Cache'),
    path.join(os.homedir(), 'AppData', 'Local', 'electron', 'Cache'),
    path.join(os.homedir(), '.cache', 'electron'),
    path.join(os.homedir(), 'Library', 'Caches', 'electron'),
  ].filter(Boolean);
  const want = `electron-v${version}-win32-x64.zip`;
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    // 直接子文件或一层哈希目录
    const direct = path.join(root, want);
    if (fs.existsSync(direct)) return direct;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const p = path.join(root, entry.name, want);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

function productionClosure(sourceRoot) {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'package.json'), 'utf8'));
  const keep = new Set();
  const visit = (name) => {
    if (keep.has(name)) return;
    const pj = path.join(sourceRoot, 'node_modules', name, 'package.json');
    if (!fs.existsSync(pj)) return;
    keep.add(name);
    let mod;
    try { mod = JSON.parse(fs.readFileSync(pj, 'utf8')); } catch { return; }
    for (const dep of Object.keys(mod.dependencies || {})) visit(dep);
    for (const dep of Object.keys(mod.optionalDependencies || {})) visit(dep);
  };
  for (const dep of Object.keys(rootPkg.dependencies || {})) visit(dep);
  return keep;
}

function prunePackagedNodeModules(appDir) {
  const nm = path.join(appDir, 'node_modules');
  if (!fs.existsSync(nm)) return;
  const keep = productionClosure(ROOT);
  let removed = 0;
  for (const entry of fs.readdirSync(nm, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(nm, entry.name);
    if (entry.name.startsWith('@')) {
      for (const sub of fs.readdirSync(full, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        if (!keep.has(`${entry.name}/${sub.name}`)) {
          fs.rmSync(path.join(full, sub.name), { recursive: true, force: true });
          removed += 1;
        }
      }
      if (fs.readdirSync(full).length === 0) fs.rmSync(full, { recursive: true, force: true });
    } else if (!keep.has(entry.name)) {
      fs.rmSync(full, { recursive: true, force: true });
      removed += 1;
    }
  }
  for (const junk of ['.package-lock.json', '.vite-temp', '.cache']) {
    fs.rmSync(path.join(nm, junk), { recursive: true, force: true });
  }
  fs.rmSync(path.join(appDir, 'npm-install.log'), { force: true });
  log(`已裁剪生产依赖：保留 ${keep.size} 个，移除 ${removed} 个开发依赖目录`);
}

async function main() {
  const t0 = Date.now();
  const pkg = JSON.parse(await fss.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('未找到 dist/index.html，请先执行 npm run build');
  }
  if (!fs.existsSync(path.join(ROOT, 'build', 'icon.ico'))) {
    log('缺少 build/icon.ico，尝试用 Python 生成…');
    spawnSync('python', [path.join(ROOT, 'scripts', 'make-icon.py')], { cwd: ROOT, stdio: 'inherit' });
  }

  // 与本地 node_modules/electron 保持一致
  let electronVersion = pkg.devDependencies?.electron?.replace(/^[^0-9]*/, '') || '44.4.5';
  try {
    const installed = fs.readFileSync(path.join(ROOT, 'node_modules', 'electron', 'dist', 'version'), 'utf8').trim();
    if (installed) electronVersion = installed.replace(/^v/, '');
  } catch { /* keep pkg version */ }

  const cachedZip = findCachedElectronZip(electronVersion);
  log(`Electron ${electronVersion}${cachedZip ? `（使用本地缓存：${cachedZip}）` : '（将从网络下载）'}`);

  await fss.mkdir(RELEASE, { recursive: true });
  // 只清理本次产物，避免 release 目录本身被资源管理器/终端占用时整目录删除失败
  await fss.rm(FINAL_DIR, { recursive: true, force: true });
  await fss.rm(path.join(RELEASE, 'Power HTML-win32-x64'), { recursive: true, force: true });
  await fss.rm(ZIP_PATH, { force: true });

  const ignore = [
    /^\/src($|\/)/,
    /^\/scripts($|\/)/,
    /^\/test-artifacts($|\/)/,
    /^\/docs($|\/)/,
    /^\/video($|\/)/,
    /^\/data($|\/)/,
    /^\/release($|\/)/,
    /^\/\.git($|\/)/,
    /^\/public($|\/)/,
    /^\/README\.md$/,
    /^\/index\.html$/,
    /^\/vite\.config\.js$/,
    /^\/package-lock\.json$/,
    /^\/build\/(?!icon\.ico$)/,
    /^\/\.gitignore$/,
  ];

  const opts = {
    dir: ROOT,
    out: RELEASE,
    name: 'Power HTML',
    executableName: 'Power HTML',
    appVersion: pkg.version,
    buildVersion: pkg.version,
    platform: 'win32',
    arch: 'x64',
    electronVersion,
    overwrite: true,
    asar: false,
    prune: true,
    icon: path.join(ROOT, 'build', 'icon.ico'),
    appCopyright: `© ${new Date().getFullYear()} Power HTML Studio`,
    win32metadata: {
      CompanyName: 'Power HTML Studio',
      FileDescription: 'Power HTML — 专业 HTML 演示文稿创作与编辑工作台',
      ProductName: 'Power HTML',
      InternalName: 'PowerHTML',
      OriginalFilename: 'Power HTML.exe',
      'requested-execution-level': 'asInvoker',
    },
    ignore,
  };
  if (cachedZip) opts.electronZipDir = path.dirname(cachedZip);

  log('开始打包（复制 Electron 运行时并裁剪生产依赖）…');
  const [rawOut] = await packager(opts);
  log(`打包完成：${rawOut}`);

  // 规范输出目录名为 PowerHTML
  if (path.resolve(rawOut) !== path.resolve(FINAL_DIR)) {
    if (fs.existsSync(FINAL_DIR)) await fss.rm(FINAL_DIR, { recursive: true, force: true });
    await fss.rename(rawOut, FINAL_DIR);
  }

  // 附带使用说明
  const exePath = path.join(FINAL_DIR, 'Power HTML.exe');
  if (!fs.existsSync(exePath)) {
    const files = await fss.readdir(FINAL_DIR);
    throw new Error(`未找到主程序 Power HTML.exe，目录内容：${files.join(', ')}`);
  }
  prunePackagedNodeModules(path.join(FINAL_DIR, 'resources', 'app'));
  await fss.writeFile(path.join(FINAL_DIR, '使用说明.txt'), [
    'Power HTML v1.0 · Windows 桌面版（绿色免安装）',
    '',
    '1. 双击「Power HTML.exe」启动。首次启动会在用户数据目录自动创建示例项目。',
    '2. 数据保存位置：%APPDATA%\\Power HTML\\data（项目 JSON、技能、模型设置）。',
    '3. 项目中心（顶栏文件夹图标）可新建空白项目、打开示例项目、导入项目 JSON。',
    '4. AI 创作：点击顶栏齿轮 → 填写兼容 OpenAI 的 Base URL / API Key / 模型名称；',
    '   不配置 Key 时仍可使用离线模板引擎（结构化指令）。',
    '5. 导出：顶栏「导出 HTML」生成零依赖单文件演示，双击即可离线放映。',
    '',
    '快捷键：Ctrl+S 保存 · Ctrl+Z 撤销 · Ctrl+Shift+Z 重做 · F5 演示',
    '        Ctrl+↑/↓ 切换页面 · Ctrl+D 复制选中元素 · Delete 删除选中 · Esc 取消',
    '',
    '许可证：MIT（内置设计技能内容遵循各开源仓库原许可，详见 README.md）',
  ].join('\r\n'), 'utf8');
  await fss.copyFile(path.join(ROOT, 'README.md'), path.join(FINAL_DIR, 'README.md')).catch(() => {});

  // 打包 zip（用 Python zipfile；若不可用则跳过）
  log('生成压缩包（可能需要 30–60 秒）…');
  const py = spawnSync('python', ['-c', `
import os, sys, zipfile
src, dst = sys.argv[1], sys.argv[2]
if os.path.exists(dst): os.remove(dst)
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    base = os.path.dirname(src)
    for root, dirs, files in os.walk(src):
        for f in files:
            p = os.path.join(root, f)
            arc = os.path.join('PowerHTML', os.path.relpath(p, src))
            z.write(p, arc)
print('zip ok:', os.path.getsize(dst))
`, FINAL_DIR, ZIP_PATH], { cwd: ROOT, encoding: 'utf8' });
  if (py.status === 0) log(py.stdout.trim());
  else log('生成 zip 跳过（' + (py.stderr || 'python 不可用') + '）');

  const sizeOf = (p) => {
    try { return fs.statSync(p).size; } catch { return 0; }
  };
  log(`主程序：${exePath}（${(sizeOf(exePath) / 1024 / 1024).toFixed(1)} MB）`);
  log(`压缩包：${ZIP_PATH}（${(sizeOf(ZIP_PATH) / 1024 / 1024).toFixed(1)} MB）`);
  log(`耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error('[package] 打包失败：', err);
  process.exit(1);
});