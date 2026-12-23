const host=document.createElement('div');document.body.appendChild(host);
const root=host.attachShadow({mode:'open'}),media=matchMedia('(prefers-color-scheme:dark)');
root.innerHTML=`<style>${css}</style><div class="full" id="app"></div><div id="toast" role="status" hidden></div>`;
let tab='board',theme={...baseTheme};
try{Object.assign(theme,JSON.parse(localStorage.getItem('lesson-report-look-v1')||'{}'))}catch{}
function saveTheme(){try{localStorage.setItem('lesson-report-look-v1',JSON.stringify(theme))}catch{}}
function render(keep=false){
 const top=window.scrollY;
 $('#app').innerHTML=titlebar(tab)+`<main>${tab==='board'?board():`<div style="max-width:610px;margin:auto"><h2>看板外观</h2>${themePanel()}<p class="hint">设置仅保存在此浏览器。这份离线快照不联网，包含上课时间、姓名、课程、时长和进度。请妥善保管。</p></div>`}</main>`;
 window.scrollTo(0,keep?top:0)
}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const {do:k,v}=b.dataset;if(k==='tab'){tab=v;render()}else if(!onThemeAction(k,v))boardAction(k,v)});
root.addEventListener('compositionstart',boardSearch);
root.addEventListener('compositionend',boardSearch);
root.addEventListener('input',e=>{themeInput(e);boardSearch(e)});root.addEventListener('change',boardChange);
media.addEventListener('change',()=>{applyTheme();render(true)});applyTheme();render()
