// 生成繁体中文静态转换数据（src/lib/twDict.ts）
// 运行：node scripts/gen-tw.mjs （在 web 目录下）
import fs from 'node:fs';
import path from 'node:path';
import * as OpenCC from 'opencc-js';

const rawConv = OpenCC.Converter({ from: 'cn', to: 'twp' });
// 个别术语修正：保留品牌词「微信」；台湾惯用「帳號」而非「賬號」
const fixTW = (t) => t.replace(/微訊/g, '微信').replace(/賬/g, '帳');
const conv = (s) => fixTW(rawConv(s));
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dictPath = path.join(root, 'src/lib/langDict.ts');
const src = fs.readFileSync(dictPath, 'utf8');

// 1) 收集字典中所有中文 key，生成整句级别转换（保证词组级准确，如 软件→軟體、搜索→搜尋）
const keys = new Set();
for (const m of src.matchAll(/^\s+'([^']+)':/gm)) keys.add(m[1]);
const twMap = {};
for (const k of keys) {
  const t = conv(k);
  if (t !== k) twMap[k] = t;
}

// 2) 常用软件/电商词组（用于翻译后台动态数据时的词组级优先替换）
const phrases = [
  '软件', '硬件', '网络', '信息', '登录', '账号', '账户', '服务器', '视频', '质量', '后台', '默认',
  '数据库', '数据', '内存', '鼠标', '屏幕', '打印', '缓存', '路由器', '短信', '链接', '在线', '离线',
  '下载', '上传', '刷新', '加载', '复制', '粘贴', '分享', '支付', '订单', '购买', '商品', '价格',
  '库存', '分类', '首页', '搜索', '联系', '联系客服', '客服', '售后', '质保', '证书', '签名', '安装',
  '教程', '说明', '问题', '常见问题', '公告', '通知', '手机号', '手机', '号码', '验证码', '密码',
  '微信', '支付宝', '收款', '付款', '退款', '发货', '秒出', '无限', '补发', '掉签', '有效期',
  '质保期', '一年', '半年', '稳定', '推荐', '热门', '置顶', '测试', '苹果', '设备', '文件', '电脑',
  '浏览器', '页面', '网站', '域名', '云服务器', '邮箱', '邮件', '注册', '登录页', '个人中心',
  '我的订单', '订单查询', '返回', '确认', '取消', '成功', '失败', '提示', '错误', '异常', '请稍后',
  '请稍候', '重新', '继续', '查看', '详情', '全部', '暂无', '加载中',
];
const phraseOut = [];
for (const p of phrases) {
  const t = conv(p);
  if (t !== p) phraseOut.push([p, t]);
}

// 3) 单字级繁简映射（兜底转换任意后台动态文本）
const srcChars = [];
const dstChars = [];
for (let cp = 0x4e00; cp <= 0x9fff; cp++) {
  const c = String.fromCodePoint(cp);
  const t = conv(c);
  if (t !== c) {
    // 单字转换结果可能是多字，记录扩展映射
    if ([...t].length === 1) { srcChars.push(c); dstChars.push(t); }
  }
}

const out = `// 本文件由 scripts/gen-tw.mjs 自动生成，请勿手改
export const TW_MAP: Record<string, string> = ${JSON.stringify(twMap)};
export const TW_PHRASES: [string, string][] = ${JSON.stringify(phraseOut)};
export const TW_CHAR_FROM = ${JSON.stringify(srcChars.join(''))};
export const TW_CHAR_TO = ${JSON.stringify(dstChars.join(''))};
`;
fs.writeFileSync(path.join(root, 'src/lib/twDict.ts'), out);
console.log('keys', keys.size, 'twMap', Object.keys(twMap).length, 'phrases', phraseOut.length, 'chars', srcChars.length, 'size', out.length);
