const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const script = fs.readFileSync(path.join(__dirname,'../outputs/Maxs-Lessons.user.js'));
const name='/Maxs-Lessons.user.js';
const page='<!doctype html><html lang="zh"><meta charset="UTF-8"><title>课录 · 安装到 Tampermonkey</title><meta name="referrer" content="no-referrer"><style>:root{color-scheme:light dark}body{margin:10vh auto;max-width:660px;padding:20px;font:16px/1.9 system-ui,sans-serif}h1{font-size:26px;line-height:1.4}p{opacity:.8}a{color:light-dark(#2643ba,#a2b7ff)}.go{font-weight:bold;display:inline-block;margin:16px 0;padding:12px 20px;background:#4965dc;color:white;border-radius:10px;text-decoration:none}</style><body><small>课录　/　'+require('../package.json').version+'　·　本机安装</small><h1>更新课录</h1><p>仅在 maxsacademyportal.com 运行。日历订阅只向 calendar.google.com 发起只读请求。</p><a class="go" href="'+name+'">在油猴中更新「课录」</a><p>在 Tampermonkey 弹出的窗口中确认更新。新版保留已有的日历连接和工作台数据。若只显示源码，请查看<a target="_blank" rel="noreferrer" href="https://www.tampermonkey.net/faq.php?locale=zh&amp;q=Q209">用户脚本权限说明</a>。</p><p>装好后<a target="_blank" rel="noreferrer" href="https://maxsacademyportal.com/#/my">新开教务页面</a>即可查看学生班型。已有未提交表单请保留。</p></body></html>';
const srv=http.createServer((req,res)=>{
 const p=req.url;
 if(req.headers.host!=='127.0.0.1:'+srv.address().port||!['GET','HEAD'].includes(req.method)||!(p==='/'||p===name)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',(p===name?'application/javascript':'text/html')+'; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 res.end(p===name?script:page)
});
srv.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+srv.address().port+'/'));
setTimeout(()=>srv.close(),30*60*1000);
