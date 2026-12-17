(() => {
  'use strict';
  const fa = document.documentElement.lang.toLowerCase().startsWith('fa');
  const label = fa ? 'جست‌وجوی محتوای سایت' : 'Search site content';
  const t = fa
    ? ['مثلاً: لوله و پروفیل','جست‌وجو','دست‌کم دو حرف بنویسید.','در حال بررسی مطالب سایت…','نتیجه‌ای پیدا نشد.',' بعضی صفحه‌ها در دسترس نبودند.']
    : ['For example: pipe and profile','Search','Enter at least two characters.','Checking site content…','No results found.',' Some pages were unavailable.'];
  const make = (name, value) => {
    const node = document.createElement(name);
    if (value) node.textContent = value;
    return node;
  };
  const tidy = value => String(value || '').replace(/\s+/g,' ').trim();
  const norm = value => value.normalize('NFKC').toLowerCase()
    .replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ۀة]/g,'ه')
    .replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15))
    .replace(/[\p{M}\u0640]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const packed = value => value.replace(/ /g,'');
  const copy = node => {
    if (!node) return '';
    const fragment = node.cloneNode(true);
    fragment.querySelectorAll('script,style,svg,noscript,nav,form,.back,button,header,footer').forEach(el => el.remove());
    const blocks = [...fragment.querySelectorAll('h1,h2,h3,h4,summary,p,li,td,figcaption')];
    return tidy(blocks.length ? blocks.map(el=>el.textContent).join(' ') : fragment.textContent);
  };
  const entries = new Map(), pages = new Map();
  function add(title, body, href) {
    title=tidy(title);
    if (title && !entries.has(href)) entries.set(href,{title,body,href,text:norm(body),key:norm(title)});
  }
  document.querySelectorAll('section.topic[id],#metas-about,#work-paths').forEach(section=>{
    add(section.querySelector('h2,h3')?.textContent,copy(section),'#'+section.id);
  });
  document.querySelectorAll('#services details').forEach(card=>{
    const anchor=(/^metas-service-\d+$/.test(card.id) ? card : card.querySelector('[id^="metas-service-"]'));
    if(anchor) add(card.querySelector('summary')?.textContent, copy(card),'#'+anchor.id);
  });
  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.getAttribute('href'),location.href);
    if (url.origin !== location.origin || !/\.html$/i.test(url.pathname) ||
        /\/(?:index|en-index|enindex\.html)\.html$/i.test(url.pathname)) continue;
    url.search=''; url.hash='';
    if(!pages.has(url.href)) {
      const title=tidy(link.textContent), body=copy(link.closest('article,li'));
      pages.set(url.href,{title,body});
    }
  }
  const style = make('style',`.metas-site-search{max-width:70rem;margin:.75rem auto 1rem;padding:0 1rem;box-sizing:border-box}.metas-site-search label{display:block;font-weight:700;margin-bottom:.3rem}.metas-site-search .search-row{display:flex;gap:.45rem;align-items:stretch}.metas-site-search input{flex:1;min-width:0;width:100%;padding:.55rem .65rem;font:inherit;border:1px solid #718398;border-radius:.45rem;color:#111827;background:white}.metas-site-search button{min-height:44px;padding:.45rem .8rem;border:1px solid #163b64;border-radius:.45rem;background:#163b64;color:white;font:inherit;cursor:pointer;white-space:nowrap}.metas-site-search :focus-visible{outline:2px solid #176a9b;outline-offset:2px}.metas-site-search [role=status]{margin:.35rem 0}.metas-site-search [role=status]:empty{margin:0}.metas-site-search ol{background:white;color:#111827;border:1px solid #c8d3df;border-radius:.45rem;margin:.45rem 0;padding:.6rem 2rem;max-height:24rem;overflow:auto}.metas-site-search li+li{margin-block-start:.45rem}.metas-site-search li a{color:#154678;font-weight:700}.metas-site-search li p{margin:0;font-size:.92em;overflow-wrap:anywhere}`);
  document.head.append(style);
  const form=make('form'), name=make('label',label), row=make('div'), input=make('input');
  const button=make('button',t[1]), status=make('div'), list=make('ol');
  form.className='metas-site-search'; form.setAttribute('role','search'); form.setAttribute('aria-label',label);
  name.htmlFor=input.id='metas-site-search-query'; input.type='search'; input.placeholder=t[0]; input.maxLength=100;
  button.type='submit'; row.className='search-row'; row.append(input,button);
  status.setAttribute('role','status'); status.setAttribute('aria-atomic','true');
  list.hidden=true; form.append(name,row,status,list);
  const mount=document.querySelector('.langbar')||document.querySelector('header');
  if(mount) mount.after(form); else document.body.prepend(form);
  let pageWork, failures=0, generation=0;
  function loadPages() {
    return pageWork ||= Promise.all([...pages].map(async ([href,fallback])=>{
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),6000);
      try {
        const response=await fetch(href,{credentials:'omit',signal:controller.signal});
        if(!response.ok) throw new Error('Article unavailable');
        const doc=new DOMParser().parseFromString(await response.text(),'text/html');
        add(doc.querySelector('h1')?.textContent || fallback.title || doc.title,copy(doc.querySelector('main,article')||doc.body),href);
      } catch {
        failures++;
        add(fallback.title, fallback.title, href);
      } finally { clearTimeout(timer); }
    }));
  }
  const noStop = term => !(fa ? ['و','از','به','در','با','که'] : ['the','and','for','of','to','in']).includes(term);
  function points(item,q,terms) {
    const joined=packed(item.key+' '+item.text);
    let result=0;
    for(const term of terms) {
      if(item.key.includes(term)) result+=9;
      else if(item.text.includes(term)) result+=2;
      else if(term.length>2 && joined.includes(term)) result++;
      else return 0;
    }
    return result+(item.key.includes(q)?18:item.text.includes(q)?7:0);
  }
  function excerpt(body,terms) {
    const parts=body.split(' ');
    const hit=parts.findIndex(w=>terms.some(term=>term.length>=3&&norm(w).includes(term)));
    const from=Math.max(0,hit-5), tail=parts.slice(from).join(' ');
    return (from?'…':'')+tail.slice(0,165)+(tail.length>165?'…':'');
  }
  function draw(q,terms,loading) {
    const all=[...entries.values()].map(item=>({item,rank:points(item,q,terms)})).filter(x=>x.rank>0).sort((a,b)=>b.rank-a.rank);
    list.replaceChildren();
    for(const {item} of all.slice(0,12)){
      const li=make('li'), a=make('a',item.title);
      a.href=item.href; li.append(a);
      if(item.body) li.append(make('p',excerpt(item.body,terms)));
      list.append(li);
    }
    list.hidden=!all.length;
    const count=fa ? all.length.toLocaleString('fa-IR')+' نتیجه' : all.length+(all.length===1?' result':' results');
    status.textContent=loading?t[3]:(all.length?count:t[4])+(failures?t[5]:'');
  }
  function clear(){list.replaceChildren();list.hidden=true;status.textContent='';}
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const id=++generation,q=norm(input.value), cleaned=q.split(' ').filter(x=>x.length>1);
    const terms=[...new Set(cleaned.filter(noStop))];
    if(!cleaned.length){clear();status.textContent=t[2];return;}
    const valid=terms.length?terms:cleaned;
    draw(q,valid,true); await loadPages(); if(generation===id) draw(q,valid,false);
  });
  input.addEventListener('input',()=>{generation++;clear();});
  form.addEventListener('keydown',e=>{if(e.key==='Escape'){generation++;clear();input.focus();}});
  list.addEventListener('click',e=>{if(e.target.closest('a')){generation++;setTimeout(clear,0);}});
})();
