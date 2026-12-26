// 构建后处理：写入 version.json，并给每个 HTML 注入构建版本号 meta。
// 前端加载后会对比 version.json，一旦发现线上已发新版就自动带 ?_v=版本 刷新一次，
// 避免 GitHub Pages / CDN 的 10 分钟缓存让用户一直看到旧页面。
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.join(process.cwd(), 'out');
if (!fs.existsSync(outDir)) {
  console.error('[postbuild] out/ not found, skip');
  process.exit(0);
}
const ver = (process.env.GITHUB_SHA || '').slice(0, 8) || Date.now().toString(36);
fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ v: ver }));

let count = 0;
function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith('.html')) {
      let s = fs.readFileSync(p, 'utf8');
      if (s.includes('<meta name="tk-build"')) continue;
      if (s.includes('<head>')) {
        s = s.replace('<head>', `<head><meta name="tk-build" content="${ver}"/>`);
        fs.writeFileSync(p, s);
        count++;
      }
    }
  }
}
walk(outDir);
console.log(`[postbuild] version=${ver}, injected ${count} html files`);
