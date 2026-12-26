'use strict';
const script='Maxs-Lessons.user.js',manifest='Maxs-Lessons.meta.js';
const base='https://raw.githubusercontent.com/ziwuxin1/maxs-lessons/main/outputs/';
function metadata(template,version){
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Expected a numeric release version');
  const meta=template.replace('{{version}}',version);
  if(!meta.startsWith('// ==UserScript==\n')||!meta.endsWith('// ==/UserScript==')||meta.includes('{{'))throw Error('Invalid header');
  const expected={name:'课录 · 麦壳思教学工作台',namespace:'local.maxs.lessons',version,updateURL:base+manifest,downloadURL:base+script};
  for(const [tag,value] of Object.entries(expected)){
    const lines=meta.split('\n').filter(line=>line.startsWith('// @'+tag+' '));
    if(lines.length!==1||lines[0].slice(4+tag.length).trim()!==value)throw Error('Invalid @'+tag)
  }
  return meta;
}
// The public channel must never be built from a personalized installer.
function verifyRelease(source,meta){
  if(!source.startsWith(meta+'\n\n'))throw Error('Manifest and userscript must match');
  for(const key of ['initialRoster','phoneProvision']){
    const values=[...source.matchAll(new RegExp('\\bconst\\s+'+key+'\\s*=\\s*([^;]+);','g'))];
    if(values.length!==1||values[0][1]!=='null')throw Error('Do not publish private data: '+key)
  }
}
module.exports={metadata,verifyRelease,script,manifest};
