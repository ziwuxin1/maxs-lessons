const test=require('node:test')
const assert=require('node:assert/strict')
const {JSDOM}=require('jsdom')
const cssCode=require('node:fs').readFileSync(require.resolve('../hosttheme.js'),'utf8')
const theme=new Function('"use strict";'+cssCode+'\nreturn HostTheme')()
test('表格在切换主题的同一帧更新，重复应用和鼠标悬停不受影响',()=>{
  const {window:w}=new JSDOM('<style>.el-table td{transition:background-color .25s}</style><main id="app"><div class="el-table"><table class="el-table__body"><tr><td>记录</td></tr></table></div></main>')
  const doc=w.document, cell=doc.querySelector('td'), read=w.getComputedStyle.bind(w)
  const initial=doc.documentElement.outerHTML, hover=read(cell).transition
  const swaps=[]
  w.getComputedStyle=el=>{
    const style=read(el)
    if(el===cell)swaps.push([!!doc.querySelector('[data-maxs-host-theme]'),style.transition])
    return style
  }
  for(const enabled of [false,true,true,false,false]){
    theme.apply({},enabled,doc)
    assert.equal(read(cell).transition,hover)
    assert.equal(doc.querySelector('[data-maxs-theme-swap]'),null)
  }
  assert.deepEqual(swaps,[[true,'none'],[false,'none']])
  assert.equal(doc.documentElement.outerHTML,initial)
  w.close()
})
const contents='<html><head><style id="other">.lesson-card .lc-name{color:blue}</style></head><body><div id="app"><div class="topbar">测试</div><section class="page lesson-page"><div class="summary-wrap"><div class="lesson-card"><h2 class="lc-name">示例学生</h2></div></div><div class="el-form"><input class="el-input__inner" value="草稿"></div></section></div></body></html>'
test('主题切换、CSS 变量更新，原始表单与卡片保留',()=>{
  const {window:w}=new JSDOM(contents)
  const doc=w.document, initial=doc.documentElement.outerHTML
  theme.apply({panel:'#232323',accent:'#f60',ink:'#fad'},true,doc)
  const style=doc.querySelector('style[data-maxs-host-theme]')
  assert.ok(style.sheet.cssRules.length>20)
  assert.ok(style.textContent.includes('--mxl-panel:#232323;'))
  assert.ok(style.textContent.includes('--mxl-accent:#ff6600;'))
  assert.ok(style.textContent.includes('--mxl-ink:#000000;'))
  assert.equal(doc.querySelector('input').value,'草稿')
  assert.equal(w.getComputedStyle(doc.querySelector('.lc-name')).color,'rgb(0, 0, 255)')
  theme.apply({accent:'#ff88bb',bg:'red;*{display:none}'},true,doc)
  assert.equal(doc.querySelectorAll('style[data-maxs-host-theme]').length,1)
  assert.ok(style.textContent.includes('--mxl-accent:#ff88bb;'))
  assert.ok(!style.textContent.includes('red;*'))
  theme.apply({},false,doc)
  theme.apply({},false,doc)
  assert.equal(doc.documentElement.outerHTML,initial)
  w.close()
})
test('不同文档互不影响',()=>{
 const docs=[new JSDOM(contents).window.document,new JSDOM(contents).window.document]
 docs.forEach(d=>theme.apply({},true,d))
 theme.apply({},false,docs[1])
 assert.ok(docs[0].querySelector('[data-maxs-host-theme]'))
 assert.equal(docs[1].querySelector('[data-maxs-host-theme]'),null)
 docs.forEach(d=>d.defaultView.close())
})
