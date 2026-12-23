// Synthetic name and spelling fixtures for search behavior.
const test=require('node:test'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const lib=['pinyin-data','pinyin','student-search'].map(n=>fs.readFileSync(path.join(__dirname,n+'.js'),'utf8')).join('\n');
const {translate}=new Function(lib+'\nreturn StudentSearch;')();
const names=['龙星河','夏青山','唐山月','方林','周云舟','Ember Lake','Mica Rain'];
test('姓名全拼、前缀、首字母、空格均交给原站对应的筛选',()=>{
 for(const [word,want] of Object.entries({longx:'龙星河',longxinghe:'龙星河',Longxh:'龙星河','long xing':'龙星河',lxh:'龙星河',TANGSHANYUE:'唐山月',fanglin:'方林',xiaqingshan:'夏青山',zhouyunzhou:'周云舟'}))assert.equal(translate(word,names),want,word)
});
test('学号、中文、英文名继续使用原生搜索',()=>{
 for(const q of ['','华','x','龙星','D0000000','A-123','Mica','Ember Lake','lake'])assert.equal(translate(q,names),q)
});
test('只输姓氏时不要限制到一名学生',()=>{
 assert.equal(translate('long',names),'龙');
 assert.equal(translate('longx',['龙星河','龙晓明']),'龙');
});
test('本地记录中没有该学生时可用拼音首字母查找',()=>{
 assert.equal(translate('longxinghe',[]),'lxh');
 assert.equal(translate('fanglin',[]),'fl')
});
