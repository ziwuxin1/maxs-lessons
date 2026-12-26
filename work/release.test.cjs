const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {metadata,verifyRelease,manifest,script}=require('./release.cjs');
const {version}=require('../package.json');
const output=file=>fs.readFileSync(path.resolve(__dirname,'../outputs',file),'utf8');
const generic=output(script),meta=output(manifest).trim();
test('油猴从同一 HTTPS 目录检查与下载，通用包、清单、设置和安装助手版本一致',()=>{
 const base='https://raw.githubusercontent.com/ziwuxin1/maxs-lessons/main/outputs/';
 assert.equal(meta,metadata(meta,version));
 assert.equal(generic.slice(0,generic.indexOf('\n\n')),meta);
 assert.equal(meta.match(/^\/\/ @version\s+(\S+)$/m)[1],version);
 assert.equal(meta.match(/^\/\/ @updateURL\s+(\S+)$/m)[1],base+manifest);
 assert.equal(meta.match(/^\/\/ @downloadURL\s+(\S+)$/m)[1],base+script);
 assert.ok(generic.includes('const RELEASE='+JSON.stringify({version})+';'));
 assert.doesNotMatch(meta,/initialRoster|phoneProvision|function |GM_setValue\(/);
 assert.ok(output('安装助手.html').includes('v'+version));
 verifyRelease(generic,meta)
});
test('发布构建拒绝个人版、错误版本、不同脚本标识和异常更新来源',()=>{
 for(const src of [
   generic.replace('initialRoster=null','initialRoster={teacher:"模拟"}'),
   generic.replace('phoneProvision=null','phoneProvision={teacher:"模拟"}'),
   generic.replace('@noframes','@grant unsafeWindow')
 ]) assert.throws(()=>verifyRelease(src,meta));
 for(const edited of [
   meta.replace(version,'1.0.0'),meta.replace('local.maxs.lessons','other'),
   meta.replace('https://raw','http://raw'),meta.replace('Maxs-Lessons.user.js','other.user.js'),
   meta.replace('// @description','// @updateURL none\n// @description')
 ]) assert.throws(()=>metadata(edited,version))
});
