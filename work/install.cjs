module.exports=function installation(src){
const version=src.match(/^\/\/ @version\s+([\d.]+)$/m)[1];
return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>课录 · 安装助手</title>
<style>
:root{color-scheme:light dark;--bg:#f2f5fb;--card:white;--fg:#15213c;--muted:#536583;--line:#d9e0ed;--accent:#354fc6;--ink:white}
@media(prefers-color-scheme:dark){:root{--bg:#0c1018;--card:#171e2b;--fg:#edf2ff;--muted:#a3b1ca;--line:#303b50;--accent:#a3b5ff;--ink:#102348}}
*{box-sizing:border-box}body{margin:0;color:var(--fg);background:var(--bg);font:15px/1.7 "Segoe UI","Microsoft YaHei",sans-serif}
main{max-width:840px;margin:7vh auto;padding:24px}
header,nav{display:flex;align-items:center;gap:15px;flex-wrap:wrap}header{color:var(--accent);font-weight:700;font-size:18px}header small{font-size:13px;color:var(--muted);font-weight:500}
h1{margin:24px 0 6px;font-size:clamp(25px,4vw,36px);letter-spacing:-1px}a{color:var(--accent);text-underline-offset:3px}p{margin:0;color:var(--muted)}section{background:var(--card);border:1px solid var(--line);border-radius:19px;padding:8px 28px;margin:25px 0}
article{display:flex;gap:18px;padding:20px 0}article+article{border-top:1px solid var(--line)}
b{font-weight:700;color:var(--accent);font-variant-numeric:tabular-nums;font-size:17px}h2{font-size:17px;margin:0 0 4px}
button{border:0;background:var(--accent);color:var(--ink);padding:11px 20px;cursor:pointer;border-radius:10px;font-size:15px;font-weight:600}kbd{border:1px solid var(--line);font-size:13px;padding:1px 5px;border-radius:4px}nav{margin-top:14px}#message{color:var(--accent);font-size:13px}summary{cursor:pointer;color:var(--muted)}details{margin-top:20px}textarea{width:100%;background:var(--card);color:var(--fg);border-radius:10px;padding:12px;font:13px/1.6 Consolas,monospace;resize:vertical;white-space:pre;margin-top:8px;border:1px solid var(--line)}footer{font-size:13px;color:var(--muted)}
</style></head><body><main>
<header><svg width="36" height="36" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="var(--accent)"/><path d="M8 23V12l5-2v15zm7 2V8l5-2v17zm7-3v-9l5-2v9z" fill="var(--ink)"/></svg>课录 <small>教学工作台　/　v${version}</small></header>
<h1>更新课录</h1><p>通用版由油猴从 GitHub 检查更新。请在油猴中开启更新检查与自动安装。旧个人版用户请先导入个人升级包并刷新一次教务页，再使用通用更新。</p>
<section><article><b>01</b><div><h2>准备 Tampermonkey</h2><p>已安装可直接继续。在 Brave 中可从 <a href="https://www.tampermonkey.net/index.php?browser=chrome&amp;locale=zh" target="_blank" rel="noreferrer">Tampermonkey 官网</a>安装扩展。按<a href="https://www.tampermonkey.net/faq.php?locale=zh&amp;q=Q209" target="_blank" rel="noreferrer">官方说明</a>启用用户脚本权限。</p></div></article>
<article><b>02</b><div><h2>更新已有脚本</h2><p>复制代码后，打开 Tampermonkey 管理面板，编辑「课录 · 麦壳思教学工作台」。用 <kbd>Ctrl + A</kbd> 选中原代码，<kbd>Ctrl + V</kbd> 粘贴，<kbd>Ctrl + S</kbd> 保存。</p>
<nav><button id="copy">复制完整脚本</button><span id="message" role="status"></span></nav></div></article>
<article><b>03</b><div><h2><a href="https://maxsacademyportal.com/#/my" target="_blank" rel="noreferrer">新开教务页面 ↗</a></h2><p>请保留正在编辑的标签页。点击姓名旁的班型标签即可修改。进入「学生看板 → 管理班型」可批量调整，也可以添加新班型。</p></div></article></section>
<footer>安装助手只复制代码，不会读取或提交课时。安装后由油猴负责更新。批量提交会真实保存到飞书，请先试填。日历只读，非公开 iCal 网址只在脚本内设置。<br><a href="https://support.google.com/calendar/answer/37648?hl=zh-Hans" target="_blank" rel="noreferrer">Google 日历订阅说明</a></footer>
<details><summary>查看完整脚本 / 手动复制</summary><textarea id="source" readonly rows="16" spellcheck="false" aria-label="油猴脚本源码"></textarea></details>
</main><script>
const code=${JSON.stringify(src).replaceAll('<','\\u003c')};
const box=document.querySelector('#source'),message=document.querySelector('#message');
box.value=code;
document.querySelector('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(code);message.textContent='已复制，请在原脚本中粘贴并保存。'}
 catch{document.querySelector('details').open=true;box.focus();box.select();message.textContent='代码已选中，按 Ctrl + C 复制。'}
};
</script></body></html>`
}
