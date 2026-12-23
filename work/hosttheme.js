// Dark mode for the host site only. No changes to saved preferences or browser extensions.
const HostTheme = (() => {
  const sheets = new WeakMap();
  const fallback = {
    bg:'#0d111a',panel:'#151c29',soft:'#202c3e',line:'#42536d',
    text:'#eff5ff',muted:'#b0c2db',accent:'#86bdff',ink:'#061827'
  };
  function rgb(c) { return c.slice(1).match(/../g).map(s=>parseInt(s,16)); }
  function luminance(c) {
    const [r,g,b]=rgb(c).map(n=>n/255).map(s=>s<=.04045?s/12.92:((s+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  function contrast(a,b) {
    const l=luminance(a), r=luminance(b);
    return (Math.max(l,r)+.05)/(Math.min(l,r)+.05);
  }
  function mix(a,b,k) {
    const back=rgb(b);
    return '#'+rgb(a).map((f,i)=>Math.round(f*(1-k)+back[i]*k).toString(16).padStart(2,'0')).join('');
  }
  function colors(input) {
    const p={...fallback};
    for(const k of Object.keys(p)) {
      const c=String(input?.[k] || '');
      if(/^#[0-9a-f]{6}$/i.test(c)) p[k]=c;
      else if(/^#[0-9a-f]{3}$/i.test(c)) p[k]='#'+c.slice(1).split('').map(s=>s+s).join('');
    }
    const surfaces=[p.bg,p.panel,p.soft];
    // An accent used as a filled button may need a lighter variant for text links.
    function legible(c) {
      for(let i=0; i<12 && surfaces.some(bg=>contrast(c,bg)<4.5); i++) c=mix(c,'#ffffff',.18);
      return c;
    }
    p.text=legible(p.text);
    p.muted=legible(p.muted);
    p.link=legible(p.accent);
    if(contrast(p.ink,p.accent)<4.5) p.ink=contrast('#ffffff',p.accent)>contrast('#000000',p.accent)?'#ffffff':'#000000';
    p.tint=mix(p.panel,p.accent,.13);
    p.hover=mix(p.accent,p.ink,.06);
    p.border=mix(p.line,p.text,.2);
    return p;
  }
  const rules=`
    html, body, #app, #app :where(.page,.lesson-page,main,.layout,.app-shell,.el-main) {
      background:var(--mxl-bg)!important;
    }
    #app :where(.page,.lesson-page,main,.topbar,header,.el-main),
    #app :where(h1,h2,h3,h4,.page-title,.title,.el-form-item__label):not(.lesson-card, .lesson-card *) {
      color:var(--mxl-text)!important;
    }
    #app :is(.topbar,.panel,.card,.box,.filters,.filter-bar,.search-bar,.form-card,.form-panel,
      .list-card,.stats-card,.table-card,.el-card,.summary-side,.lesson-panel,.lesson-form):not(.lesson-card,.lesson-card *) {
      background:var(--mxl-panel)!important;color:var(--mxl-text)!important;
      border-color:var(--mxl-line)!important; box-shadow:none!important;
    }
    #app :where(.subtitle,.sub,.muted,.desc,.count,.lf-hint,.hint,.el-pagination__total,
      .el-table__expand-icon,.el-select__caret,.el-input__icon):not(.lesson-card,.lesson-card *) {
      color:var(--mxl-muted)!important;
    }
    #app :is(a,.eyebrow,.kicker,.page-kicker):not(.lesson-card,.lesson-card *){color:var(--mxl-link)!important}
    #app .detail-head h2[data-en]::before,
    #app .topbar button.el-button.is-link{color:var(--mxl-link)!important}
    #app .card .filters label,
    #app .card .filter-actions,
    #app .card .filter-actions :is(span,strong,b),
    #app .el-table .el-table__expand-icon{color:var(--mxl-muted)!important}
    #app .el-table .cell .ptype{background:var(--mxl-tint)!important;color:var(--mxl-link)!important;border-color:var(--mxl-border)!important}
    #app .topbar button.el-button.is-plain{color:var(--mxl-text)!important;border-color:var(--mxl-border)!important;background:var(--mxl-soft)!important}
    #app .topbar button.el-button.is-plain:hover{border-color:var(--mxl-link)!important;color:var(--mxl-link)!important}
    #app .topbar :is(.who,.brand,.logo,nav a,a,.nav-item){color:var(--mxl-text)!important}
    #app .topbar :is(.active,.router-link-active,.router-link-exact-active,nav a:hover,.nav-item:hover) {
      color:var(--mxl-link)!important;background:var(--mxl-tint)!important;
    }
    #app :where(.pchip):not(.lesson-card *){background:var(--mxl-soft)!important;color:var(--mxl-muted)!important}
    #app :where(.pchip.proj-free):not(.lesson-card *){color:#83d9b8!important;background:#16352e!important}
    /* Element Plus teleports select lists, calendars, messages and dialogs to body. */
    body :is(.el-form,.el-select,.el-input,.el-textarea,.el-button,.el-table,.el-table__expanded-cell,
      .el-pagination,.el-radio-group,.el-checkbox,.el-dialog,.el-message-box,.el-drawer,.el-popper,
      .el-message,.el-notification,.el-card,.el-alert,.el-dropdown-menu,.el-picker-panel,.el-menu,.el-tabs,
      .el-tag,.el-link,.el-empty,.el-scrollbar,.el-loading-mask):not(.lesson-card,.lesson-card *) {
      color-scheme:dark;
      --el-bg-color:var(--mxl-panel);--el-bg-color-page:var(--mxl-bg);--el-bg-color-overlay:var(--mxl-panel);
      --el-text-color-primary:var(--mxl-text);--el-text-color-regular:var(--mxl-text);
      --el-text-color-secondary:var(--mxl-muted);--el-text-color-placeholder:var(--mxl-muted);
      --el-text-color-disabled:var(--mxl-muted);--el-disabled-text-color:var(--mxl-muted);
      --el-disabled-bg-color:var(--mxl-soft);--el-disabled-border-color:var(--mxl-line);
      --el-border-color:var(--mxl-border);--el-border-color-light:var(--mxl-line);
      --el-border-color-lighter:var(--mxl-line);--el-border-color-extra-light:var(--mxl-line);
      --el-border-color-dark:var(--mxl-border);--el-border-color-darker:var(--mxl-muted);
      --el-fill-color:var(--mxl-soft);--el-fill-color-light:var(--mxl-soft);
      --el-fill-color-lighter:var(--mxl-soft);--el-fill-color-blank:var(--mxl-panel);
      --el-fill-color-extra-light:var(--mxl-panel);--el-fill-color-dark:var(--mxl-line);
      --el-color-primary:var(--mxl-link);--el-color-primary-light-3:var(--mxl-link);
      --el-color-primary-light-5:var(--mxl-border);--el-color-primary-light-7:var(--mxl-line);
      --el-color-primary-light-8:var(--mxl-tint);--el-color-primary-light-9:var(--mxl-tint);
      --el-color-success:#8ce4b6;--el-color-success-light-8:#246047;--el-color-success-light-9:#16382d;
      --el-color-warning:#ffd28a;--el-color-warning-light-8:#704b29;--el-color-warning-light-9:#392b19;
      --el-color-danger:#ff9c9c;--el-color-danger-light-8:#6c3540;--el-color-danger-light-9:#401f29;
      --el-color-error:#ff9c9c;--el-color-error-light-8:#6c3540;--el-color-error-light-9:#401f29;
      --el-color-info:var(--mxl-muted);--el-color-info-light-8:var(--mxl-line);--el-color-info-light-9:var(--mxl-soft);
    }
    body .el-table:not(.lesson-card *) {
      --el-table-bg-color:var(--mxl-panel);--el-table-tr-bg-color:var(--mxl-panel);
      --el-table-text-color:var(--mxl-text);--el-table-header-text-color:var(--mxl-text);
      --el-table-row-hover-bg-color:var(--mxl-soft);--el-table-current-row-bg-color:var(--mxl-tint);
      --el-table-header-bg-color:var(--mxl-soft);--el-table-border-color:var(--mxl-line);
    }
    #app .el-table :is(th,td,.cell):not(.lesson-card *) {
      color:var(--mxl-text)!important;border-color:var(--mxl-line)!important;
    }
    #app .el-table :is(td,tr):not(.lesson-card *){background:var(--mxl-panel)!important}
    #app .el-table :is(th,tr:hover>td):not(.lesson-card *){background:var(--mxl-soft)!important}
    body :is(.el-select__wrapper,.el-input__wrapper,.el-textarea__inner,.el-popper.is-light,
      .el-select-dropdown,.el-picker-panel,.el-time-panel,.el-message-box,.el-dialog,.el-drawer,
      .el-dropdown-menu):not(.lesson-card *) {
      background-color:var(--mxl-panel)!important;color:var(--mxl-text)!important;border-color:var(--mxl-line)!important;
    }
    body .el-popper.is-light:not(.lesson-card *)>.el-popper__arrow::before {
      background:var(--mxl-panel)!important;border-color:var(--mxl-line)!important;
    }
    body :is(.el-input__inner,.el-select__input,.el-select__selected-item:not(.is-transparent),.el-radio__label,
      .el-dialog__title,.el-message-box__title,.el-textarea__inner,.el-select-dropdown__item,
      .el-dropdown-menu__item):not(.lesson-card *) {color:var(--mxl-text)!important}
    body :is(.el-input__inner,.el-textarea__inner):not(.lesson-card *)::placeholder{color:var(--mxl-muted)!important}
    body :is(.el-select__placeholder.is-transparent,.el-select-dropdown__item.is-disabled,.el-input.is-disabled .el-input__inner,
      .el-select__wrapper.is-disabled .el-select__selected-item):not(.lesson-card *){
      color:var(--mxl-muted)!important;-webkit-text-fill-color:var(--mxl-muted)!important
    }
    body :is(.el-select-dropdown__item.is-hovering,.el-dropdown-menu__item:focus):not(.lesson-card *) {background:var(--mxl-soft)!important}
    body :is(.el-select-dropdown__item.is-selected,.el-radio.is-checked .el-radio__label,
      .el-button.is-link,.el-button.is-text,.el-button--text,.el-pager li.is-active):not(.lesson-card *){color:var(--mxl-link)!important}
    body :is(.el-button--primary:not(.is-link,.is-text,.is-plain,.is-disabled),
      .el-pagination.is-background .el-pager li.is-active,.el-date-table td.current:not(.disabled) .el-date-table-cell__text):not(.lesson-card *){
      background:var(--mxl-accent)!important;border-color:var(--mxl-accent)!important;color:var(--mxl-ink)!important;
    }
    body .el-button--primary:not(.is-link,.is-text,.is-plain,.is-disabled,.lesson-card *):hover{background:var(--mxl-hover)!important}
    body .el-loading-mask:not(.lesson-card *){background:color-mix(in srgb,var(--mxl-panel) 78%,transparent)!important}
    body :where(.el-form,.el-pagination,.el-dialog,.el-popper) :focus-visible:not(.lesson-card *){
      outline:2px solid var(--mxl-link);outline-offset:2px;
    }
  `;
  function apply(palette,enabled,doc=document) {
    let style=sheets.get(doc);
    if(!enabled&&!style)return;
    let css='';
    if(enabled){
      const vars=Object.entries(colors(palette)).map(([k,v])=>'--mxl-'+k+':'+v+';').join('');
      css=':root{'+vars+'}\n'+rules;
      if(style?.isConnected&&style.textContent===css)return;
    }
    // Element Plus fades cell backgrounds separately from the text. Commit both
    // while transitions are off, even when removing the night stylesheet.
    const parent=doc.head||doc.documentElement;
    const cell=doc.querySelector('#app .el-table__body td')||doc.querySelector('#app .el-table th');
    const guard=cell&&doc.createElement('style');
    if(guard){
      guard.setAttribute('data-maxs-theme-swap','');
      guard.textContent='#app .el-table :is(th,td,tr,.cell):not(.lesson-card *){transition:none!important}';
      parent.appendChild(guard);
    }
    try{
      if(enabled){
        if(!style?.isConnected){
          style=doc.createElement('style');
          style.setAttribute('data-maxs-host-theme','night');
          parent.appendChild(style);
          sheets.set(doc,style);
        }
        style.textContent=css;
      }else{
        style.remove();
        sheets.delete(doc);
      }
      if(cell)void doc.defaultView?.getComputedStyle(cell).backgroundColor;
    }finally{
      guard?.remove();
    }
  }
  return {apply};
})();
