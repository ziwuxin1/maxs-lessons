const fs=require('node:fs');
process.chdir(__dirname);
fs.mkdirSync('../outputs',{recursive:true});
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n?/g,'\n').trim(), out=(f,s)=>fs.writeFileSync('../outputs/'+f,s),js=parts=>parts.split(' ').map(s=>read(s+'.js')).join('\n\n');
const common=js('pinyin-data pinyin base board')+'\nconst css='+JSON.stringify(read('style.css'))+';\n';
function wrap(src){return "(function(){\n'use strict';\n"+src+"\n})();\n"}
const {version}=require('../package.json');
const {metadata,verifyRelease,script,manifest}=require('./release.cjs');
const meta=metadata(read('meta.txt'),version);
const src=meta+'\n\n'+wrap('if(window.top!==window.self)return;\nconst OFFLINE=false;\nconst RELEASE='+JSON.stringify({version})+';\n'+common+'const deskCSS='+JSON.stringify(read('workspace.css'))+';\nconst phraseCSS='+JSON.stringify(read('phrase-picker.css'))+';\nconst zoneCSS='+JSON.stringify(read('lesson-time.css'))+';\n'+js('enrollment board-columns zoned-clock calendar sync project portal hosttheme card history live-rows core lesson-time lesson-phrases phrase-picker booking-student booking-course schedule booking proton phone approval calendar-ui drafts tasks ledger-picks student-search workspace main'));
new Function(src);
verifyRelease(src,meta);
out(script,src);
out(manifest,meta+'\n');
out('安装助手.html',require('./install.cjs')(src));
console.log('Script bytes',Buffer.byteLength(src));

