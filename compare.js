(() => {
  const keys = ['Strength','Agility','Stamina','Intellect','Spirit','Armor','Healing','SpellPower','Defense','Attack Power','Hit','Crit','Dodge','Expertise','Mana per 5 sec'];
  const labels = Object.fromEntries(keys.map(k => [k,k === 'Healing' ? 'Healing Power' : k === 'SpellPower' ? 'Spell Damage' : k]));
  const cache = new Map();
  const getId = link => link?.href.match(/item=(\d+)/)?.[1];
  const modal = document.createElement('dialog');
  modal.className = 'gear-dialog';
  modal.innerHTML = '<div class="gear-shell"><div class="gear-dialog-head"><div><span class="gear-kicker">СРАВНЕНИЕ ЭКИПИРОВКИ</span><h2>Предметы рядом</h2></div><button class="gear-close" type="button" aria-label="Закрыть">×</button></div><p class="gear-hint">Базовые данные Wowhead Forever. Чары, случайные свойства и бонусы комплектов в разнице не учитываются.</p><div class="gear-grid"><div class="gear-card" data-side="candidate"></div><div class="gear-card" data-side="current"></div></div><div class="gear-diff" aria-live="polite"></div></div>';
  document.body.append(modal);
  const close = () => modal.close();
  modal.querySelector('.gear-close').addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  let generation = 0;
  function safeText(markup) {
    const doc = new DOMParser().parseFromString(markup, 'text/html');
    doc.querySelectorAll('script,style,iframe,object').forEach(el => el.remove());
    doc.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    doc.querySelectorAll('td,th').forEach(el => { el.prepend(' '); el.append(' '); });
    doc.querySelectorAll('tr,table,div').forEach(el => { el.prepend('\n'); el.append('\n'); });
    return doc.body.textContent.split('\n').map(x => x.trim()).filter(Boolean).join('\n').split(/\n[^\n]+ \(0\/\d+\)/)[0].replace(/\nSell Price:.*$/s,'');
  }
  function stats(text) {
    const out = {};
    for (const key of keys.slice(0,6)) {
      const rx = key === 'Armor' ? /(?:^|\n)([\d,]+) Armor\b/i : new RegExp('\\+([\\d,]+) '+key+'\\b','i');
      const m = text.match(rx); out[key] = m ? Number(m[1].replaceAll(',','')) : 0;
    }
    for (const m of text.matchAll(/(?:^|\n)\+([\d,]+) Armor\b/gi)) out.Armor += Number(m[1].replaceAll(',',''));
    const both=text.match(/increases damage and healing done[^\n]*?up to\s+(\d+)/i);
    const heal=text.match(/increases healing done[^\n]*?up to\s+(\d+)/i);
    const damage=text.match(/damage done by up to\s+(\d+)/i);
    out.Healing=heal?Number(heal[1]):both?Number(both[1]):0;
    out.SpellPower=damage?Number(damage[1]):both?Number(both[1]):0;
    const patterns = {
      Defense: /(?:defense(?: skill)? (?:by\s*|\+)(\d+)|\+(\d+)\s+defense)/i,
      'Attack Power': /(?:attack power by\s*(\d+)|\+(\d+)\s+attack power)/i,
      Hit: /(?:chance to hit[^\n]*?by|hit chance by)\s*(\d+(?:\.\d+)?)%/i,
      Crit: /(?:chance (?:to get |for )?a critical strike[^\n]*?by|critical strike chance by)\s*(\d+(?:\.\d+)?)%/i,
      Dodge: /(?:chance to dodge[^\n]*?by|dodge chance by)\s*(\d+(?:\.\d+)?)%/i,
      Expertise: /expertise(?: skill| rating)? by\s*(\d+)/i,
      'Mana per 5 sec': /(?:restores|restore)\s*(\d+)\s*mana per 5 sec/i
    };
    for (const [key,pattern] of Object.entries(patterns)) { const match=text.match(pattern); out[key]=match ? Number.parseFloat(match[1] || match[2]) : 0; }
    return out;
  }
  async function fetchItem(id) {
    if (!cache.has(id)) cache.set(id, fetch('https://nether.wowhead.com/tooltip/item/'+encodeURIComponent(id)+'?dataEnv=16&locale=0').then(r => { if(!r.ok) throw Error('network'); return r.json(); }).then(d => { if(!d.tooltip) throw Error('missing'); return {text:safeText(d.tooltip),stats:stats(safeText(d.tooltip))}; }).catch(e => { cache.delete(id); throw e; }));
    return cache.get(id);
  }
  function itemCard(el,title,link) {
    el.replaceChildren();
    const heading=document.createElement('div'); heading.className='gear-label'; heading.textContent=title;
    const name=document.createElement('a'); name.href=link.href; name.target='_blank'; name.rel='noopener'; name.className='gear-name'; name.textContent=link.textContent.trim();
    const content=document.createElement('pre'); content.textContent='Загружаем характеристики…';
    el.append(heading,name,content); return content;
  }
  function showDiff(a,b,area) {
    const lines=keys.map(k => [k,a[k]-b[k]]).filter(([,v])=>v!==0);
    area.replaceChildren();
    const heading=document.createElement('strong'); heading.textContent='Разница распознанных характеристик'; area.append(heading);
    if (!lines.length) { const p=document.createElement('p'); p.textContent='Разницы в показанных базовых характеристиках нет. Эффекты предметов сравните отдельно.'; area.append(p); return; }
    const list=document.createElement('div'); list.className='gear-diff-list';
    for(const [key,value] of lines){const span=document.createElement('span');span.className=value>0?'gain':'loss';span.textContent=(value>0?'+':'')+value+(['Hit','Crit','Dodge'].includes(key)?'%':'')+' '+labels[key];list.append(span)} area.append(list);
  }
  function openComparison(candidate, equipped) {
    const token=++generation; const a=modal.querySelector('[data-side=candidate]'), b=modal.querySelector('[data-side=current]'), diff=modal.querySelector('.gear-diff');
    const candidateBody=itemCard(a,'ВЫБРАННЫЙ ПРЕДМЕТ',candidate);
    const currentBody=itemCard(b,'НАДЕТО',equipped[0]);
    if(equipped.length>1){const select=document.createElement('select'); select.setAttribute('aria-label','Выбрать надетый предмет'); equipped.forEach((link,i)=>{const opt=document.createElement('option');opt.value=i;opt.textContent=link.textContent.trim();select.append(opt)}); b.insertBefore(select,currentBody); select.addEventListener('change',()=>openComparison(candidate,[equipped[Number(select.value)],...equipped.filter((_,i)=>i!==Number(select.value))]));}
    diff.textContent=''; if (!modal.open) modal.showModal();
    Promise.all([fetchItem(getId(candidate)),fetchItem(getId(equipped[0]))]).then(([ca,cu])=>{if(token!==generation)return; candidateBody.textContent=ca.text;currentBody.textContent=cu.text;showDiff(ca.stats,cu.stats,diff)}).catch(()=>{if(token!==generation)return; candidateBody.textContent='Не удалось загрузить данные Wowhead. Откройте ссылку на предмет.';currentBody.textContent='Не удалось загрузить данные Wowhead. Откройте ссылку на предмет.';diff.textContent='Повторите попытку позже.'});
  }
  document.querySelectorAll('section[id] .equipped').forEach(panel => {
    const section=panel.closest('section'), equipped=[...panel.querySelectorAll('a')].filter(getId);
    if(section.id==='r15') { const note=document.createElement('small'); note.textContent='Для off-hand нужно сравнивать комплект 1H + off-hand с двуручным оружием целиком.'; panel.append(note); return; }
    section.querySelectorAll('tbody tr').forEach(row => {
      const candidate=row.querySelector('td:first-child a[href*="item="]');
      if(!candidate || !equipped.length) return;
      const button=document.createElement('button');button.type='button';button.className='compare-button';button.textContent='Сравнить';button.setAttribute('aria-label','Сравнить '+candidate.textContent.trim()+' с надетым');
      button.addEventListener('click',()=>openComparison(candidate,equipped));candidate.closest('td').append(button);
    });
  });
  document.querySelectorAll('[data-compare-item]').forEach(button => {
    button.addEventListener('click', () => {
      const candidate=button.closest('tr').querySelector('td:first-child a[href*="item="]');
      const equipped=document.createElement('a'); equipped.href='https://www.wowhead.com/forever/item='+button.dataset.compareItem; equipped.textContent=button.dataset.compareName;
      openComparison(candidate,[equipped]);
    });
  });
})();
