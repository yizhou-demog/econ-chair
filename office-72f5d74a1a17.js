(function (root) {
  'use strict';

  const tabs = [
    ['market', '招聘市场', 'briefcase'], ['team', '本系团队', 'users'],
    ['ranking', '学者排名', 'chart'], ['honors', '年度荣誉', 'trophy']
  ];
  const channels=[['market','岗位推荐'],['applicants','主动应聘'],['rookies','应届博士'],['transfers','在职引才']];
  const dimensions = [
    ['overall', '综合'], ['teaching', '教学'], ['research', '研究'], ['mentoring', '指导']
  ];
  const memory = {
    tab: 'market', shortlist:[], need:'teaching', affordable:false, immediate:false, allFresh:false, allNominees:false, dimension: 'overall', scope: 'all', marketSort: 'price',
    rankPage: 0, transferPage: 0, allHonors: false, localHonors: false, filtersOpen: false
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => (
    {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]
  ));
  const num = value => Number.isFinite(value) ? value.toLocaleString('zh-CN', {maximumFractionDigits:1}) : '—';
  const text = (value, className = '') => '<span class="' + className + '">' + esc(value) + '</span>';
  const date = term => '第 ' + Math.ceil(term / 2) + ' 年' + (term % 2 ? '秋' : '春');
  const option = (value, label, current) => '<option value="' + esc(value) + '"' +
    (current === value ? ' selected' : '') + '>' + esc(label) + '</option>';
  const btn = (action, label, id = '', className = '') => '<button type="button" class="gp-btn ' + className +
    '" data-league-action="' + action + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';
  const note = message => '<p class="gp-help">' + esc(message) + '</p>';
  const portrait = (s, person, kind, retirement = false) => root.FaceCard.person(s, person, kind, {compact:true, retirement});
  const marketKind = row => row.kind === 'applicant' ? 'candidate' : 'scholar';
  function dossierHeading(s, row, kind) {
    const affiliation = [row.school, row.field, row.role].filter(Boolean).map(esc).join(' · ');
    return '<div class="lg-dossier-heading">' + root.FaceCard.avatar(s, row, kind) +
      '<div>' + root.FaceCard.caption(s, row, kind, {retirement:true}) + '<p>' + affiliation + '</p></div></div>';
  }
  function focus(tab) {
    const actual=({active:'applicants',promotions:'team',nomination:'honors'})[tab]||tab;
    if ([...tabs,...channels].some(([id]) => id === actual)) memory.tab = actual;
  }
  function empty(message) {
    return '<p class="lg-empty">' + esc(message) + '</p>';
  }
  function paging(total, perPage, prop, label) {
    const pages = Math.max(1, Math.ceil(total / perPage));
    memory[prop] = Math.max(0, Math.min(memory[prop], pages - 1));
    const page = memory[prop];
    return {
      start: page * perPage,
      controls: pages === 1 ? '' : '<nav class="lg-pager" aria-label="' + label + '分页">' +
        '<button class="gp-btn tight" data-league-action="prev" data-id="' + prop + '"' +
        (page === 0 ? ' disabled' : '') + '>上一页</button><span>' + (page + 1) + ' / ' + pages +
        '</span><button class="gp-btn tight" data-league-action="next" data-id="' + prop + '"' +
        (page + 1 >= pages ? ' disabled' : '') + '>下一页</button></nav>'
    };
  }
  function pageHeader(v, h) {
    const league = v.scholars, market = v.mobility;
    const current=channels.some(([key])=>key===memory.tab)?'market':memory.tab;
    return '<header class="lg-mast"><div><h1>师资与引才</h1></div>' +
      '<div class="lg-term">' + h.icon('calendar-days') + '第 ' + v.year + ' 年 · ' + esc(v.season) + '学期</div></header>' +
      '<div class="lg-budget"><span><small>可用经费</small> <b><strong>' + num(market.availableCash) + '</strong> 单位</b></span>' +
      '<span><small>空余教席</small> <b><strong>' + num(market.openSeats) + '</strong> 席</b></span>' +
      '<span><small>本期人才拨款</small> <b><strong>' + num(league.grant) + '</strong> 单位</b></span></div>' +
      '<nav class="lg-tabs" aria-label="学者市场分区">' + tabs.map(([id, label, icon]) =>
        '<button type="button" class="lg-tab' + (current === id ? ' on' : '') +
        '" aria-pressed="' + (current === id) + '" data-league-action="tab" data-id="' + id + '">' +
        h.icon(icon) + esc(label) + '</button>').join('') + '</nav>';
  }
  function sortChips() {
    return '<div class="lg-filterset" aria-label="排名维度">' + dimensions.map(([key, label]) =>
      '<button aria-pressed="' + (key === memory.dimension) + '" class="lg-chip' +
      (key === memory.dimension ? ' on' : '') + '" data-league-action="dimension" data-id="' + key + '">' +
      label + '榜</button>').join('') + '</div>';
  }
  function ranking(s,v) {
    const key = memory.dimension;
    const leagueRows = v.scholars.rows.filter(r => memory.scope === 'all' ||
      (memory.scope === 'local' ? r.local : !r.local)).sort((a,b) => a.ranks[key] - b.ranks[key]);
    const p = paging(leagueRows.length, 10, 'rankPage', '学者榜');
    const lines = leagueRows.slice(p.start, p.start + 10).map(r => '<tr class="' + (r.local ? 'lg-local' : '') + '">' +
      '<td class="lg-place">' + num(r.ranks[key]) + '</td><th scope="row" class="lg-name"><button class="lg-person" ' +
      'data-league-action="profile" data-id="' + esc(r.id) + '">' + portrait(s,r,'scholar') + '</button>' +
      '<small>' + esc(r.school) + ' · ' + esc(r.role) + '</small></th>' +
      dimensions.map(([k, label]) => '<td class="lg-score' + (k === key ? ' chosen' : '') +
        '" data-label="' + label + '">' + num(r[k]) + '</td>').join('') +
      '<td class="lg-table-end">' + (r.honor ? text(r.honor, 'lg-awardtag') : text(r.field, 'lg-field')) + '</td></tr>').join('');
    return '<section class="lg-section"><div class="lg-heading"><div><h2>学者排名</h2>' +
      note('点选学者姓名，查看个人业绩和引进条件。筛选本系时仍显示全榜名次。') +
      '</div><label class="lg-select">范围 <select data-lg-field="scope">' +
      [['all','全部院系'],['local','只看本系'],['external','只看外校']].map(([id,n]) => option(id,n,memory.scope)).join('') +
      '</select></label></div><div class="lg-toolbar">' + sortChips() + '<small>收录 ' + num(leagueRows.length) + ' 位学者</small></div>' +
      '<table class="lg-table"><thead><tr><th scope="col">名次</th><th scope="col">学者 / 院系</th>' +
      dimensions.map(([k,n]) => '<th scope="col"' + (k === key ? ' class="chosen" aria-sort="descending"' : '') + '>' + n + '</th>').join('') +
      '<th scope="col">荣誉 / 方向</th></tr></thead><tbody>' + lines + '</tbody></table>' +
      (!lines ? empty('当前筛选没有在职学者。') : '') + p.controls +
      '<details class="lg-rules"><summary>排名怎样计算？</summary><p>综合分由研究 40%、教学 30%、指导 30% 加权。每个单项的基础能力最多贡献 82 分，最近六学期的实际表现最多贡献 18 分。教学计入授课格，研究计入录用数量与代表作质量，指导计入有效指导和博士毕业。同分并列。榜单收录本系全体在职教师和各校具名学者。</p></details></section>';
  }
  function observationList(row) {
    return '<dl class="lg-signals">' + (row.observations || []).map(o =>
      '<div><dt>' + esc(o.label) + '</dt><dd><b>' + num(o.low) + '–' + num(o.high) + '</b>' +
      (o.evidence ? '<small>' + esc(o.evidence) + '</small>' : '') + '</dd></div>').join('') + '</dl>';
  }
  function trainees(s,v) {
    const list = v.mobility.trainees;
    if (!list.length) return '';
    return '<section class="lg-section"><div class="lg-heading"><div><h2>新进教师培养</h2>' +
      note('在入职后的培养期，排班会改变青年教师的能力。') + '</div>' +
      '<button class="gp-btn tight" data-route="schedule">调整排班</button></div><div class="lg-trainees">' +
      list.map(t => '<article><strong>' + portrait(s,v.scholars.rows.find(r=>r.id===t.id)||t,'scholar') + '</strong> <span>' + (t.remaining ? '培养期剩 '+num(t.remaining)+' 学期' : '已完成六学期培养') + '</span>' +
        '<p>累计成长　教学 +' + num(t.gains[0]) + '　研究 +' + num(t.gains[1]) + '　指导 +' + num(t.gains[2]) + '</p>' +
        (t.lastNote ? '<small>' + esc(t.lastNote) + '</small>' : '') + '</article>').join('') + '</div></section>';
  }
  function honors(s,v) {
    const league = v.scholars;
    const activeScholars = new Map(league.rows.map(r => [r.id,r]));
    const history = league.history.filter(r => !memory.localHonors || r.school === v.boardName);
    const years = [...new Set(history.map(r => r.year))].sort((a,b) => b-a);
    const shown = memory.allHonors ? years : years.slice(0,3);
    function awardRow(r) {
      const current=activeScholars.get(r.scholarId);
      const portrait=root.FaceCard.avatar({...s,term:r.term},current||{...r,id:r.scholarId},'scholar');
      const identity=portrait+esc(r.name);
      const person=current ? '<button class="lg-person" data-league-action="profile" data-id="'+esc(r.scholarId)+'">'+identity+'</button>' : '<b>'+identity+'</b>';
      return '<li><div><span class="lg-awardtag">'+esc(r.label)+'</span>'+person+'<span class="lg-school">'+esc(r.school)+'</span></div><p>'+esc(r.reason)+'</p></li>';
    }
    const archive = shown.map(y => '<section class="lg-awardyear"><h3>' + (y===0?'赴任前 · 个人履历':'第 ' + num(y) + ' 年') + '</h3><ul>' +
      history.filter(r => r.year === y).map(awardRow).join('') + '</ul></section>').join('');
    return '<section class="lg-section"><div class="lg-heading"><div><h2>年度人才荣誉</h2>' +
      note('每年春季在各校学者中评选。学系当期获得声望，人才拨款在获奖者任职期间随人发放。') +
      '</div>' + (!v.ended ? '<span class="lg-season">下次评选 · '+esc(date(league.nextTerm))+'</span>' : '') +
      '</div><div class="lg-tiers">' + league.tiers.map(t => '<article><h3>' + esc(t.label) + '</h3><p>' +
        esc(t.description) + '</p><strong>声望 +' + num(t.reputation) + '</strong> <span>拨款 +' + num(t.grant) +
        ' / 学期</span>' + (t.tier>=2 ? '<p>退休年龄延至 '+(t.tier===3?'70':'65')+' 岁</p>' : '') + '</article>').join('') + '</div><p class="lg-foot">每项每年最多 1 人。拨款持续 6 个学期，同一人同时持有多项时按最高有效拨款计。</p></section>' +
      '<section class="lg-section"><div class="lg-heading"><div><h2>历届获奖名单</h2></div><label class="lg-select">范围 <select data-lg-field="localHonors">' +
      option('all','全部院系',memory.localHonors?'local':'all') + option('local','获奖时在本系',memory.localHonors?'local':'all') +
      '</select></label></div>' + (archive || empty(memory.localHonors ? '尚无学者在本系任职时获奖。' : '首届获奖名单将在春季结算后公布。')) +
      (years.length > 3 ? btn('moreHonors', memory.allHonors ? '收起往届' : '查看全部 '+years.length+' 届','','tight') : '') + '</section>';
  }
  function team(s,v) {
    const local = v.scholars.rows.filter(row => row.local);
    if (!local.length) return '';
    return '<section class="lg-section"><div class="lg-heading"><div><h2>本系各项领跑者</h2>' +
      note('比较三项的全榜名次，可以看出下一个教席最值得补强的方向。') + '</div></div>' +
      '<div class="lg-leaders">' + dimensions.slice(1).map(([key,label]) => {
        const best = local.reduce((a,b) => a.ranks[key] <= b.ranks[key] ? a : b);
        return '<button data-league-action="profile" data-id="' + esc(best.id) + '"><small>' + label + '</small>' +
          root.FaceCard.avatar(s,best,'scholar')+'<strong>' + esc(best.name) + '</strong><span>全榜第 ' + num(best.ranks[key]) + ' 名</span></button>';
      }).join('') + '</div></section>';
  }
  function profileBody(s,row, marketRow) {
    const e = row.evidence;
    const details = row.honors.map(a => a.prior
      ? '<li><b>' + esc(a.label) + '</b> · 赴任前获评<br><small>' + esc(a.reason) + '</small></li>'
      : '<li><b>' + esc(a.label) + '</b> · ' + esc(date(a.term)) +
      '获评<br><small>拨款期 ' + esc(date(a.from)) + ' 至 ' + esc(date(a.until)) + '，每学期 ' + num(a.grant) + ' 单位</small></li>');
    return '<div class="lg-dialog">' + dossierHeading(s,row,'scholar') +
      '<div class="lg-profile-scores">' + dimensions.map(([key,label]) => '<div><small>' + label +
        '</small><strong>' + num(row[key]) + '</strong><span>第 ' + num(row.ranks[key]) + ' 名</span></div>').join('') +
      '</div><h3>近六学期业绩</h3><dl class="lg-facts"><div><dt>授课投入</dt><dd>' + num(e.courses) + ' 格</dd></div>' +
      '<div><dt>录用论文</dt><dd>' + num(e.papers) + ' 篇</dd></div><div><dt>毕业博士</dt><dd>' + num(e.graduates) +
      ' 人</dd></div><div><dt>代表作质量</dt><dd>' + (e.best ? num(e.best) : '暂无') + '</dd></div></dl>' +
      (row.incoming ? '<p class="gp-note">已签约，下学期从'+esc(row.school)+'调入本系。到岗前仍计入原校名册。</p>' : '') +
      (details.length ? '<h3>人才荣誉</h3><ul class="lg-awardlist">' + details.join('') + '</ul>' : '') +
      '<div class="dialog-actions">' + (row.local ?
        '<button class="btn" data-route="schedule">安排本系教师时间</button>' :
        marketRow ? btn('open','查看引进条件',row.id,'primary') :
        (row.incoming ? '' : text('本期暂无引进窗口。','lg-status'))) +
        '<button class="btn" data-main="close">关闭</button></div></div>';
  }
  function fieldSelect(field, label, row, value) {
    const low = field === 'fee' ? row.minFee : row.minSalary;
    const high = field === 'fee' ? row.maxFee : row.maxSalary;
    let choices = '';
    for (let n = low; n <= high; n++) choices += option(n, String(n) + ' 单位', value);
    return '<label class="lg-offer-field">' + label + '<select data-lg-offer="' + field + '">' + choices + '</select></label>';
  }
  function availableMarketRow(v,id) {
    return [...v.mobility.external,...v.mobility.fresh,...v.mobility.applicants].find(r => r.id === id);
  }
  function shortlistButton(row) {
    return btn('shortlist',memory.shortlist.includes(row.id)?'移出比较':'加入比较',row.id,'tight');
  }
  function netCost(row) {
    return row.suggestedFee + row.compensation + row.suggestedSalary * row.payTerms - row.scholarGrantDue;
  }
  function signalText(row, scholar, axis) {
    const obs = row.observations[axis];
    return obs ? num(obs.low) + '–' + num(obs.high) : num(scholar?.[dimensions[axis + 1][0]]);
  }
  function candidateSummary(s, row, scholar, axis, shortlistSize) {
    const kind = {fresh:'应届博士', applicant:'主动应聘', external:'在职学者'}[row.kind];
    const selected = memory.shortlist.includes(row.id);
    const source = row.kind === 'applicant' ? row.school.replace(/^主动应聘(?: · )?/, '') : row.school;
    const signal = dimensions[axis + 1][1] + (row.observations.length ? '预估' : '表现');
    return '<article class="lg-listrow lg-candidate' + (selected ? ' lg-selected' : '') + '">' +
      '<div class="lg-candidate-heading"><button class="lg-person" data-league-action="open" data-id="' + esc(row.id) +
      '">' + portrait(s,row,marketKind(row),true) + '</button><span class="lg-kind">' + esc(kind) + '</span><small>' + [source,row.field,row.bidder?row.bidder+(row.kind==='external'?'挽留':'竞聘'):''].filter(Boolean).map(esc).join(' · ') + '</small></div>' +
      '<div class="lg-list-strength"><small>' + esc(signal) + '</small><b>' + signalText(row, scholar, axis) + '</b></div>' +
      '<div class="lg-list-cost"><small>参考首付</small><b>' + num(row.suggestedFee + row.compensation) + '</b></div>' +
      '<div class="lg-net-cost"><small>' + num(row.payTerms) + ' 期净成本</small><b>' + num(netCost(row)) + '</b></div>' +
      '<div class="lg-candidate-actions">' + btn('open','档案与报价',row.id,'tight') + shortlistButton(row) +
      (selected && shortlistSize === 2 ? btn('compare','查看对比','','tight lg-compare-shortcut') : '') + '</div></article>';
  }
  function talentMarket(s,v) {
    const m=v.mobility, channel=memory.tab;
    let rows=channel==='transfers'?m.external:channel==='rookies'?m.fresh:channel==='applicants'?m.applicants:[...m.applicants,...m.fresh,...m.external];
    const axis={teaching:0,research:1,mentoring:2}[memory.need],publicRows=new Map(v.scholars.rows.map(r=>[r.id,r]));
    function signal(row){
      if(row.observations.length){const o=row.observations[axis];return (o.low+o.high)/2;}
      return publicRows.get(row.id)?.[memory.need]||0;
    }
    rows=rows.filter(r=>(!memory.affordable||r.suggestedFee+r.compensation<=m.availableCash+r.releasedReservation)&&
      (!memory.immediate||!r.blocked));
    if(channel==='market')rows=rows.filter(r=>r.status==='open'||r.status==='counter');
    rows=rows.slice().sort((a,b)=>signal(b)-signal(a)||a.suggestedFee+a.compensation-b.suggestedFee-b.compensation||a.id.localeCompare(b.id));
    if(channel==='market'){
      // A small actionable comparison across channels keeps a cheap lecturer visible alongside a star.
      rows=['applicant','fresh','external'].map(kind=>rows.find(r=>r.kind===kind)).filter(Boolean);
    }else if(channel==='rookies'&&!memory.allFresh)rows=rows.slice(0,3);
    const page=paging(rows.length,8,'transferPage','招聘市场');
    const shortlistSize = memory.shortlist.filter(id => availableMarketRow(v,id)).length;
    const filterSummary = [dimensions[axis + 1][1] + '优先', memory.affordable && '预算内', memory.immediate && '可报价'].filter(Boolean).join(' · ');
    const controls='<nav class="lg-toolbar lg-channels" aria-label="招聘渠道">'+channels.map(([id,label])=>'<button type="button" class="lg-chip '+(id===channel?'on':'')+'" aria-pressed="'+(id===channel)+'" data-league-action="tab" data-id="'+id+'">'+esc(label)+'</button>').join('')+'</nav>' +
      '<div class="lg-filter-tools"><button type="button" data-league-action="filters" data-id="" aria-expanded="'+memory.filtersOpen+'" aria-controls="lg-market-filters">筛选 · '+esc(filterSummary)+'</button>' +
      (shortlistSize ? btn('compare','对比 ('+shortlistSize+'/2)','','tight') : '')+'</div><div id="lg-market-filters" class="v6-filter'+(memory.filtersOpen?' lg-show-filters':'')+'"><label>补强方向 <select data-lg-field="need">'+dimensions.slice(1).map(([id,label])=>option(id,label,memory.need)).join('')+'</select></label><label><input type="checkbox" data-lg-field="affordable" '+(memory.affordable?'checked':'')+'> 预算内参考价</label><label><input type="checkbox" data-lg-field="immediate" '+(memory.immediate?'checked':'')+'> 本期可报价</label></div>';
    const title=channels.find(([id])=>id===channel)[1];
    return '<section class="lg-section lg-market"><div class="lg-heading"><h2>'+title+'</h2></div>'+controls+
      (channel==='market'?note('按补强方向，每个渠道推荐一人。'):'')+
      '<div class="lg-market-list">'+rows.slice(page.start,page.start+8).map(row=>candidateSummary(s,row, publicRows.get(row.id), axis, shortlistSize)).join('')+'</div>'+(rows.length?'':empty('当前条件没有匹配的人选。'))+page.controls+
      (channel==='rookies'?btn('allFresh',memory.allFresh?'只看推荐三人':'查看本届全部 '+m.fresh.length+' 人','','tight'):'')+'</section>';
  }
  function shortlist(s,v){
    const list=memory.shortlist.map(id=>availableMarketRow(v,id)).filter(Boolean);
    if(!list.length)return '';
    function detail(r){
      const signals=r.observations.length?r.observations.map(o=>o.label+' '+o.low+'–'+o.high).join(' / '):
        '在职表现：'+dimensions.slice(1).map(([k,n])=>n+' '+(v.scholars.rows.find(p=>p.id===r.id)?.[k]??'待核')).join(' / ');
      return '<article><h3>'+portrait(s,r,marketKind(r),true)+'</h3><small>'+esc(r.school)+' · '+esc(r.role)+'</small><p>'+esc(signals)+'</p><p>参考首付 '+num(r.suggestedFee+r.compensation)+' · 期薪 '+num(r.suggestedSalary)+' · '+num(r.payTerms)+' 期净成本 '+num(netCost(r))+'</p><p>最早到岗 '+esc(date(r.arrival))+'</p>'+btn('open','查看报价',r.id,'tight')+' '+shortlistButton(r)+'</article>';
    }
    return '<section class="lg-section lg-inline-comparison"><h2>并排比较</h2><div class="v6-compare">'+list.map(detail).join('')+(list.length===1?note('再选一位候选人来比较。'):'')+'</div></section>';
  }
  function compareTable(s,v, rows) {
    const scholars = new Map(v.scholars.rows.map(r => [r.id,r]));
    const fields = [
      ['研究方向', r => r.field], ...dimensions.slice(1).map(([, label], axis) =>
        [label, r => signalText(r, scholars.get(r.id), axis)]),
      ['发展潜质', r => r.observations[3] ? num(r.observations[3].low)+'–'+num(r.observations[3].high) : '—'],
      ['参考首付', r => num(r.suggestedFee+r.compensation)], ['每期薪资', r => num(r.suggestedSalary)],
      ['参考净成本', r => num(netCost(r))+' / '+num(r.payTerms)+' 学期'], ['预计到岗', r => date(r.arrival)]
    ];
    return '<div class="lg-dialog gp"><table class="lg-compare-table"><thead><tr><th scope="col">候选人</th>' +
      rows.map(r => '<th scope="col">'+portrait(s,r,marketKind(r),true)+'</th>').join('') + '</tr></thead><tbody>' +
      fields.map(([label, get]) => '<tr><th scope="row">'+esc(label)+'</th>'+rows.map(r=>'<td>'+esc(get(r))+'</td>').join('')+'</tr>').join('') +
      '<tr><th scope="row">聘约</th>'+rows.map(r=>'<td>'+btn('open','查看报价',r.id,'tight')+'</td>').join('')+'</tr></tbody></table>' +
      (rows.length===1?note('可再选一位候选人加入比较。'):'') + '</div>';
  }
  function staff(s,v){
    const cases=new Map(v.promotions.cases.map(c=>[c.id,c]));
    return '<section class="lg-section"><div class="lg-heading"><h2>本系团队</h2></div><div class="v6-staff">'+v.faculty.map(f=>{
      const c=cases.get(f.id),status=f.retention?.status||'稳固';
      const links=btn('profile','个人履历',f.scholarId||(f.alumId?'alum-'+f.alumId:f.id),'tight');
      const choices=c?.routes.filter(r=>r.met)||[];
      return '<article><h3>'+portrait(s,f,'faculty',true)+'</h3><p>'+esc(f.role)+' · '+esc(f.field)+' · 期薪 '+num(f.salary)+' · '+esc(status)+'</p>'+
        note(f.retention?.reason||'目前没有已记录的持续性压力。')+
        (f.v6PublicFile?'<details><summary>签约时的公开材料</summary><p>'+esc(f.v6PublicFile)+'</p></details>':'')+
        (c?'<p>晋升 · '+esc(c.reason)+' · 晋升后期薪 '+num(c.nextSalary)+(c.review?' · '+esc(c.review):'')+'</p><details><summary>查看三条业绩记录</summary>'+c.routes.map(r=>'<p>'+esc(r.label+' · '+r.detail)+'</p>').join('')+'</details>':'')+
        (c?.canNominate?choices.map(r=>btn('promote',r.label+'路径提名',f.id+'|'+r.label,'tight')).join(' '):'')+
        (status!=='稳固'&&!v.ended&&v.interventions>0?btn('retain','谈挽留条件',f.id,'tight'):'')+links+'</article>';
    }).join('')+'</div></section>'+trainees(s,v);
  }
  function nomination(s,v){
    const board=v.scholars.awardBoard;
    if(!board)return '';
    if(!v.mobility.spring)return '<section class="lg-section"><h2>春季推举</h2>'+note('春季可用一次主任介入推举一位已有业绩的学者。符合条件的教师均自动参评。')+'</section>';
    const candidates=memory.allNominees?board.candidates:board.candidates.slice(0,3);
    return '<section class="lg-section"><h2>本届推举</h2>'+note(board.chosen?'本届已推举 '+board.chosen.name+'。':board.open?'可用 1 次主任介入推举一人。其他合资格学者自动参评。':'本期介入已用完或评审已经结束。')+
      (candidates.length?candidates.map(p=>'<article class="lg-listrow"><div><strong>'+portrait(s,v.scholars.rows.find(r=>r.id===p.id)||p,'scholar')+'</strong><small>'+esc(p.tiers.join('、'))+'</small></div><p>录用 '+num(p.evidence.papers)+' 篇 · 授课 '+num(p.evidence.courses)+' 格 · 指导毕业 '+num(p.evidence.graduates)+' 人</p>'+
        (board.open?btn('nominate','推举 · 1 次介入',p.id,'tight'):'')+'</article>').join(''):empty('目前没有已满足荣誉条件的本系学者。'))+
      (board.candidates.length>3?btn('allNominees',memory.allNominees?'收起':'查看全部合资格者','','tight'):'')+'</section>';
  }
  function mount(container, state, v, h) {
    const bodies = { ranking: () => ranking(state,v) + team(state,v), team:()=>staff(state,v), honors:()=>nomination(state,v)+honors(state,v) };
    container.innerHTML = '<div class="gp lg">' + pageHeader(v,h) + (bodies[memory.tab]?bodies[memory.tab]():talentMarket(state,v)+shortlist(state,v)) + '</div>';
    const section = container.querySelector('.lg');
    function update(action) {
      const main = document.activeElement;
      action();
      h.refresh();
      if (main?.dataset?.lgField) container.querySelector('[data-lg-field="' + main.dataset.lgField + '"]')?.focus({preventScroll:true});
      else if (main?.dataset?.leagueAction) {
        const same = [...container.querySelectorAll('[data-league-action]')].find(b =>
          b.dataset.leagueAction === main.dataset.leagueAction && b.dataset.id === main.dataset.id && !b.disabled);
        (same || container.querySelector('.lg-pager button:not(:disabled)'))?.focus({preventScroll:true});
      }
    }
    function bindDialog(onClick) {
      const body = document.querySelector('#modal-body');
      const surface = body.querySelector('.lg-dialog');
      surface.addEventListener('click', ev => {
        const button = ev.target.closest('[data-league-action]');
        if (button && surface.contains(button)) onClick(button.dataset.leagueAction,button.dataset.id);
      });
      return body;
    }
    function profile(id) {
      const current = h.view();
      const row = current.scholars.rows.find(r => r.id === id);
      if (!row) return;
      h.openModal(row.name + ' · 学者档案', profileBody(state,row,availableMarketRow(current,id)));
      bindDialog((action,personId) => { if (action === 'open') offer(personId); });
    }
    function offer(id, previous, showEvidence) {
      const current = h.view(), m = current.mobility;
      const row = availableMarketRow(current,id);
      if (!row) { h.closeModal(); return; }
      const fresh = row.kind === 'fresh', file = row.kind!=='external';
      const terms = previous || (row.lastOffer ? {...row.lastOffer} : {fee:row.suggestedFee, salary:row.suggestedSalary,relief:0});
      const preview = () => root.AcademicMarket.previewRow(row,terms,m);
      const title = row.name + (fresh ? ' · 应届博士' : ' · 引进商谈');
      const done = row.status === 'signed' || row.status === 'closed';
      const report = row.notes ? '<p class="lg-offer-note">' + esc(row.notes) + '</p>' : '';
      const canSend = !done && !current.ended;
      const compactOffer = file && window.matchMedia('(max-width: 720px)').matches;
      const evidence = compactOffer
        ? '<details class="lg-dossier"' + (showEvidence ? ' open' : '') +
          '><summary>查看能力材料 · '+num(row.observations.length)+' 项观察</summary>'+report+observationList(row)+'</details>'
        : (file ? observationList(row) : '<div class="lg-inline">' + btn('profile','查看学者排名与业绩',id,'subtle tight') + '</div>');
      let scout = '';
      if (file && !done) {
        scout = '<div class="lg-scout"><span>' +
          esc(row.scouted ? '已完成面谈，以下为更新后的材料。' : (row.canScout ? '本期可亲自面谈，进一步核实候选人材料。' : row.scoutReason)) + '</span>' +
          (row.canScout ? btn('scout','面谈 · 1 次介入',id,'tight') : '') + '</div>';
      }
      h.openModal(title,'<div class="lg-dialog gp">' + dossierHeading(state,row,marketKind(row)) + (compactOffer ? '' : report) + scout + evidence +
        (row.counter ? '<p class="gp-note warn">对方回复 · ' + esc(row.counter) + '</p>' : '') +
        (canSend ? '<section class="lg-offer"><h3>拟定聘约</h3><div class="lg-offer-fields">' +
          fieldSelect('fee',fresh?'一次性签约费':'一次性安家费',row,terms.fee) +
          fieldSelect('salary','每学期薪资',row,terms.salary) +
          (row.maxRelief?'<label class="lg-offer-field">承诺减课<select data-lg-offer="relief">'+Array.from({length:row.maxRelief+1},(_,i)=>option(i,i+' 学期',terms.relief||0)).join('')+'</select></label>':'') + '</div><div class="lg-quote" aria-live="polite"></div>' +
          '<div class="dialog-actions"><button class="gp-btn" data-main="close">暂缓商谈</button>' +
          btn('send',row.needsVisit?'邀谈并报价 · 1 次介入':'送出聘约',id,'primary') + '</div></section>' :
          '<p class="gp-note">' + esc(row.status === 'signed' ? '聘约已签，一次性支付 '+num(terms.fee)+' 单位，下学期起薪 '+num(terms.salary)+' 单位。' : (row.blocked || '本次招聘已结束。')) + '</p>') + '</div>');
      function updateQuote(body) {
        if (!canSend) return;
        const q = preview();
        const blocked = row.blocked || q.blocked;
        const area = body.querySelector('.lg-quote');
        area.innerHTML = '<dl class="lg-quote-figures"><div><dt>签约后可用经费</dt><dd>' + num(m.availableCash + (row.releasedReservation || 0) - q.today) +
          '</dd></div><div><dt>含 '+num(q.payTerms)+' 学期薪资总成本</dt><dd>' + num(q.twoYearCost) + '</dd></div></dl>' +
          (q.scholarGrantDue ? '<p>其中，同期可转入人才拨款 '+num(q.scholarGrantDue)+' 单位。扣除拨款后的预计成本为 <b>'+num(q.netCost)+'</b> 单位。</p>' : '') +
          '<p>支付本人 '+num(terms.fee)+' · 原校补偿 '+num(row.compensation)+' · 起薪 '+esc(date(row.arrival))+' · 减课 '+num(terms.relief||0)+' 学期</p>'+
          '<p>' + esc('候选人意向 · ' + q.label) + '</p>' + (blocked ? '<p class="lg-blocked">' + esc(blocked) + '</p>' : '');
        const send = body.querySelector('[data-league-action="send"]');
        send.disabled = !!blocked;
        send.setAttribute('aria-disabled', String(!!blocked));
      }
      const body = bindDialog((action,personId) => {
        if (action === 'profile') return profile(personId);
        if (action === 'scout') {
          h.act('marketScout',{id:personId});
          offer(personId,terms,true);
        }
        if (action === 'send') {
          const result = h.act('marketOffer',{id:personId,fee:terms.fee,salary:terms.salary,relief:terms.relief||0});
          if (!result.ok) { offer(personId,terms); return; }
          const next = h.view();
          const updated = availableMarketRow(next,personId);
          if (updated?.status === 'counter') {
            offer(personId,terms);
          } else {
            h.openModal(row.name + ' · 聘约回执','<div class="lg-dialog">'+dossierHeading(state,updated||row,marketKind(row))+'<p>' + esc(result.message || '本次报价已记录。') +
              '</p><div class="dialog-actions"><button class="btn btn-primary" data-main="close">返回市场</button></div></div>');
          }
        }
      });
      if (canSend) {
        updateQuote(body);
        body.querySelector('.lg-offer-fields').addEventListener('change',ev => {
          const field = ev.target.dataset.lgOffer;
          if (field === 'fee' || field === 'salary' || field==='relief') {
            terms[field] = Number(ev.target.value);
            updateQuote(body);
          }
        });
      }
    }
    section.addEventListener('click',ev => {
      const b = ev.target.closest('[data-league-action]');
      if (!b) return;
      const action = b.dataset.leagueAction, id = b.dataset.id;
      if (action === 'profile') return profile(id);
      if (action === 'open') return offer(id);
      if (action === 'filters') return update(() => { memory.filtersOpen = !memory.filtersOpen; });
      if (action === 'compare') {
        const current = h.view(), rows = memory.shortlist.map(key=>availableMarketRow(current,key)).filter(Boolean);
        if (!rows.length) return;
        h.openModal('候选人对比', compareTable(state,current,rows));
        bindDialog((next,personId) => { if (next === 'open') offer(personId); });
        return;
      }
      if(action==='shortlist')update(()=>{
        memory.shortlist=memory.shortlist.filter(x=>availableMarketRow(v,x));
        if(memory.shortlist.includes(id))memory.shortlist=memory.shortlist.filter(x=>x!==id);
        else {if(memory.shortlist.length===2)memory.shortlist.shift();memory.shortlist.push(id);}
      });
      if(action==='allFresh')update(()=>{memory.allFresh=!memory.allFresh;});
      if(action==='allNominees')update(()=>{memory.allNominees=!memory.allNominees;});
      if(action==='nominate')h.act('marketNominate',{id});
      if(action==='promote'){const [fid,route]=id.split('|');h.act('nominate',{id:fid,route});}
      if(action==='retain'){
        h.openModal('主动挽留','<div class="lg-dialog"><p>消耗一次主任介入。可承诺下学期起调薪 1 单位，或接下来两个学期各锁定一格研究。</p>'+btn('raise','调薪',id)+' '+btn('relief','保留研究时间',id)+' <button data-main="close" class="btn">暂缓</button></div>');
        bindDialog(choice=>{if(h.act('marketRetention',{id,choice}).ok)h.closeModal();});
      }
      if(action==='tab'){
        focus(id);memory.transferPage=0;
        return h.navigate(id==='ranking'?'scholarTable':id==='honors'?'yearAwards':'league');
      }
      if (action === 'dimension') update(() => {memory.dimension = id; memory.rankPage = 0;});
      if (action === 'moreHonors') update(() => {memory.allHonors = !memory.allHonors;});
      if (action === 'prev' || action === 'next') {
        if (id === 'rankPage' || id === 'transferPage') update(() => { memory[id] += action === 'next' ? 1 : -1; });
      }
    });
    if(state.chair8 && memory.tab==='transfers' && state.office?.history.some(r=>r.code==='colleague8')){
      const c=v.mobility.external.find(x=>x.id==='league-r18-1'&&x.school==='栖霞大学'&&x.status==='open');
      if(c)section.querySelector('.lg-section')?.insertAdjacentHTML('afterbegin','<div class="notice">栖霞旧同事 · '+esc(c.name)+'　'+btn('open','查看引进条件',c.id,'tight')+'</div>');
    }
    section.addEventListener('change',ev => {
      const key = ev.target.dataset.lgField, value = ev.target.value;
      if(key==='need')update(()=>{memory.need=value;memory.transferPage=0;});
      if(key==='immediate'||key==='affordable')update(()=>{memory[key]=ev.target.checked;memory.transferPage=0;});
      if (key === 'scope') update(() => { memory.scope = value; memory.rankPage = 0; });
      if (key === 'marketSort') update(() => { memory.marketSort = value; memory.transferPage = 0; });
      if (key === 'localHonors') update(() => { memory.localHonors = value === 'local'; });
    });
  }
  root.LeagueUI = {mount,focus};
})(globalThis);

;/* chair module */
/* The yearbook holds actual career records. Example stories never enter a player's collection. */
(function (root) {
  'use strict';
  const prefix = 'econ-chair-yearbook-v6/';
  const gameTitle = '这个经济系，交给你了';
  const credits = '作者：yizhou_demog · 仅供娱乐';
  const cache = new Map();
  const unsaved = new Set();
  let currentView = {career: '', shelf: 'achievements'};
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const date = term => term === 0 ? '接任前' : '第' + Math.ceil(term / 2) + '年' + (term % 2 ? '秋' : '春');
  const strings = (s, n = 600) => typeof s === 'string' ? s.slice(0, n) : '';
  const termOf = n => Number.isInteger(n) && n >= 0 && n <= 50 ? n : 0;
  const stamp = value => Number.isSafeInteger(value) && value > 0 ? value : Date.now();
  const list = a => Array.isArray(a) ? a : [];
  function evidence(items) {
    return list(items).filter(e => e && typeof e.text === 'string' && e.text)
      .map(e => ({term:termOf(e.term), text:strings(e.text)}));
  }
  function combineEvents(...sets) {
    const seen = new Set();
    return sets.flat().filter(e => {
      const key = e.term + '|' + e.text;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => a.term - b.term);
  }
  function cleanAward(a) {
    if (!a || !strings(a.id, 100) || !strings(a.title, 100)) return null;
    return {id:strings(a.id, 100), title:strings(a.title, 100), term:termOf(a.term), evidence:evidence(a.evidence)};
  }
  function cleanRecord(r) {
    if (!r || !strings(r.id, 180)) return null;
    const outcome = cleanAward(r.outcome);
    if (outcome) outcome.reason = strings(r.outcome.reason);
    return {id:strings(r.id, 180), first:stamp(r.first), updated:stamp(r.updated), term:termOf(r.term),
      scenario:strings(r.scenario, 30), decision:strings(r.decision, 50), outcome,
      achievements:list(r.achievements).map(cleanAward).filter(Boolean),
      endings:list(r.endings).map(cleanAward).filter(Boolean), results:evidence(r.results)};
  }
  function union(a, b) {
    const byId = new Map(a.map(item => [item.id, item]));
    for (const item of b) if (!byId.has(item.id)) byId.set(item.id, item);
    return Array.from(byId.values());
  }
  function merge(old, record) {
    if (!old) return record;
    const recent = record.outcome && (!old.outcome || record.updated >= old.updated) ||
      !old.outcome && record.term >= old.term ? record : old;
    return {...recent, first:Math.min(old.first, record.first), achievements:union(old.achievements, record.achievements),
      endings:union(old.endings, record.endings)};
  }
  function getStored(id) {
    try {return cleanRecord(JSON.parse(root.localStorage.getItem(prefix + id)));} catch {return null;}
  }
  function storeRecord(record) {
    const saved = getStored(record.id);
    const previous = saved ? merge(cache.get(record.id), saved) : cache.get(record.id);
    const merged = merge(previous, record);
    cache.set(merged.id, merged);
    try {
      const key = prefix + merged.id;
      const json = JSON.stringify(merged);
      if (root.localStorage.getItem(key) !== json) root.localStorage.setItem(key, json);
      unsaved.delete(merged.id);
    } catch {unsaved.add(merged.id);}
  }
  function allCareers() {
    try {
      for (let i = 0; i < root.localStorage.length; i++) {
        const key = root.localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        const stored = getStored(key.slice(prefix.length));
        if (stored) cache.set(stored.id, merge(cache.get(stored.id), stored));
      }
    } catch { /* Session-only play. */ }
    return Array.from(cache.values()).sort((a, b) => a.first - b.first);
  }
  function archiveExport() {return {version:1, careers:allCareers()};}
  function archiveImport(payload) {
    if (payload?.version !== 1 || !Array.isArray(payload.careers)) return;
    for (const item of payload.careers) {
      const record = cleanRecord(item);
      if (record && (record.outcome || record.achievements.length || record.endings.length)) storeRecord(record);
    }
  }
  function actualRecord(s, h) {
    const results = list(s.assessments).map(a => ({term:a.term, text:'第' + a.cycle +
      '届学科评估封存，位列第' + a.rank + '名，获' + a.grade + '档。'}));
    return cleanRecord({id:h.careerId, term:s.term, scenario:s.v6Scenario, decision:s.ending,
      achievements:h.achievements.filter(a => a.earned), endings:h.endings.filter(a => a.earned),
      outcome:h.outcome, results, first:Date.now(), updated:Date.now()});
  }
  function remember(s, model) {
    if (!s || !root.Honors) return;
    const h = model || root.Honors.view(s);
    const record = actualRecord(s, h);
    if (!record || (!record.outcome && !record.achievements.length && !record.endings.length)) return;
    const cached = cache.get(record.id);
    if (cached && !unsaved.has(record.id) && record.term === cached.term && record.outcome?.id === cached.outcome?.id &&
        record.achievements.every(a => cached.achievements.some(x => x.id === a.id)) &&
        record.endings.every(a => cached.endings.some(x => x.id === a.id))) return;
    storeRecord(record);
  }
  function recordsHTML(items) {
    const lines = combineEvents(evidence(items));
    if (!lines.length) return '';
    return '<ol class="hc-events">' + lines.map(e => '<li><span>' + date(e.term) +
      '</span><p>' + escape(e.text) + '</p></li>').join('') + '</ol>';
  }
  const action = (id, name, primary = false) => '<button type="button" class="hc-button' +
    (primary ? ' hc-primary' : '') + '" data-hc="' + id + '">' + escape(name) + '</button>';
  const collectionCount = (careers, key) => new Set(careers.flatMap(r => r[key].map(x => x.id))).size;
  function awardCard(a, isRoute, h, ended, careers) {
    const earned = a.earned;
    const previous = careers.find(r => r.id !== h.careerId && r[isRoute ? 'endings' : 'achievements'].some(x => x.id === a.id));
    const status = earned ? '本任获得' : isRoute && a.eligible && !ended ? '任满可获' : previous ? '历届已获' : '未获得';
    const pinned = isRoute && h.pinned === a.id && !ended;
    const pin = isRoute && !ended ? '<button class="hc-button" data-hc="pin" data-item="' +
      escape(pinned ? '' : a.id) + '">' + (pinned ? '取消置顶' : '设为办系志向') + '</button>' : '';
    return '<details class="hc-card' + (earned ? ' hc-earned' : '') + '"><summary><span class="hc-class">' +
      escape(isRoute ? a.style : status) + '</span><strong>' + escape(a.title) + '</strong><small>' +
      (isRoute ? (pinned ? '已置顶 · ' : '') + status : earned ? date(a.term) : '查看条件') +
      '</small></summary><div class="hc-detail"><p>' + escape(a.condition) + '</p>' +
      (isRoute && a.progress ? '<p class="hc-note">' + escape(a.progress) + '</p>' : '') +
      (earned ? recordsHTML(a.evidence) : '') +
      (previous ? '<p class="hc-note">此前获于' + (previous.scenario === 'rebuild' ? '弱系重建' : '东岭主任') +
        '任期 · ' + date(previous[isRoute ? 'endings' : 'achievements'].find(x => x.id === a.id).term) + '</p>' : '') +
      pin + '</div></details>';
  }
  function archiveCards(careers, h) {
    if (!careers.length) return '<p class="hc-empty">取得第一项成就，或完成第一段任期后，这里会留下一份档案。</p>';
    return '<div class="hc-archive">' + careers.slice().reverse().map(r => {
      const index = careers.findIndex(x => x.id === r.id) + 1;
      return '<details class="hc-archive-card"><summary><div><small>' + (r.id === h.careerId ? '本局' : '历届') +
        ' · 第' + index + '份档案 · ' + date(r.term) + '</small><strong>' +
        escape(r.outcome?.title || (r.scenario === 'rebuild' ? '弱系重建履历' : '主任任内履历')) +
        '</strong></div><span>' + (r.achievements.length + r.endings.length) +
        ' 项</span></summary><div class="hc-detail">' +
        (r.outcome ? '<p>' + escape(r.outcome.reason) + '</p>' : '') +
        [r.achievements, r.endings].map((group, i) => !group.length ? '' : '<h4>' + (i ? '卸任题词' : '任内成就') +
          '</h4>' + group.map(a => '<details class="hc-archive-award"><summary>' + escape(a.title) +
            ' <small>· ' + date(a.term) + '</small></summary>' + recordsHTML(a.evidence) + '</details>').join('')).join('') +
        (r.outcome ? recordsHTML(r.outcome.evidence) + '<button class="hc-button" data-hc="read" data-item="' +
          escape(r.id) + '">翻开交接卡</button>' : '') + '</div></details>';
    }).join('') + '</div>';
  }
  function mount(container, s, v, helpers) {
    const h = v.honors || root.Honors.view(s);
    remember(s, h);
    const careers = allCareers();
    if (currentView.career !== h.careerId) currentView = {career:h.careerId, shelf:'achievements'};
    const shelf = currentView.shelf;
    const achievements = h.achievements.filter(a => a.earned).length;
    const titles = h.endings.filter(a => a.earned).length;
    const pinned = h.endings.find(a => a.id === h.pinned);
    const tabs = [['achievements','任内成就',achievements + '/' + h.achievements.length],
      ['endings','圆满结局',titles + '/' + h.endings.length], ['archive','历届收藏',careers.length + ' 局']];
    const labels = tabs.map(([key, label, count]) => '<button class="hc-tab" type="button" data-hc="shelf" data-item="' + key +
      '" aria-pressed="' + (key === shelf) + '">' + label + ' <small>' + count + '</small></button>').join('');
    let cards;
    if (shelf === 'archive') {
      cards = '<p class="hc-note">本机已收藏 ' + collectionCount(careers, 'achievements') + ' / ' + Math.max(h.achievements.length,careers.some(c=>c.achievements.some(a=>a.id==='qixia'))?9:8) +
        ' 项经营成就、' + collectionCount(careers, 'endings') + ' / ' + h.endings.length + ' 种圆满结局。随游戏存档一起导出。</p>' +
        archiveCards(careers, h);
    } else {
      cards = (shelf === 'endings' ? '<p class="hc-note">完成二十五年任期后，同时满足的题词都会入册。展开题词可查看获得条件。</p>' : '') +
        '<div class="hc-grid">' + h[shelf].map(a => awardCard(a, shelf === 'endings', h, s.ended, careers)).join('') + '</div>';
    }
    const focus = s.ended ? action('ending', '翻开本局交接卡', true) :
      '<div class="hc-focus"><label for="hc-aim">本任办系志向</label><select id="hc-aim" data-hc="pin-select">' +
      '<option value="">自由经营</option>' + h.endings.map(a => '<option value="' +
        escape(a.id) + '"' + (a.id === h.pinned ? ' selected' : '') + '>' + escape(a.title) + '</option>').join('') +
      '</select>' + (pinned?.progress ? '<small>' + escape(pinned.progress) + '</small>' : '') + '</div>';
    let introduction = '翻开任内成就，可以看到自己当时怎样分配了教师的时间、经费和教席。';
    if (s.ended) introduction = '本任系务已交回。翻开交接卡，选一件任内往事留给下一任。';
    else if (s.term === 1) introduction = '东岭经济系的钥匙交到你手上了。这一任，你最想办成哪件事？';
    container.innerHTML = '<section class="hc-shell"><header class="hc-header"><div><span class="hc-eyebrow">' +
      (s.ended ? '任期封存' : '东岭大学经济系 · ' + date(s.term)) +
      '</span><h1>主任履历</h1><p>' + introduction + '</p></div>' + focus +
      '</header>' + (h.firstTerm > 1 ? '<p class="hc-save-note">此任期由旧版续接。已补录能从旧档核实的荣誉，从' +
        date(h.firstTerm) + '起保留完整的成就证据。</p>' : '') +
      (unsaved.size ? '<p class="hc-save-note" role="status">浏览器未能写入全部履历。可以在存档设置里导出，保留本次会话的收藏。</p>' : '') +
      '<nav class="hc-tabs" aria-label="履历分类">' + labels + '</nav>' + cards + '</section>';
    const panel = container.querySelector('.hc-shell');
    function pin(id) { helpers.act('honorPin', {id}); }
    panel.addEventListener('change', e => {
      if (e.target.dataset.hc === 'pin-select') pin(e.target.value);
    });
    panel.addEventListener('click', e => {
      const btn = e.target.closest('button[data-hc]');
      if (!btn) return;
      if (btn.dataset.hc === 'shelf') {
        currentView.shelf = btn.dataset.item;
        mount(container, s, v, helpers);
        container.querySelector('[data-hc="shelf"][aria-pressed="true"]')?.focus({preventScroll:true});
      } else if (btn.dataset.hc === 'pin') pin(btn.dataset.item);
      else if (btn.dataset.hc === 'ending') helpers.navigate('ending');
      else if (btn.dataset.hc === 'read') {
        const record = careers.find(c => c.id === btn.dataset.item);
        if (record) showDossier(container, record, null, helpers, () => mount(container, s, v, helpers));
      }
    });
  }
  function timeline(record, coverId) {
    const cover = record.endings.find(e => e.id === coverId);
    const core = evidence(cover?.evidence?.length ? cover.evidence : record.outcome?.evidence);
    const extra = evidence(record.results).slice(-1).concat(
      evidence(record.achievements.at(-1)?.evidence).slice(-1),
      evidence(record.results).slice(0, 1));
    const events = combineEvents(core);
    for (const fact of extra) {
      if (events.length >= 3) break;
      if (!events.some(e => e.term === fact.term && e.text === fact.text)) events.push(fact);
    }
    events.sort((a, b) => a.term - b.term);
    return events.length <= 3 ? events : [events[0], events[Math.floor(events.length / 2)], events.at(-1)];
  }
  function wrapLines(ctx, text, width) {
    const lines = [];
    let part = '';
    for (const ch of Array.from(text)) {
      if (ch === '\n' || part && ctx.measureText(part + ch).width > width) {
        lines.push(part);
        part = '';
      }
      if (ch !== '\n') part += ch;
    }
    if (part) lines.push(part);
    return lines;
  }
  function cardImage(title, record, fact) {
    const canvas = document.createElement('canvas');
    const width = canvas.width = 920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const sans = '"PingFang SC","Microsoft Yahei",sans-serif';
    const serif = '"Songti SC","STSong",serif';
    const margin = 70, available = width - 2 * margin;
    const blocks = [
      {text:'《' + gameTitle + '》 · 东岭大学经济系主任交接档案', font:'500 24px ' + sans, color:'#536753', leading:38, after:46},
      {text:title, font:'bold 55px ' + serif, color:'#173e30', leading:72, after:26},
      {text:record.decision + '  ·  ' + date(record.term), font:'bold 26px ' + sans, color:'#6e542c', leading:44, after:4},
      {text:record.outcome.reason, font:'28px ' + sans, color:'#304a37', leading:46, after:40}
    ];
    if (fact) {
      blocks.push({text:date(fact.term) + '  ·  任期往事', font:'bold 23px ' + sans, color:'#73603f', leading:38, after:6},
        {text:fact.text, font:'30px ' + serif, color:'#243c30', leading:47, after:38});
    }
    let y = margin;
    for (const b of blocks) {
      ctx.font = b.font;
      b.lines = wrapLines(ctx, b.text, available);
      b.top = y;
      y += b.lines.length * b.leading + b.after;
    }
    canvas.height = Math.max(580, y + margin + 35);
    ctx.fillStyle = '#fbf9ef'; ctx.fillRect(0, 0, width, canvas.height);
    ctx.fillStyle = '#204d3a'; ctx.fillRect(0, 0, width, 15);
    ctx.strokeStyle = '#b4aa8b'; ctx.lineWidth = 2;
    ctx.strokeRect(30, 32, width - 60, canvas.height - 64);
    ctx.textBaseline = 'top';
    for (const b of blocks) {
      ctx.fillStyle = b.color; ctx.font = b.font;
      b.lines.forEach((line, index) => ctx.fillText(line, margin, b.top + index * b.leading));
    }
    ctx.fillStyle = '#56674f'; ctx.font = '22px ' + sans;
    ctx.fillText(credits, margin, canvas.height - 85);
    return canvas.toDataURL('image/png');
  }
  function saveCard(title, record, fact, helpers) {
    try {
      const data = cardImage(title, record, fact);
      if (!data) throw Error();
      const link = document.createElement('a');
      link.download = gameTitle + '-' + title.replace(/[\\/:*?"<>|]/g, '') + '-履历卡.png';
      link.href = data; document.body.append(link); link.click(); link.remove();
      helpers.toast('已生成 PNG 履历卡');
    } catch {helpers.toast('这个浏览器无法生成图片，可复制分享文字');}
  }
  async function shareCard(title, record, fact, helpers) {
    const lines = ['《' + gameTitle + '》', '东岭大学经济系 · ' + title, date(record.term) + ' · ' + record.decision,
      record.outcome.reason, fact && (date(fact.term) + ' · ' + fact.text), credits].filter(Boolean);
    const url = document.querySelector('meta[property="og:url"]')?.content || '';
    const message = {title:gameTitle + ' · ' + title, text:lines.join('\n')};
    if (url && /^https?:\/\//.test(url)) message.url = url;
    if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(message))) {
      try {await navigator.share(message);return;}
      catch (err) {if (err?.name === 'AbortError') return;}
    }
    const words = [message.text, message.url].filter(Boolean).join('\n');
    try {await navigator.clipboard.writeText(words);helpers.toast('履历卡文字已复制');}
    catch {
      helpers.openModal('复制这份任期记录', '<label class="hc-copy-label" for="hc-copy">履历卡文字</label>' +
        '<textarea class="hc-copy-text" readonly id="hc-copy">' + escape(words) + '</textarea>');
      document.querySelector('#hc-copy')?.select();
    }
  }
  function showDossier(container, r, live, helpers, back, selected) {
    const requested = selected || r.outcome.id;
    const cover = r.endings.find(e => e.id === requested);
    const title = cover?.title || r.outcome.title;
    const events = timeline(r, requested);
    let shareIndex = events.length - 1;
    const coverSelect = r.endings.length > 1 ? '<label class="hc-cover-picker">封面题词<select data-hc="cover">' +
      r.endings.map(e => '<option value="' + escape(e.id) + '"' + (e.id === requested ? ' selected' : '') +
        '>' + escape(e.title) + '</option>').join('') + '</select></label>' : '';
    const chooseFact = events.length > 1 ? '<label class="hc-cover-picker">分享卡上的往事<select data-hc="fact">' +
      events.map((e, index) => '<option value="' + index + '"' + (index === shareIndex ? ' selected' : '') +
        '>' + date(e.term) + ' · ' + escape(Array.from(e.text).slice(0, 20).join('')) +
        (Array.from(e.text).length > 20 ? '…' : '') + '</option>').join('') + '</select></label>' : '';
    const recent = r.achievements.slice(-3);
    const signed = r.endings.map(e => e.title);
    const next = live?.next;
    const farewell = r.decision === '五届圆满卸任'
      ? '二十五年前，你接过了东岭经济系的钥匙。今天，轮到你把它交给下一任。'
      : '校方将另聘系主任。交还钥匙前，你可以从这段任期里选一件往事，写进交接卡。';
    container.innerHTML = '<section class="hc-shell hc-dossier"><article class="hc-sheet">' +
      '<div class="hc-letterhead"><span>东岭大学经济系</span><span>主任交接档案</span></div><header>' +
      '<p class="hc-eyebrow">' + escape(r.decision) + ' · ' + date(r.term) + '</p><h1>' + escape(title) + '</h1>' +
      '<p class="hc-reason">' + escape(r.outcome.reason) + '</p><p>' + farewell + '</p></header>' +
      (events.length ? '<section class="hc-facts"><h2>任期里发生的事</h2>' + recordsHTML(events) + '</section>' : '') +
      (signed.length > 1 ? '<p class="hc-signatures"><strong>本局题词</strong> ' + signed.map(escape).join('　·　') + '</p>' : '') +
      (recent.length ? '<p class="hc-signatures"><strong>任内成就</strong> ' + recent.map(a => escape(a.title)).join('　·　') + '</p>' : '') +
      '</article><section class="hc-share"><h2>留下这张交接卡</h2><div class="hc-field-row">' +
      coverSelect + chooseFact + '</div><div class="hc-actions">' + action('png', '保存履历卡', true) +
      action('share', '分享文字') + action('review', back ? '返回历届收藏' : '回看这一局') + '</div></section>' +
      (live ? '<section class="hc-replay"><h2>同一开局再试</h2>' +
        (next ? '<p>' + escape(next.choice) + '</p>' + action('replay-next', '换个打法 · ' + next.title, true) : '') +
        action('replay', '从同一开局重新上任') + '</section>' : '') + '</section>';
    const panel = container.querySelector('.hc-dossier');
    panel.addEventListener('change', e => {
      if (e.target.dataset.hc === 'fact') shareIndex = Number(e.target.value);
      if (e.target.dataset.hc !== 'cover') return;
      if (live) helpers.act('honorCover', {id:e.target.value});
      else showDossier(container, r, null, helpers, back, e.target.value);
    });
    panel.addEventListener('click', e => {
      const button = e.target.closest('button[data-hc]');
      if (!button) return;
      switch (button.dataset.hc) {
      case 'png': saveCard(title, r, events[shareIndex], helpers); break;
      case 'share': shareCard(title, r, events[shareIndex], helpers); break;
      case 'review': if (back) back(); else helpers.review(); break;
      case 'replay-next': helpers.replay(next.id); break;
      case 'replay': helpers.replay(''); break;
      }
    });
  }
  function ending(container, s, v, helpers) {
    const h = v.honors || root.Honors.view(s);
    if (!h.outcome) return mount(container, s, v, helpers);
    remember(s, h);
    showDossier(container, actualRecord(s, h), h, helpers, null);
    if(s.chair8){
      const prof=root.Profile8.normalize(s.chair8);
      const published=s.papers.filter(p=>p.leadId==='f2'&&p.stage==='录用').length;
      const graduates=s.alumni.filter(d=>d.mentorId==='f2').length;
      const age=Math.floor((s.term+80)/2);
      container.querySelector('.hc-sheet header')?.insertAdjacentHTML('afterend',
       '<button class="legacy8" data-main="dossier8">'+root.Profile8.avatar(prof,age)+
       '<span><b>'+escape(prof.name)+'　·　'+escape(prof.field)+'</b><small>40 岁赴任　/　'+age+' 岁交接</small>'+
       '<small>主笔录用 '+published+' 篇　指导博士毕业 '+graduates+' 人</small></span>'+helpers.icon('chevron-right')+'</button>');
    }
  }
  root.HonorsUI = {mount, ending, remember, exportArchive:archiveExport, importArchive:archiveImport};
})(globalThis);

;/* chair module */
(() => {
'use strict';
const routes=[
 ['home','系务总览','layout-dashboard'],['schedule','排班与科研','calendar-days'],['league','师资与引才','briefcase'],['students','博士培养','graduation-cap'],['finance','财务与声望','wallet'],['ranking','评估与学界','trophy']
];
const archivePages=['ranking','scholarTable','yearAwards','history','honors','ending'];
const paths={
 'layout-dashboard':'M3 3h7v7H3z M14 3h7v10h-7z M3 14h7v7H3z M14 17h7v4h-7z',
 'calendar-days':'M3 6h18v15H3z M7 3v6m10-6v6M3 11h18M7 15h2m3 0h2m3 0h1',
 'users':'M15 20v-2c0-3-2-5-6-5s-6 2-6 5v2m15-7c2 .5 3 2 3 5v2 M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0m4-3a3 3 0 0 1 0 6',
 'graduation-cap':'m2 9 10-5 10 5-10 5L2 9zm4 3v5c4 3 8 3 12 0v-5m4-3v7',
 'flask-conical':'M9 3h6m-5 0v6L4 19c-.5 1 0 2 2 2h12c2 0 2.5-1 2-2L14 9V3M7 15h10',
 'wallet':'M3 7l13-4 2 4M3 7h18v14H3z M21 12h-6v5h6m-4-2.5h1',
 'trophy':'M8 3h8v6c0 4-2 6-4 6s-4-2-4-6V3zm0 3H3c0 4 1 6 6 6m7-6h5c0 4-1 6-6 6m-3 3v4m-5 2h10m-8-2h6',
 'archive':'M3 4h18v4H3z M5 8v13h14V8m-10 4h6','book-open':'M12 6C9 3 5 3 2 4v14c4-1 7-1 10 2 3-3 6-3 10-2V4c-3-1-7-1-10 2zm0 0v14',
 'share':'M12 16V3m-5 5 5-5 5 5M5 12v8h14v-8',
 'settings':'M4 7h9m4 0h3M4 17h3m4 0h9 M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m-5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 'cloud-check':'M6 18c-5-1-5-8 0-9 1-6 11-7 13 0 4 0 5 6 2 8m-13-3 3 3 6-6',
 'check':'m4 12 5 5L20 6','check-circle':'M21 11a9 9 0 1 1-5-8m-9 9 3 3 10-10',
 'x':'m6 6 12 12M18 6 6 18','play':'M7 4l13 8-13 8z',
 'inbox':'M4 5h16l2 9v6H2v-6l2-9zm-2 9h6l2 3h4l2-3h6',
 'chevron-right':'m9 5 7 7-7 7','chevron-down':'m5 9 7 7 7-7',
 'book':'M4 4h14v16H5a2 2 0 0 1 0-4h13M4 4v14','file-text':'M5 3h9l5 5v13H5z M14 3v6h5m-11 4h8m-8 4h7',
 'clock':'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-9-5v5l3 2',
 'landmark':'M2 8l10-5 10 5H2zm2 12h16M2 22h20M6 10v8m6-8v8m6-8v8',
 'clipboard-list':'M7 5H4v16h16V5h-3m-9-2h8v4H8z M8 12h8m-8 4h6',
 'flag':'M4 21V3c5-3 10 3 16 0v10c-6 3-11-3-16 0','chart':'M4 3v18h17M8 16v-4m5 4V8m5 8V5',
 'mail':'M3 5h18v14H3z M3 6l9 7 9-7','pen':'m4 16-1 5 5-1 13-13-4-4L4 16zm10-10 4 4',
 'briefcase':'M3 7h18v13H3z M8 7V4h8v3m-13 6c5 3 13 3 18 0',
 'info':'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-9-1v6m0-10v1','library':'M3 3h4v18H3zm7 0h4v18h-4zm6 2 3-1 4 16-3 1z',
 'plus':'M12 5v14M5 12h14','circle':'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 'bell':'M5 17c2-3 2-4 2-7a5 5 0 1 1 10 0c0 3 0 4 2 7H5zm5 3c1 1 3 1 4 0'
};
const aliases={calendar:'calendar-days',award:'trophy',school:'landmark',user:'users',coins:'wallet',layers:'archive',folder:'archive',briefcaseBusiness:'briefcase',clipboard:'clipboard-list',file:'file-text',bookOpen:'book-open',banknote:'wallet','book-marked':'book','bar-chart-3':'chart','chart-no-axes-column-increasing':'chart','building-2':'landmark','notebook-pen':'pen',cap:'graduation-cap'};
function icon(n){return '<svg class="i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[n]||paths[aliases[n]]||paths.circle)+'"/></svg>'}
function esc(t){return String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function tplIcons(container){container.querySelectorAll('i[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon))}
function fmt(n){return Number.isFinite(Number(n))?Number(n).toLocaleString('zh-CN',{maximumFractionDigits:1}):'—'}
const key='econ-chair-career-v8', previousKey='econ-chair-career-v4', legacyKey='econ-chair-career-v2.1', main=document.querySelector('#workspace'),modal=document.querySelector('#modal');
let state, page='home', toastTimer, saveOK=true, previousFocus, resetMission='balanced';
const newSeed=()=>Math.floor(Math.random()*2147483646)+1;
function valid(s){if(!s||typeof s!=='object'||s.version>8)return false;try{const v=Game.view(s);return Number.isInteger(v.term)&&v.term>=1&&v.term<=50&&Array.isArray(v.faculty)&&Array.isArray(v.students)&&Array.isArray(v.rankings)&&Number.isFinite(v.cash)&&Array.isArray(v.reports)}catch{return false}}
function restore(){
 for(const name of [key,'econ-chair-career-v7','econ-chair-career-v6',previousKey,legacyKey]){
   try{
     const raw=localStorage.getItem(name);
     if(!raw)continue;
     const entry=JSON.parse(raw);
     if(entry.format===1&&valid(entry.state))return entry.state;
   }catch{}
 }
 return null;
}
function save(){if(window.HonorsUI)HonorsUI.remember(state);try{localStorage.setItem(key,JSON.stringify({format:1,state}));saveOK=true}catch{saveOK=false}renderSave()}
function renderSave(){document.querySelector('#saved').innerHTML='<span class="saved-label">'+icon(saveOK?'cloud-check':'info')+(saveOK?'本机已存档':'仅本次会话')+'</span>'}
function toast(msg){if(!msg)return;const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600)}
function openModal(title,html){
 clearTimeout(toastTimer);document.getElementById('toast').classList.remove('show');
 const box=modal.querySelector('.dialog'), body=document.getElementById('modal-body');
 if(modal.hidden)previousFocus=document.activeElement;
 document.getElementById('modal-title').textContent=title;
 body.innerHTML=html;
 const actions=body.lastElementChild;
 const hasFooter=!!actions?.classList.contains('dialog-actions');
 body.classList.toggle('with-sheet-footer',hasFooter);
 if(hasFooter){
   const content=document.createElement('div');
   content.className='sheet-scroll';
   while(body.firstChild!==actions)content.append(body.firstChild);
   body.prepend(content);
 }
 modal.hidden=false;
 document.body.style.overflow='hidden';
 box.scrollTop=0;body.scrollTop=0;
 box.focus({preventScroll:true});
}
function closeModal(){if(modal.hidden)return;modal.hidden=true;document.body.style.overflow='';if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true})}
function act(type,payload={}){const result=Game.act(state,type,payload);if(result.ok){if(['slot','resetPlan'].includes(type))undo7=null;save();render()}if(type!=='advance'){toast(result.message||(result.ok?'已更新安排':'当前无法执行'))}return result}
function linkButton(id,title,i,current,extra=''){
 return '<button class="navitem '+extra+(current?' active':'')+'" data-route="'+id+'" '+(current?'aria-current="page"':'')+'>'+icon(i)+esc(title)+'</button>';
}
function nav(v){
 const active=archivePages.includes(page)?'ranking':page;
  const mail=document.querySelector('.unread7');
  mail.hidden=!v.office.issue;
  if(!mail.hidden)mail.title='待答复 · '+v.office.issue.title;
  document.querySelector('.topbar').classList.toggle('hasmail7',!mail.hidden);
 document.querySelector('#navbar').innerHTML=routes.map(([id,title,i])=>linkButton(id,title,i,active===id)).join('');
 const quick=[['home','总览','layout-dashboard'],['schedule','排班','calendar-days'],['league','人才','briefcase'],['students','博士','graduation-cap']];
 const inMore=['finance','ranking'].includes(active);
 document.querySelector('#mobilenav').innerHTML=quick.map(([id,title,i])=>linkButton(id,title,i,active===id)).join('')+'<button class="navitem '+(inMore?'active':'')+'" '+(inMore?'aria-current="page"':'')+' data-main="more" aria-haspopup="dialog">'+icon('layers')+'更多</button>';
 const next=document.getElementById('work-advance');
 next.hidden=page==='home';
 next.innerHTML=icon(v.ended?'archive':'play')+'<span>'+(v.ended?'任期履历':'结算本期')+'</span>';
 document.querySelector('.topbar').classList.toggle('in-workbench',page!=='home');
 const strip=document.querySelector('#subnav');
 strip.hidden=!archivePages.includes(page);
 strip.innerHTML=strip.hidden?'':[['ranking','学科评估'],['scholarTable','学者排名'],['yearAwards','年度人才荣誉'],['history','历届纪要'],['honors','成就与结局'],...(state.ended?[['ending','离任交接']]:[])].map(([id,label])=>'<button class="gp-tab '+(id===page?'on':'')+'" data-route="'+id+'" aria-pressed="'+(id===page)+'">'+label+'</button>').join('');
}
function navigate(id){
 if(id==='research')id='schedule';
 if(id==='people')id='league';
 if(!routes.some(r=>r[0]===id)&&!archivePages.includes(id))return;
 if(id==='ending'&&!state.ended)id='honors';
 if(id==='scholarTable')LeagueUI.focus('ranking');
 if(id==='yearAwards')LeagueUI.focus('honors');
 closeModal();page=id;render();window.scrollTo({top:0,behavior:'instant'});
}
function replay(route){
 if(!state.ended)return;
 const seed=state.seed,mode=state.mode;
 const options={profile:state.chair8,scenario:route==='rebuild'?'rebuild':state.v6Scenario,difficulty:state.v6Difficulty,jointTraining:state.jointTraining};
 HonorsUI.remember(state);undo7=null;state=Game.create(seed,mode,options);
 if(route)Game.act(state,'honorPin',{id:route});
 save();navigate('home');toast('系办钥匙交到你手里了，上一任履历已收藏。');
}
const helpers={act,navigate,openModal,closeModal,refresh:()=>render(),icon,esc,state:()=>state,view:()=>Game.view(state),toast,persist:save,replay,review:()=>navigate('history')};
function more(){
 const v=Game.view(state);
 const upcoming=v.season==='秋季'?['students','本届基础课','book-open','courses']:['students','春季求职季','graduation-cap','market'];
 const escRoute=([id,label,i,focus])=>'<button class="desk-link" data-route="'+id+'"'+(focus?' data-focus="'+focus+'"':'')+'>'+icon(i)+label+'</button>';
 const tools=[...(state.chair8?[['dossier8','我的档案','user']]:[]),['settings','存档设置','settings'],['share','分享试玩','share'],['guide','玩法手册','book-open']];
 const links=[['research','论文项目','file-text','paper'],upcoming,['finance','财务与声望','wallet'],['ranking','学科评估','landmark'],['honors','成就与结局','trophy'],['history','学期纪要','archive']];
 openModal('更多工作台','<div class="desk-links">'+links.map(escRoute).join('')+'</div><div class="desk-tools">'+tools.map(([id,label,i])=>'<button class="desk-link" data-main="'+id+'">'+icon(i)+label+'</button>').join('')+'</div><p class="desk-meta">'+icon(saveOK?'cloud-check':'info')+(saveOK?'本机已存档':'进度仅在本次会话中')+' · 作者：yizhou_demog · 仅供娱乐</p>');
}
function admissionsAvailable(v){return !v.ended&&v.admissionOpen&&!v.finance.frozen&&v.cash>=1&&v.students.length<22&&v.admissionSeats.remaining>0&&v.applicants.some(a=>a.status==='open')}
const campusArt7="\u003csvg xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" aria-hidden=\"true\" viewBox=\"0 0 1100 320\" preserveAspectRatio=\"xMaxYMid meet\">\n \u003cdefs>\n \u003clinearGradient id=\"sky7\" x2=\"0%\" y2=\"100%\">\u003cstop stop-color=\"#3858a0\"/>\u003cstop offset=\".27\" stop-color=\"#8f88c0\"/>\u003cstop offset=\".55\" stop-color=\"#f9a18f\"/>\u003cstop offset=\".72\" stop-color=\"#ffd486\"/>\u003cstop offset=\"1\" stop-color=\"#ffd49d\"/>\u003c/linearGradient>\n \u003clinearGradient id=\"dusk7\" x2=\"100%\" y2=\"8%\">\u003cstop stop-color=\"#18254a\"/>\u003cstop offset=\".17\" stop-color=\"#1c2b54\"/>\u003cstop offset=\".31\" stop-color=\"#263762\" stop-opacity=\".92\"/>\u003cstop offset=\".53\" stop-color=\"#303975\" stop-opacity=\".08\"/>\u003cstop offset=\".67\" stop-color=\"#221e5b\" stop-opacity=\"0\"/>\u003c/linearGradient>\n \u003clinearGradient id=\"glass7\" x2=\"0%\" y2=\"100%\">\u003cstop stop-color=\"#ed8b5b\"/>\u003cstop offset=\"1\" stop-color=\"#ffe590\"/>\u003c/linearGradient>\n \u003clinearGradient id=\"wall7\" x2=\"0%\" y2=\"100%\">\u003cstop stop-color=\"#d67155\"/>\u003cstop offset=\"1\" stop-color=\"#86475a\"/>\u003c/linearGradient>\n \u003clinearGradient id=\"shadow7\" x2=\"0%\" y2=\"100%\">\u003cstop stop-color=\"#864053\"/>\u003cstop offset=\"1\" stop-color=\"#45355a\"/>\u003c/linearGradient>\n \u003cradialGradient id=\"glow7\">\u003cstop stop-color=\"#ffdd86\" stop-opacity=\".85\"/>\u003cstop offset=\"1\" stop-color=\"#ffb67f\" stop-opacity=\"0\"/>\u003c/radialGradient>\n \u003cg id=\"w7\">\u003cpath fill=\"#4d3453\" d=\"M0 28V7a7 7 0 0 1 14 0v21\"/>\u003cpath d=\"M2 28V8a5 5 0 0 1 10 0v20\" fill=\"url(#glass7)\"/>\u003cpath fill=\"none\" stroke=\"#9b5450\" stroke-width=\"1.3\" d=\"M7 2v26M0 11h14M0 20h14\"/>\u003cpath d=\"M-2 28h18v2H-2\" fill=\"#efad78\"/>\u003c/g>\n \u003cg id=\"u7\">\u003cpath fill=\"#33315a\" d=\"M0 28V7a7 7 0 0 1 14 0v21\"/>\u003cpath d=\"M2 28V8a5 5 0 0 1 10 0v20\" fill=\"#65618a\"/>\u003cpath fill=\"none\" stroke=\"#423255\" stroke-width=\"1.3\" d=\"M7 2v26M0 11h14M0 20h14\"/>\u003cpath d=\"M-2 28h18v2H-2\" fill=\"#b87a74\"/>\u003c/g>\n \u003cg id=\"lamp7\">\u003cpath d=\"M-2 0h4L1-39h-2\" fill=\"#142044\"/>\u003cpath fill=\"#222340\" d=\"M-4 0h8v-4h-8zm1-37h6l2-12-5-4-5 4\"/>\u003ccircle cy=\"-44\" r=\"18\" fill=\"url(#glow7)\"/>\u003cpath fill=\"#ffedb5\" d=\"M-3-48h6l-1 9h-4\"/>\u003c/g>\n \u003cg id=\"birch7\">\u003ccircle cx=\"0\" cy=\"-50\" r=\"31\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"27\" cy=\"-50\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"22\" cy=\"-34\" r=\"7\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"8\" cy=\"-24\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-8\" cy=\"-24\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-22\" cy=\"-34\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-27\" cy=\"-50\" r=\"10\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-22\" cy=\"-66\" r=\"5\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-8\" cy=\"-76\" r=\"6\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"8\" cy=\"-76\" r=\"6\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"22\" cy=\"-66\" r=\"10\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-24\" cy=\"-42\" r=\"21\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"-6\" cy=\"-42\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-31\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-18\" cy=\"-25\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-30\" cy=\"-25\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-39\" cy=\"-31\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-42\" cy=\"-42\" r=\"9\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-39\" cy=\"-53\" r=\"11\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"-30\" cy=\"-59\" r=\"5\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"-18\" cy=\"-59\" r=\"6\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-53\" r=\"10\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"23\" cy=\"-40\" r=\"18\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"39\" cy=\"-40\" r=\"9\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"36\" cy=\"-31\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"28\" cy=\"-25\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"18\" cy=\"-25\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"10\" cy=\"-31\" r=\"10\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"7\" cy=\"-40\" r=\"5\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"10\" cy=\"-49\" r=\"7\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"18\" cy=\"-55\" r=\"11\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"28\" cy=\"-55\" r=\"8\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"36\" cy=\"-49\" r=\"11\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"-13\" cy=\"-70\" r=\"20\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-70\" r=\"5\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-60\" r=\"10\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-8\" cy=\"-53\" r=\"5\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-18\" cy=\"-53\" r=\"7\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-27\" cy=\"-60\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-30\" cy=\"-70\" r=\"10\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-27\" cy=\"-80\" r=\"8\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"-18\" cy=\"-87\" r=\"9\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"-8\" cy=\"-87\" r=\"9\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-80\" r=\"9\" fill=\"#9c4050\" opacity=\"1\"/>\u003ccircle cx=\"16\" cy=\"-62\" r=\"17\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"31\" cy=\"-62\" r=\"9\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"28\" cy=\"-53\" r=\"5\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"21\" cy=\"-48\" r=\"8\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"11\" cy=\"-48\" r=\"10\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-53\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-62\" r=\"6\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-71\" r=\"8\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"11\" cy=\"-76\" r=\"9\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"21\" cy=\"-76\" r=\"7\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"28\" cy=\"-71\" r=\"7\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-84\" r=\"13\" fill=\"#853955\" opacity=\"1\"/>\u003ccircle cx=\"15\" cy=\"-84\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"13\" cy=\"-77\" r=\"6\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"7\" cy=\"-73\" r=\"11\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-73\" r=\"9\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-5\" cy=\"-77\" r=\"5\" fill=\"#8e3a51\" opacity=\"1\"/>\u003ccircle cx=\"-7\" cy=\"-84\" r=\"9\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"-5\" cy=\"-91\" r=\"7\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-95\" r=\"7\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"7\" cy=\"-95\" r=\"11\" fill=\"#bd5043\" opacity=\"1\"/>\u003ccircle cx=\"13\" cy=\"-91\" r=\"9\" fill=\"#d65a37\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-58\" r=\"4\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"2\" cy=\"-48\" r=\"3\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"-6\" cy=\"-56\" r=\"5\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"3\" cy=\"-59\" r=\"5\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"-30\" cy=\"-39\" r=\"6\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-53\" r=\"4\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"-20\" cy=\"-61\" r=\"2\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"-14\" cy=\"-55\" r=\"3\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"14\" cy=\"-53\" r=\"4\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"21\" cy=\"-57\" r=\"4\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"23\" cy=\"-44\" r=\"8\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-26\" cy=\"-50\" r=\"3\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-24\" cy=\"-63\" r=\"10\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"12\" cy=\"-66\" r=\"10\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"-15\" cy=\"-36\" r=\"3\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"-32\" cy=\"-36\" r=\"4\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"15\" cy=\"-38\" r=\"3\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"10\" cy=\"-56\" r=\"7\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"29\" cy=\"-54\" r=\"2\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"-30\" cy=\"-55\" r=\"4\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"21\" cy=\"-43\" r=\"3\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-39\" r=\"5\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"26\" cy=\"-59\" r=\"8\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-21\" cy=\"-43\" r=\"4\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"-23\" cy=\"-40\" r=\"8\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"24\" cy=\"-55\" r=\"2\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"-28\" cy=\"-39\" r=\"3\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-7\" cy=\"-78\" r=\"2\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"21\" cy=\"-38\" r=\"3\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"30\" cy=\"-54\" r=\"10\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"7\" cy=\"-45\" r=\"8\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-77\" r=\"6\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"3\" cy=\"-75\" r=\"7\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"-6\" cy=\"-38\" r=\"6\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"19\" cy=\"-49\" r=\"7\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"4\" cy=\"-39\" r=\"7\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"-21\" cy=\"-59\" r=\"9\" fill=\"#f0843e\" opacity=\"1\"/>\u003ccircle cx=\"14\" cy=\"-37\" r=\"6\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"3\" cy=\"-55\" r=\"8\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"11\" cy=\"-38\" r=\"7\" fill=\"#b74646\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-46\" r=\"10\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"-24\" cy=\"-52\" r=\"4\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"29\" cy=\"-50\" r=\"8\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"1\" cy=\"-63\" r=\"6\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"0\" cy=\"-64\" r=\"8\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"12\" cy=\"-60\" r=\"5\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"24\" cy=\"-54\" r=\"5\" fill=\"#f5a341\" opacity=\"1\"/>\u003ccircle cx=\"-9\" cy=\"-54\" r=\"9\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-20\" cy=\"-47\" r=\"3\" fill=\"#dc6935\" opacity=\"1\"/>\u003ccircle cx=\"20\" cy=\"-69\" r=\"4\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"-10\" cy=\"-60\" r=\"3\" fill=\"#d55536\" opacity=\"1\"/>\u003ccircle cx=\"25\" cy=\"-40\" r=\"6\" fill=\"#f5a341\" opacity=\"1\"/>\u003cpath d=\"M-4 0L-2-39 -24-67 -2-46 0-77 3-47 23-64 3-40 5 0M-1-27L-31-46 -1-32\" fill=\"#432a46\" />\u003c/g>\u003cg id=\"pine7\">\u003cpath d=\"M0 0V-108L-11-75 -7-76 -19-54 -13-55 -24-33 -16-35 -28-13 -3-18 -3 0M0-108L12-76 6-77 19-56 13-57 22-34 17-36 27-13 3-18 3 0H0\" fill=\"#1f284b\" />\u003c/g>\u003c/defs>\u003crect x=\"0\" y=\"0\" width=\"1100\" height=\"320\" fill=\"url(#sky7)\" />\u003ccircle cx=\"444\" cy=\"19\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1018\" cy=\"11\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"435\" cy=\"20\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"426\" cy=\"32\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"964\" cy=\"104\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"653\" cy=\"98\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"417\" cy=\"69\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"974\" cy=\"47\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"510\" cy=\"35\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"791\" cy=\"96\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"897\" cy=\"31\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"530\" cy=\"46\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"461\" cy=\"9\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"531\" cy=\"24\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"684\" cy=\"40\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"862\" cy=\"64\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"1085\" cy=\"13\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"485\" cy=\"31\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"767\" cy=\"25\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"800\" cy=\"10\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"949\" cy=\"88\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"774\" cy=\"58\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"730\" cy=\"91\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"851\" cy=\"49\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"541\" cy=\"42\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"837\" cy=\"19\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1000\" cy=\"67\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"646\" cy=\"106\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"889\" cy=\"53\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1012\" cy=\"63\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"753\" cy=\"7\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"868\" cy=\"40\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1065\" cy=\"6\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"1054\" cy=\"4\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"809\" cy=\"77\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"927\" cy=\"83\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"731\" cy=\"67\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"1082\" cy=\"86\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"458\" cy=\"43\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"838\" cy=\"24\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"838\" cy=\"49\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"730\" cy=\"99\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"993\" cy=\"88\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"494\" cy=\"93\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"670\" cy=\"10\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"872\" cy=\"49\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"837\" cy=\"74\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"492\" cy=\"85\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"801\" cy=\"97\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.78\"/>\u003ccircle cx=\"1050\" cy=\"36\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"646\" cy=\"54\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1022\" cy=\"83\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1019\" cy=\"59\" r=\"0.9\" fill=\"#fff4c6\" opacity=\"0.38\"/>\u003ccircle cx=\"942\" cy=\"97\" r=\"0.6\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"1084\" cy=\"79\" r=\"1.1\" fill=\"#fff4c6\" opacity=\"0.56\"/>\u003ccircle cx=\"545\" cy=\"166\" r=\"159\" fill=\"url(#glow7)\" opacity=\"1\"/>\u003ccircle cx=\"545\" cy=\"166\" r=\"41\" fill=\"#fff1be\" opacity=\"1\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#f9b3a0\" transform=\"translate(448 91) scale(1.42 1.29)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#f8b4af\" transform=\"translate(503 59) scale(0.71 0.65)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#f7a197\" transform=\"translate(385 129) scale(1.32 1.20)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#ffc693\" transform=\"translate(476 154) scale(0.86 0.78)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#fda694\" transform=\"translate(837 67) scale(1.70 1.55)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#f9ad99\" transform=\"translate(921 82) scale(1.00 0.91)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#ffb090\" transform=\"translate(553 107) scale(1.42 1.29)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#ffa998\" transform=\"translate(677 87) scale(0.92 0.84)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#ffb297\" transform=\"translate(824 112) scale(2.40 2.18)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#ffcc9a\" transform=\"translate(537 173) scale(0.99 0.90)\" opacity=\".65\"/>\u003cpath d=\"M0 0 Q22 -3 31 -2 Q41 -12 57 -8 Q64 -7 68 -4 Q88 -4 100 0 Q68 2 0 0\" fill=\"#f6a1a1\" transform=\"translate(992 37) scale(1.60 1.45)\" opacity=\".65\"/>\u003cpath d=\"M-10-3 Q-4-5 0 0 Q4-6 11-6 Q4-4 0 3Q-3-1-10-3\" fill=\"#35315d\" transform=\"translate(610 61) scale(1.2)\"/>\u003cpath d=\"M-10-3 Q-4-5 0 0 Q4-6 11-6 Q4-4 0 3Q-3-1-10-3\" fill=\"#35315d\" transform=\"translate(637 74) scale(0.78)\"/>\u003cpath d=\"M-10-3 Q-4-5 0 0 Q4-6 11-6 Q4-4 0 3Q-3-1-10-3\" fill=\"#35315d\" transform=\"translate(648 49) scale(0.64)\"/>\u003cpath d=\"M-10-3 Q-4-5 0 0 Q4-6 11-6 Q4-4 0 3Q-3-1-10-3\" fill=\"#35315d\" transform=\"translate(585 79) scale(0.54)\"/>\u003cpath d=\"M-10-3 Q-4-5 0 0 Q4-6 11-6 Q4-4 0 3Q-3-1-10-3\" fill=\"#35315d\" transform=\"translate(895 41) scale(0.66)\"/>\u003cpath d=\"M200 212L332 143 421 163 467 187 481 181 532 202 626 162 673 182 759 151 823 172 900 184 1042 118 1100 163V320H200Z\" fill=\"#9e7090\" transform=\"translate(0 0)\"/>\u003cpath d=\"M200 212L332 143 421 163 467 187 481 181 532 202 626 162 673 182 759 151 823 172 900 184 1042 118 1100 163V320H200Z\" fill=\"#795886\" transform=\"translate(0 30)\"/>\u003crect x=\"300\" y=\"205\" width=\"27\" height=\"57\" fill=\"#63507b\" />\u003crect x=\"303\" y=\"211\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"308\" y=\"211\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"313\" y=\"211\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"317\" y=\"215\" width=\"29\" height=\"47\" fill=\"#63507b\" />\u003crect x=\"320\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"325\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"330\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"334\" y=\"217\" width=\"16\" height=\"45\" fill=\"#63507b\" />\u003crect x=\"337\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"342\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"347\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"351\" y=\"226\" width=\"14\" height=\"36\" fill=\"#63507b\" />\u003crect x=\"354\" y=\"232\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"359\" y=\"232\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"364\" y=\"232\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"368\" y=\"209\" width=\"18\" height=\"53\" fill=\"#63507b\" />\u003crect x=\"371\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"376\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"381\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"385\" y=\"203\" width=\"20\" height=\"59\" fill=\"#63507b\" />\u003crect x=\"389\" y=\"200\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"388\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"393\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"398\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"402\" y=\"216\" width=\"15\" height=\"46\" fill=\"#63507b\" />\u003crect x=\"405\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"410\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"415\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"419\" y=\"200\" width=\"18\" height=\"62\" fill=\"#63507b\" />\u003crect x=\"422\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"427\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"432\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"436\" y=\"227\" width=\"12\" height=\"35\" fill=\"#63507b\" />\u003crect x=\"440\" y=\"224\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"439\" y=\"233\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"444\" y=\"233\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"449\" y=\"233\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"453\" y=\"220\" width=\"30\" height=\"42\" fill=\"#63507b\" />\u003crect x=\"456\" y=\"226\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"461\" y=\"226\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"466\" y=\"226\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"470\" y=\"209\" width=\"12\" height=\"53\" fill=\"#63507b\" />\u003crect x=\"473\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"478\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"483\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"487\" y=\"215\" width=\"22\" height=\"47\" fill=\"#63507b\" />\u003crect x=\"490\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"495\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"500\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"504\" y=\"223\" width=\"25\" height=\"39\" fill=\"#63507b\" />\u003crect x=\"507\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"512\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"517\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"521\" y=\"228\" width=\"15\" height=\"34\" fill=\"#63507b\" />\u003crect x=\"524\" y=\"234\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"529\" y=\"234\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"534\" y=\"234\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"538\" y=\"216\" width=\"27\" height=\"46\" fill=\"#63507b\" />\u003crect x=\"542\" y=\"213\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"541\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"546\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"551\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"555\" y=\"202\" width=\"15\" height=\"60\" fill=\"#63507b\" />\u003crect x=\"558\" y=\"208\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"563\" y=\"208\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"568\" y=\"208\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"572\" y=\"219\" width=\"14\" height=\"43\" fill=\"#63507b\" />\u003crect x=\"575\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"580\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"585\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"589\" y=\"206\" width=\"25\" height=\"56\" fill=\"#63507b\" />\u003crect x=\"593\" y=\"203\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"592\" y=\"212\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"597\" y=\"212\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"602\" y=\"212\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"606\" y=\"212\" width=\"25\" height=\"50\" fill=\"#63507b\" />\u003crect x=\"610\" y=\"209\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"609\" y=\"218\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"614\" y=\"218\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"619\" y=\"218\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"623\" y=\"216\" width=\"12\" height=\"46\" fill=\"#63507b\" />\u003crect x=\"626\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"631\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"636\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"640\" y=\"197\" width=\"22\" height=\"65\" fill=\"#63507b\" />\u003crect x=\"644\" y=\"194\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"643\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"648\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"653\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"657\" y=\"214\" width=\"13\" height=\"48\" fill=\"#63507b\" />\u003crect x=\"660\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"665\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"670\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"674\" y=\"209\" width=\"20\" height=\"53\" fill=\"#63507b\" />\u003crect x=\"677\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"682\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"687\" y=\"215\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"691\" y=\"211\" width=\"12\" height=\"51\" fill=\"#63507b\" />\u003crect x=\"694\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"699\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"704\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"708\" y=\"215\" width=\"18\" height=\"47\" fill=\"#63507b\" />\u003crect x=\"711\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"716\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"721\" y=\"221\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"725\" y=\"197\" width=\"16\" height=\"65\" fill=\"#63507b\" />\u003crect x=\"729\" y=\"194\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"728\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"733\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"738\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"742\" y=\"208\" width=\"19\" height=\"54\" fill=\"#63507b\" />\u003crect x=\"746\" y=\"205\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"745\" y=\"214\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"750\" y=\"214\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"755\" y=\"214\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"759\" y=\"223\" width=\"25\" height=\"39\" fill=\"#63507b\" />\u003crect x=\"762\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"767\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"772\" y=\"229\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"776\" y=\"196\" width=\"29\" height=\"66\" fill=\"#63507b\" />\u003crect x=\"780\" y=\"193\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"779\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"784\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"789\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"793\" y=\"199\" width=\"23\" height=\"63\" fill=\"#63507b\" />\u003crect x=\"797\" y=\"196\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"796\" y=\"205\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"801\" y=\"205\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"806\" y=\"205\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"810\" y=\"218\" width=\"27\" height=\"44\" fill=\"#63507b\" />\u003crect x=\"813\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"818\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"823\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"827\" y=\"195\" width=\"22\" height=\"67\" fill=\"#63507b\" />\u003crect x=\"831\" y=\"192\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"830\" y=\"201\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"835\" y=\"201\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"840\" y=\"201\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"844\" y=\"218\" width=\"29\" height=\"44\" fill=\"#63507b\" />\u003crect x=\"847\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"852\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"857\" y=\"224\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"861\" y=\"214\" width=\"25\" height=\"48\" fill=\"#63507b\" />\u003crect x=\"865\" y=\"211\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"864\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"869\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"874\" y=\"220\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"878\" y=\"216\" width=\"22\" height=\"46\" fill=\"#63507b\" />\u003crect x=\"882\" y=\"213\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"881\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"886\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"891\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"895\" y=\"211\" width=\"14\" height=\"51\" fill=\"#63507b\" />\u003crect x=\"898\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"903\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"908\" y=\"217\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"912\" y=\"219\" width=\"19\" height=\"43\" fill=\"#63507b\" />\u003crect x=\"916\" y=\"216\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"915\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"920\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"925\" y=\"225\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"929\" y=\"203\" width=\"12\" height=\"59\" fill=\"#63507b\" />\u003crect x=\"933\" y=\"200\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"932\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"937\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"942\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"946\" y=\"203\" width=\"23\" height=\"59\" fill=\"#63507b\" />\u003crect x=\"950\" y=\"200\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"949\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"954\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"959\" y=\"209\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"963\" y=\"221\" width=\"15\" height=\"41\" fill=\"#63507b\" />\u003crect x=\"966\" y=\"227\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"971\" y=\"227\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"976\" y=\"227\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"980\" y=\"200\" width=\"25\" height=\"62\" fill=\"#63507b\" />\u003crect x=\"983\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"988\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"993\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"997\" y=\"197\" width=\"22\" height=\"65\" fill=\"#63507b\" />\u003crect x=\"1000\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1005\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1010\" y=\"203\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1014\" y=\"216\" width=\"12\" height=\"46\" fill=\"#63507b\" />\u003crect x=\"1018\" y=\"213\" width=\"5\" height=\"5\" fill=\"#63507b\" />\u003crect x=\"1017\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1022\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1027\" y=\"222\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1031\" y=\"196\" width=\"22\" height=\"66\" fill=\"#63507b\" />\u003crect x=\"1034\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1039\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1044\" y=\"202\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1048\" y=\"198\" width=\"30\" height=\"64\" fill=\"#63507b\" />\u003crect x=\"1051\" y=\"204\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1056\" y=\"204\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1061\" y=\"204\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1065\" y=\"217\" width=\"15\" height=\"45\" fill=\"#63507b\" />\u003crect x=\"1068\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1073\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1078\" y=\"223\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1082\" y=\"200\" width=\"20\" height=\"62\" fill=\"#63507b\" />\u003crect x=\"1085\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1090\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003crect x=\"1095\" y=\"206\" width=\"2\" height=\"2\" fill=\"#e89776\" />\u003ccircle cx=\"267\" cy=\"242\" r=\"14\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"287\" cy=\"245\" r=\"21\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"307\" cy=\"243\" r=\"11\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"327\" cy=\"247\" r=\"16\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"347\" cy=\"248\" r=\"22\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"367\" cy=\"247\" r=\"18\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"387\" cy=\"251\" r=\"13\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"407\" cy=\"249\" r=\"22\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"427\" cy=\"254\" r=\"15\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"447\" cy=\"252\" r=\"11\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"467\" cy=\"249\" r=\"18\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"487\" cy=\"251\" r=\"23\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"507\" cy=\"245\" r=\"23\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"527\" cy=\"250\" r=\"21\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"547\" cy=\"254\" r=\"22\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"567\" cy=\"242\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"587\" cy=\"254\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"607\" cy=\"252\" r=\"17\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"627\" cy=\"249\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"647\" cy=\"249\" r=\"23\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"667\" cy=\"252\" r=\"13\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"687\" cy=\"243\" r=\"20\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"707\" cy=\"251\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"727\" cy=\"254\" r=\"22\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"747\" cy=\"244\" r=\"16\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"767\" cy=\"253\" r=\"15\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"787\" cy=\"251\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"807\" cy=\"248\" r=\"20\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"827\" cy=\"243\" r=\"18\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"847\" cy=\"250\" r=\"13\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"867\" cy=\"246\" r=\"13\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"887\" cy=\"253\" r=\"23\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"907\" cy=\"247\" r=\"16\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"927\" cy=\"250\" r=\"11\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"947\" cy=\"252\" r=\"17\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"967\" cy=\"251\" r=\"15\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"987\" cy=\"243\" r=\"14\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1007\" cy=\"250\" r=\"22\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1027\" cy=\"253\" r=\"18\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1047\" cy=\"249\" r=\"15\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1067\" cy=\"253\" r=\"14\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1087\" cy=\"249\" r=\"19\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1107\" cy=\"243\" r=\"21\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1127\" cy=\"243\" r=\"21\" fill=\"#413a66\" opacity=\"1\"/>\u003ccircle cx=\"1147\" cy=\"255\" r=\"15\" fill=\"#413a66\" opacity=\"1\"/>\u003crect x=\"0\" y=\"261\" width=\"1100\" height=\"59\" fill=\"#29294f\" />\u003crect x=\"721\" y=\"98\" width=\"92\" height=\"126\" fill=\"url(#wall7)\" />\u003crect x=\"791\" y=\"99\" width=\"25\" height=\"129\" fill=\"url(#shadow7)\" />\u003crect x=\"721\" y=\"94\" width=\"6\" height=\"100\" fill=\"#ffb574\" />\u003crect x=\"783\" y=\"94\" width=\"6\" height=\"100\" fill=\"#bb655a\" />\u003crect x=\"808\" y=\"94\" width=\"6\" height=\"100\" fill=\"#bb655a\" />\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(733 131) scale(0.62)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(753 131) scale(0.62)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(773 131) scale(0.62)\"/>\u003crect x=\"715\" y=\"121\" width=\"81\" height=\"5\" fill=\"#ffc884\" />\u003crect x=\"796\" y=\"121\" width=\"24\" height=\"5\" fill=\"#9f565c\" />\u003crect x=\"721\" y=\"69\" width=\"69\" height=\"52\" fill=\"#de7b53\" />\u003crect x=\"790\" y=\"69\" width=\"26\" height=\"52\" fill=\"#964b57\" />\u003crect x=\"724\" y=\"73\" width=\"3\" height=\"48\" fill=\"#ffc782\" />\u003crect x=\"784\" y=\"73\" width=\"3\" height=\"48\" fill=\"#ffc782\" />\u003crect x=\"727\" y=\"77\" width=\"57\" height=\"1\" fill=\"#f5a266\" />\u003crect x=\"727\" y=\"112\" width=\"57\" height=\"1\" fill=\"#f5a266\" />\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(795 81) scale(0.5)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(805 81) scale(0.5)\"/>\u003ccircle cx=\"755\" cy=\"97\" r=\"21\" fill=\"#914858\" opacity=\"1\"/>\u003ccircle cx=\"755\" cy=\"97\" r=\"18.5\" fill=\"#ffcc7c\" opacity=\"1\"/>\u003ccircle cx=\"755\" cy=\"97\" r=\"16.4\" fill=\"#4a3152\" opacity=\"1\"/>\u003ccircle cx=\"755\" cy=\"97\" r=\"14.4\" fill=\"#fff1bd\" opacity=\"1\"/>\u003ccircle cx=\"767.0\" cy=\"97.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"765.4\" cy=\"103.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"761.0\" cy=\"107.4\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"755.0\" cy=\"109.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"749.0\" cy=\"107.4\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"744.6\" cy=\"103.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"743.0\" cy=\"97.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"744.6\" cy=\"91.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"749.0\" cy=\"86.6\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"755.0\" cy=\"85.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"761.0\" cy=\"86.6\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003ccircle cx=\"765.4\" cy=\"91.0\" r=\"0.87\" fill=\"#704350\" opacity=\"1\"/>\u003cpath d=\"M749 92l6 5 8-7\" stroke=\"#582f48\" stroke-width=\"2\" fill=\"none\"/>\u003ccircle cx=\"755\" cy=\"97\" r=\"1.7\" fill=\"#b15040\" opacity=\"1\"/>\u003crect x=\"713\" y=\"66\" width=\"83\" height=\"6\" fill=\"#ffc682\" />\u003crect x=\"796\" y=\"66\" width=\"28\" height=\"6\" fill=\"#a45b55\" />\u003cpath d=\"M711 66L736 44H783L796 66Z\" fill=\"#3d4166\" />\u003cpath d=\"M778 44L796 66H825L798 44Z\" fill=\"#262947\" />\u003cpath d=\"M711 66L736 44H783L785 47H736L716 66Z\" fill=\"#fcab67\" />\u003crect x=\"745\" y=\"29\" width=\"24\" height=\"16\" fill=\"#ffb678\" />\u003crect x=\"769\" y=\"29\" width=\"10\" height=\"16\" fill=\"#a15b57\" />\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(748 31) scale(0.33)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(756 31) scale(0.33)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(764 31) scale(0.33)\"/>\u003cpath d=\"M740 30L757 14L783 30Z\" fill=\"#272a50\" />\u003crect x=\"756\" y=\"5\" width=\"1.5\" height=\"18\" fill=\"#333253\" />\u003ccircle cx=\"757\" cy=\"7\" r=\"2\" fill=\"#ffd893\" opacity=\"1\"/>\u003cpath d=\"M515 173l38-31h146l14 31Z\" fill=\"#393760\" />\u003crect x=\"547\" y=\"141\" width=\"160\" height=\"3\" fill=\"#f69463\" />\u003crect x=\"525\" y=\"171\" width=\"184\" height=\"96\" fill=\"url(#wall7)\" />\u003crect x=\"517\" y=\"170\" width=\"201\" height=\"5\" fill=\"#ffbe7c\" />\u003crect x=\"520\" y=\"175\" width=\"193\" height=\"4\" fill=\"#813b4d\" />\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(537 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(537 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(566 187) scale(0.89)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(566 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(595 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(595 228) scale(1)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(624 187) scale(0.89)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(624 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(653 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(653 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(682 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(682 228) scale(1)\"/>\u003crect x=\"525\" y=\"217\" width=\"184\" height=\"3\" fill=\"#fda775\" />\u003crect x=\"525\" y=\"220\" width=\"184\" height=\"2\" fill=\"#883e52\" />\u003crect x=\"525\" y=\"179\" width=\"7\" height=\"87\" fill=\"#eb8e5f\" />\u003crect x=\"532\" y=\"179\" width=\"3\" height=\"87\" fill=\"#8f4153\" />\u003crect x=\"702\" y=\"179\" width=\"7\" height=\"87\" fill=\"#eb8e5f\" />\u003crect x=\"709\" y=\"179\" width=\"3\" height=\"87\" fill=\"#8f4153\" />\u003crect x=\"523\" y=\"260\" width=\"186\" height=\"6\" fill=\"#f3a071\" />\u003crect x=\"565\" y=\"130\" width=\"10\" height=\"22\" fill=\"#b96051\" />\u003crect x=\"563\" y=\"129\" width=\"14\" height=\"4\" fill=\"#ffc480\" />\u003crect x=\"655\" y=\"130\" width=\"10\" height=\"22\" fill=\"#b96051\" />\u003crect x=\"653\" y=\"129\" width=\"14\" height=\"4\" fill=\"#ffc480\" />\u003cpath d=\"M813 173l38-31h154l14 31Z\" fill=\"#393760\" />\u003crect x=\"845\" y=\"141\" width=\"168\" height=\"3\" fill=\"#f69463\" />\u003crect x=\"823\" y=\"171\" width=\"192\" height=\"96\" fill=\"url(#wall7)\" />\u003crect x=\"815\" y=\"170\" width=\"209\" height=\"5\" fill=\"#ffbe7c\" />\u003crect x=\"818\" y=\"175\" width=\"201\" height=\"4\" fill=\"#813b4d\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(835 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(835 228) scale(1)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(864 187) scale(0.89)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(864 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(893 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(893 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(922 187) scale(0.89)\"/>\u003cuse href=\"#u7\" xlink:href=\"#u7\" transform=\"translate(922 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(951 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(951 228) scale(1)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(980 187) scale(0.89)\"/>\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(980 228) scale(1)\"/>\u003crect x=\"823\" y=\"217\" width=\"192\" height=\"3\" fill=\"#fda775\" />\u003crect x=\"823\" y=\"220\" width=\"192\" height=\"2\" fill=\"#883e52\" />\u003crect x=\"823\" y=\"179\" width=\"7\" height=\"87\" fill=\"#eb8e5f\" />\u003crect x=\"830\" y=\"179\" width=\"3\" height=\"87\" fill=\"#8f4153\" />\u003crect x=\"1008\" y=\"179\" width=\"7\" height=\"87\" fill=\"#eb8e5f\" />\u003crect x=\"1015\" y=\"179\" width=\"3\" height=\"87\" fill=\"#8f4153\" />\u003crect x=\"821\" y=\"260\" width=\"194\" height=\"6\" fill=\"#f3a071\" />\u003crect x=\"863\" y=\"130\" width=\"10\" height=\"22\" fill=\"#b96051\" />\u003crect x=\"861\" y=\"129\" width=\"14\" height=\"4\" fill=\"#ffc480\" />\u003crect x=\"953\" y=\"130\" width=\"10\" height=\"22\" fill=\"#b96051\" />\u003crect x=\"951\" y=\"129\" width=\"14\" height=\"4\" fill=\"#ffc480\" />\u003cpath d=\"M673 171L755 127 848 171V269H673Z\" fill=\"url(#shadow7)\" />\u003cpath d=\"M837 167L755 126H794L875 168V270H837Z\" fill=\"#603758\" />\u003crect x=\"664\" y=\"169\" width=\"182\" height=\"10\" fill=\"#fbb675\" />\u003crect x=\"664\" y=\"179\" width=\"182\" height=\"6\" fill=\"#df7c50\" />\u003crect x=\"844\" y=\"169\" width=\"33\" height=\"15\" fill=\"#8e495a\" />\u003cpath d=\"M651 170L755 120 859 170Z\" fill=\"#ffcb85\" />\u003cpath d=\"M669 166L755 126 841 166Z\" fill=\"#a4484d\" />\u003cpath d=\"M680 165L755 133 827 165Z\" fill=\"#e97e4f\" />\u003ccircle cx=\"755\" cy=\"151\" r=\"11\" fill=\"#ffbf79\" opacity=\"1\"/>\u003ccircle cx=\"755\" cy=\"151\" r=\"8.5\" fill=\"#9d4251\" opacity=\"1\"/>\u003cpath d=\"M748 149L755 146 762 149 755 152Z M750 151V155L755 157 760 155V151L755 154Z\" fill=\"#ffcf81\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(685 196) scale(1.3)\"/>\u003crect x=\"684\" y=\"240\" width=\"20\" height=\"28\" fill=\"#2a254a\" />\u003crect x=\"686\" y=\"242\" width=\"7\" height=\"24\" fill=\"#efa45b\" />\u003crect x=\"695\" y=\"242\" width=\"7\" height=\"24\" fill=\"#d67c50\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(716 196) scale(1.3)\"/>\u003crect x=\"715\" y=\"240\" width=\"20\" height=\"28\" fill=\"#2a254a\" />\u003crect x=\"717\" y=\"242\" width=\"7\" height=\"24\" fill=\"#efa45b\" />\u003crect x=\"726\" y=\"242\" width=\"7\" height=\"24\" fill=\"#d67c50\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(747 196) scale(1.3)\"/>\u003crect x=\"746\" y=\"240\" width=\"20\" height=\"28\" fill=\"#2a254a\" />\u003crect x=\"748\" y=\"242\" width=\"7\" height=\"24\" fill=\"#efa45b\" />\u003crect x=\"757\" y=\"242\" width=\"7\" height=\"24\" fill=\"#d67c50\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(778 196) scale(1.3)\"/>\u003crect x=\"777\" y=\"240\" width=\"20\" height=\"28\" fill=\"#2a254a\" />\u003crect x=\"779\" y=\"242\" width=\"7\" height=\"24\" fill=\"#efa45b\" />\u003crect x=\"788\" y=\"242\" width=\"7\" height=\"24\" fill=\"#d67c50\" />\u003cuse href=\"#w7\" xlink:href=\"#w7\" transform=\"translate(809 196) scale(1.3)\"/>\u003crect x=\"808\" y=\"240\" width=\"20\" height=\"28\" fill=\"#2a254a\" />\u003crect x=\"810\" y=\"242\" width=\"7\" height=\"24\" fill=\"#efa45b\" />\u003crect x=\"819\" y=\"242\" width=\"7\" height=\"24\" fill=\"#d67c50\" />\u003crect x=\"666\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"668\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"670\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"670\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"680\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"668\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"697\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"699\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"701\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"701\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"711\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"699\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"728\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"730\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"732\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"732\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"742\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"730\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"759\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"761\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"763\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"763\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"773\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"761\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"790\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"792\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"794\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"794\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"804\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"792\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"821\" y=\"185\" width=\"23\" height=\"5\" fill=\"#ffd190\" />\u003crect x=\"823\" y=\"190\" width=\"19\" height=\"3\" fill=\"#d68262\" />\u003crect x=\"825\" y=\"193\" width=\"15\" height=\"67\" fill=\"#eca171\" />\u003crect x=\"825\" y=\"193\" width=\"4\" height=\"67\" fill=\"#ffd490\" />\u003crect x=\"835\" y=\"193\" width=\"6\" height=\"67\" fill=\"#aa5154\" />\u003crect x=\"823\" y=\"260\" width=\"20\" height=\"6\" fill=\"#fbba77\" />\u003crect x=\"663\" y=\"266\" width=\"184\" height=\"4\" fill=\"#ae6660\" />\u003crect x=\"663\" y=\"266\" width=\"184\" height=\"1.6\" fill=\"#ffc47f\" />\u003crect x=\"659\" y=\"270\" width=\"192\" height=\"4\" fill=\"#ae6660\" />\u003crect x=\"659\" y=\"270\" width=\"192\" height=\"1.6\" fill=\"#ffc47f\" />\u003crect x=\"655\" y=\"274\" width=\"200\" height=\"4\" fill=\"#ae6660\" />\u003crect x=\"655\" y=\"274\" width=\"200\" height=\"1.6\" fill=\"#ffc47f\" />\u003crect x=\"651\" y=\"278\" width=\"208\" height=\"4\" fill=\"#ae6660\" />\u003crect x=\"651\" y=\"278\" width=\"208\" height=\"1.6\" fill=\"#ffc47f\" />\u003crect x=\"647\" y=\"282\" width=\"216\" height=\"4\" fill=\"#ae6660\" />\u003crect x=\"647\" y=\"282\" width=\"216\" height=\"1.6\" fill=\"#ffc47f\" />\u003cpath d=\"M655 286H856L1028 320H440Z\" fill=\"#a36773\" />\u003cpath d=\"M700 286H757L666 320H556Z M800 286H815L916 320H862Z\" fill=\"#d78a6f\" />\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(477 274) scale(0.9)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(496 269) scale(1.12)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(921 271) scale(0.73)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(955 277) scale(1.25)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(1020 276) scale(1.6)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(870 280) scale(0.55)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(543 274) scale(0.9)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(453 285) scale(1.35)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(616 273) scale(0.46)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(914 285) scale(0.86)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(988 274) scale(1.27)\"/>\u003cuse href=\"#birch7\" xlink:href=\"#birch7\" transform=\"translate(1050 296) scale(1.65)\"/>\u003cuse href=\"#lamp7\" xlink:href=\"#lamp7\" transform=\"translate(513 285) scale(1.25)\"/>\u003cuse href=\"#lamp7\" xlink:href=\"#lamp7\" transform=\"translate(640 285) scale(0.88)\"/>\u003cuse href=\"#lamp7\" xlink:href=\"#lamp7\" transform=\"translate(874 285) scale(0.88)\"/>\u003cuse href=\"#lamp7\" xlink:href=\"#lamp7\" transform=\"translate(949 285) scale(1.25)\"/>\u003cuse href=\"#lamp7\" xlink:href=\"#lamp7\" transform=\"translate(1041 285) scale(0.88)\"/>\u003cpath d=\"M719 293l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"716\" y=\"280\" width=\"6\" height=\"8\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"719\" cy=\"278\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M716 285h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M732 300l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"729\" y=\"286\" width=\"6\" height=\"9\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"732\" cy=\"284\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M729 292h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M812 301l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"809\" y=\"285\" width=\"6\" height=\"11\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"812\" cy=\"283\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M809 293h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M844 299l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"841\" y=\"281\" width=\"6\" height=\"13\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"844\" cy=\"279\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M841 291h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M600 302l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"597\" y=\"285\" width=\"6\" height=\"12\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"600\" cy=\"283\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M597 294h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M612 292l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"609\" y=\"273\" width=\"6\" height=\"14\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"612\" cy=\"271\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M609 284h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003cpath d=\"M945 301l-18 11h8l12-11\" fill=\"#674662\" />\u003crect x=\"942\" y=\"285\" width=\"6\" height=\"11\" fill=\"#192344\" rx=\"2\"/>\u003ccircle cx=\"945\" cy=\"283\" r=\"2.4\" fill=\"#1d2142\" opacity=\"1\"/>\u003cpath d=\"M942 293h6l2 9h-2l-3-7-3 7h-2Z\" fill=\"#1b2044\" />\u003ccircle cx=\"320\" cy=\"320\" r=\"17\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"327\" cy=\"309\" r=\"18\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"334\" cy=\"314\" r=\"27\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"341\" cy=\"313\" r=\"21\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"348\" cy=\"324\" r=\"17\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"355\" cy=\"313\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"362\" cy=\"307\" r=\"23\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"369\" cy=\"318\" r=\"15\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"376\" cy=\"312\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"383\" cy=\"317\" r=\"30\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"390\" cy=\"320\" r=\"22\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"397\" cy=\"311\" r=\"20\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"404\" cy=\"319\" r=\"13\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"411\" cy=\"325\" r=\"16\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"418\" cy=\"311\" r=\"20\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"425\" cy=\"309\" r=\"18\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"432\" cy=\"311\" r=\"28\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"439\" cy=\"316\" r=\"30\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"446\" cy=\"319\" r=\"15\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"453\" cy=\"321\" r=\"22\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"460\" cy=\"309\" r=\"25\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"467\" cy=\"321\" r=\"28\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"474\" cy=\"320\" r=\"23\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"481\" cy=\"322\" r=\"20\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"488\" cy=\"316\" r=\"14\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"495\" cy=\"325\" r=\"16\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"502\" cy=\"307\" r=\"30\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"509\" cy=\"318\" r=\"26\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"516\" cy=\"307\" r=\"21\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"523\" cy=\"318\" r=\"14\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"530\" cy=\"312\" r=\"32\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"948\" cy=\"309\" r=\"30\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"955\" cy=\"322\" r=\"14\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"962\" cy=\"323\" r=\"13\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"969\" cy=\"308\" r=\"16\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"976\" cy=\"317\" r=\"17\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"983\" cy=\"314\" r=\"24\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"990\" cy=\"318\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"997\" cy=\"324\" r=\"24\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1004\" cy=\"309\" r=\"20\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1011\" cy=\"313\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1018\" cy=\"314\" r=\"21\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1025\" cy=\"310\" r=\"26\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1032\" cy=\"307\" r=\"19\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1039\" cy=\"307\" r=\"16\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1046\" cy=\"320\" r=\"23\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1053\" cy=\"311\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1060\" cy=\"315\" r=\"20\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1067\" cy=\"308\" r=\"23\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1074\" cy=\"318\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1081\" cy=\"319\" r=\"29\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1088\" cy=\"312\" r=\"32\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1095\" cy=\"317\" r=\"22\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1102\" cy=\"312\" r=\"13\" fill=\"#172141\" opacity=\"1\"/>\u003ccircle cx=\"1109\" cy=\"315\" r=\"13\" fill=\"#172141\" opacity=\"1\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(408 317) scale(1.9)\"/>\u003cuse href=\"#pine7\" xlink:href=\"#pine7\" transform=\"translate(1078 316) scale(2.1)\"/>\u003cpath d=\"M1100 0H1030L1080 28 1030 64 942 73 1014 72 980 99 1072 48 1100 50Z\" fill=\"#19213f\" />\u003ccircle cx=\"1010\" cy=\"-37\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1016\" cy=\"-24\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1102\" cy=\"27\" r=\"13\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"881\" cy=\"-34\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1059\" cy=\"24\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"965\" cy=\"-25\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1060\" cy=\"-9\" r=\"18\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1055\" cy=\"-4\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"968\" cy=\"-13\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1032\" cy=\"-13\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1101\" cy=\"44\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"956\" cy=\"-37\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"941\" cy=\"-6\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1097\" cy=\"-6\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1101\" cy=\"22\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"944\" cy=\"-42\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1023\" cy=\"17\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1103\" cy=\"38\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"926\" cy=\"-42\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"907\" cy=\"-7\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1102\" cy=\"0\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1018\" cy=\"-14\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1017\" cy=\"-16\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"991\" cy=\"6\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"978\" cy=\"4\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1024\" cy=\"12\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1090\" cy=\"-30\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1010\" cy=\"-1\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1102\" cy=\"21\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"971\" cy=\"-4\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1119\" cy=\"26\" r=\"13\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1080\" cy=\"-13\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"915\" cy=\"-18\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"956\" cy=\"-27\" r=\"15\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1015\" cy=\"1\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"877\" cy=\"-15\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"935\" cy=\"-16\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1012\" cy=\"-9\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"960\" cy=\"-39\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1034\" cy=\"-13\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"966\" cy=\"-32\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1068\" cy=\"-13\" r=\"13\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1084\" cy=\"-35\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1021\" cy=\"24\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1019\" cy=\"-30\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1044\" cy=\"-9\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"883\" cy=\"-33\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"895\" cy=\"-19\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1031\" cy=\"23\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"943\" cy=\"-1\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1064\" cy=\"32\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1043\" cy=\"-36\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"963\" cy=\"-24\" r=\"18\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1062\" cy=\"-7\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1076\" cy=\"31\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1099\" cy=\"40\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1068\" cy=\"9\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"881\" cy=\"-14\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"969\" cy=\"-17\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1045\" cy=\"-35\" r=\"18\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1026\" cy=\"17\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"951\" cy=\"-7\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"909\" cy=\"-25\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"892\" cy=\"-38\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"959\" cy=\"-30\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"978\" cy=\"-39\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"950\" cy=\"-27\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1086\" cy=\"-1\" r=\"15\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"979\" cy=\"-39\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"877\" cy=\"-29\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1041\" cy=\"-18\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1014\" cy=\"-29\" r=\"9\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"996\" cy=\"-3\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"921\" cy=\"-14\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1095\" cy=\"44\" r=\"9\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1079\" cy=\"-39\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"941\" cy=\"-24\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1016\" cy=\"2\" r=\"9\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"944\" cy=\"-19\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1094\" cy=\"-3\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1012\" cy=\"-13\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"890\" cy=\"-38\" r=\"14\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"987\" cy=\"-23\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1091\" cy=\"-28\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1102\" cy=\"28\" r=\"15\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1097\" cy=\"10\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"910\" cy=\"-22\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1050\" cy=\"2\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"971\" cy=\"-11\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1005\" cy=\"-33\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"962\" cy=\"-18\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"982\" cy=\"-23\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"995\" cy=\"-14\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1064\" cy=\"-11\" r=\"9\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"942\" cy=\"-38\" r=\"24\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1109\" cy=\"31\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1079\" cy=\"-25\" r=\"8\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1099\" cy=\"-41\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1030\" cy=\"-15\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1068\" cy=\"59\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1031\" cy=\"7\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1076\" cy=\"42\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1067\" cy=\"21\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1049\" cy=\"35\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1028\" cy=\"27\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1008\" cy=\"9\" r=\"7\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1097\" cy=\"30\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1075\" cy=\"29\" r=\"25\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1023\" cy=\"10\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1027\" cy=\"18\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1062\" cy=\"24\" r=\"25\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1036\" cy=\"45\" r=\"19\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1044\" cy=\"28\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1093\" cy=\"5\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1083\" cy=\"2\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1018\" cy=\"10\" r=\"18\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1100\" cy=\"59\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1060\" cy=\"37\" r=\"10\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1009\" cy=\"6\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1086\" cy=\"25\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1046\" cy=\"9\" r=\"20\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1047\" cy=\"7\" r=\"23\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1005\" cy=\"32\" r=\"25\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1022\" cy=\"32\" r=\"11\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1098\" cy=\"86\" r=\"21\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1021\" cy=\"18\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1071\" cy=\"51\" r=\"15\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1045\" cy=\"54\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1079\" cy=\"39\" r=\"17\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1007\" cy=\"15\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1055\" cy=\"40\" r=\"12\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1016\" cy=\"21\" r=\"16\" fill=\"#1b2245\" opacity=\"1\"/>\u003ccircle cx=\"1010\" cy=\"12\" r=\"22\" fill=\"#1b2245\" opacity=\"1\"/>\u003crect x=\"0\" y=\"0\" width=\"1100\" height=\"320\" fill=\"url(#dusk7)\" />\u003c/svg>";
// Rehearse on cloned schedules so simply comparing the options uses no time, money or random draws.
const labels7={teach:'教学',research:'科研',mentor:'指导'};
const delta7=x=>Math.round(x*10)===0?'0':(x>0?'+':'−')+fmt(Math.abs(x));
const clone7=x=>JSON.parse(JSON.stringify(x));
function plan7(v,kind){
 const sim=clone7(state),changes=[];
 const count=(f,k)=>f.slots.filter(x=>x===k).length;
 const steps=kind==='teach'?Math.min(4,Math.ceil(v.waitlist/24)):2;
 let spare=Math.max(0,Math.floor((v.capacity-v.undergrads)/24));
 for(let pass=0;pass<steps;pass++){
  const candidates=[];
  for(const f of sim.faculty){
   const old=v.faculty.find(x=>x.id===f.id);
   const students=v.students.filter(d=>d.mentorId===f.id);
   const papers=v.papers.filter(p=>p.leadId===f.id&&['工作论文','返修'].includes(p.stage));
   const revising=papers.some(p=>p.stage==='返修');
   if(changes.some(x=>x.id===f.id))continue;
   if(kind==='mentor'&&(!students.length||count(f,kind)>=Math.min(2,students.length)))continue;
   if(kind==='research'&&(!papers.length||count(f,kind)>=2))continue;
   if(kind==='teach'&&count(f,kind)>=2)continue;
   f.slots.forEach((k,i)=>{
    if(k===kind||!labels7[k]||old.lockedSlots.includes(i))return;
    if(k==='teach'&&!spare)return;
    if(k==='research'&&(revising||papers.some(p=>p.assisted===v.term)))return;
    if(k==='mentor'&&students.length&&count(f,k)===1&&students.some(d=>d.stage==='求职'))return;
    const loss=k==='teach'?18:k==='research'?(papers.length?count(f,k)>1?17:40:5):!students.length?0:count(f,k)>1?20:43;
    const gain=kind==='research'?(revising?39:0)+(count(f,kind)===0?26:0):kind==='mentor'?(count(f,kind)===0?25:0)+students.length*3:0;
    const score=f.skill[['teach','research','mentor'].indexOf(kind)]+gain-loss;
    candidates.push({id:f.id,index:i,name:f.name,from:k,kind,score});
   });
  }
  const a=candidates.sort((a,b)=>b.score-a.score)[0];
  if(!a||!Game.act(sim,'slot',a).ok)break;
  if(a.from==='teach')spare--;
  changes.push(a);
 }
 const after=changes.length?Game.view(sim):v;
 const endangered=after.papers.filter(p=>p.stage==='工作论文'&&p.plannedGain===0&&v.papers.find(o=>o.id===p.id)?.plannedGain>0);
 const noTutor=after.students.filter(d=>changes.some(x=>x.id===d.mentorId&&x.from==='mentor')&&!after.faculty.find(f=>f.id===d.mentorId)?.slots.includes('mentor')).length;
 const risk=[endangered.length?endangered.length+' 篇工作论文将暂停':'',noTutor?noTutor+' 名博士的导师将没有指导时间':''].filter(Boolean).join('，');
 return {kind,changes,after,risk};
}
let drafts7=[],undo7=null;
const layout7=()=>JSON.stringify([state.seed,state.term,state.faculty.map(f=>[f.id,f.slots])]);
function planner7(){
 const v=Game.view(state);if(v.ended)return;
 drafts7=['teach','research','mentor'].map(k=>plan7(v,k));
 const preview=drafts7.map(({kind,changes,after,risk},i)=>{
  const note=changes.map(x=>esc(x.name)+' · 第 '+(x.index+1)+' 格'+labels7[x.from]+' → '+labels7[kind]).join('<br>');
  const diff=(k,u='')=>v[k]===after[k]?fmt(v[k])+u:fmt(v[k])+' → <b>'+fmt(after[k])+u+'</b>';
  return '<article class="draft7"><div><strong>'+['补足课位','推进论文','加强指导'][i]+'</strong>'+
   (changes.length?'<button class="btn btn-small" data-main="try7" data-idx="'+i+'">应用方案</button>':'')+'</div>'+
   (changes.length?'<p>'+note+'</p><small>候补 '+diff('waitlist',' 人')+'　科研 '+diff('researchSlots',' 格')+'　指导 '+diff('mentorSlots',' 格')+'</small>'+(risk?'<p class="danger">'+risk+'。</p>':''):'<p class="muted">'+(!i&&!v.waitlist?'现有课位足够。':'没有符合条件的可调时间格，可手动微调。')+'</p>')+'</article>';
 }).join('');
 openModal('试排课表','<p class="fine7">保留合同锁定格与返修主笔的科研时间，优先调动空闲时段。应用方案不花经费，也不消耗主任介入次数。</p>'+preview+'<div class="dialog-actions">'+
 (undo7&&undo7.key===layout7()?'<button class="btn" data-main="undo7">撤销上次试排</button>':'')+'<button class="btn btn-primary" data-route="schedule" data-focus="staff">手动排班</button></div>');
}
function try7(index){
 const plan=drafts7[index];if(!plan||state.ended)return;
 const restore=[],s=clone7(state);
 for(const item of plan.changes){
  const from=s.faculty.find(f=>f.id===item.id)?.slots[item.index];
  if(item.from!==from||!Game.act(s,'slot',item).ok)return planner7();
  restore.push({id:item.id,index:item.index,kind:from});
 }
 state=s;undo7={key:layout7(),restore};save();closeModal();render();toast('已调整 '+restore.length+' 格时间，可在「试排课表」中撤销。');
}
function undoPlan7(){
 if(!undo7||undo7.key!==layout7())return planner7();
 const s=clone7(state);
 for(const a of undo7.restore)if(!Game.act(s,'slot',a).ok)return toast('已有新的锁定安排，请手动调整。');
 state=s;undo7=null;save();render();planner7();toast('已撤销本次试排。');
}
function challenge7(v){return state.challenges?.find(c=>c.cycle===v.cycle)}
function opponent7(v){
 return v.rankings.find(r=>r.id===challenge7(v)?.id)||v.rankings.filter(r=>!r.self&&(v.ended||v.cycleTerm>2||r.rank<=Math.max(v.rank-1,3))).sort((a,b)=>Math.abs(a.raw-v.score)-Math.abs(b.raw-v.score))[0];
}
function openRace7(id){
 const v=Game.view(state), c=challenge7(v);
 const r=v.rankings.find(x=>x.id===id&&!x.self)||opponent7(v);
 const ok=Game.invite(state,r.id);
 const over=v.ended||v.cycleTerm>2;
 const comparison=[['quality','代表作'],['quantity','发表数量'],['phd','博士发展'],['teaching','本科教学']].map(([k,n])=>'<tr><td>'+n+'</td><td>'+fmt(v[k])+'</td><td>'+fmt(r[k])+'</td><td>'+delta7(v[k]-r[k])+'</td></tr>').join('');
 const recent=state.challenges?.filter(x=>x.closed).map(x=>'<p>第 '+x.cycle+' 轮 · '+esc(x.outcome)+'</p>').join('');
 openModal('校际挑战','<p class="fine7">每轮前两学期可选一所排在东岭前面或位列前三的院系。五年评估时，东岭名次必须更高。签下目标后本轮不可更改。</p>'+
  '<label class="rselect7">选择院系<select id="opponent7">'+v.rankings.filter(x=>!x.self).map(x=>'<option value="'+esc(x.id)+'" '+(x.id===r.id?'selected':'')+'>第 '+x.rank+' 名 · '+esc(x.name)+' · '+fmt(x.score)+' 分</option>').join('')+'</select></label>'+
  '<p><b>'+esc(r.strategy)+'</b>　'+esc(r.move)+(r.delta!=null?'，上期总分变化 '+delta7(r.delta):'')+'</p>'+
  '<table class="duel7"><thead><tr><th>评估项</th><th>东岭</th><th>'+esc(r.name)+'</th><th>分差</th></tr></thead><tbody>'+comparison+'<tr><td>总分</td><td>'+fmt(v.score)+'</td><td>'+fmt(r.score)+'</td><td>'+delta7(v.score-r.score)+'</td></tr></tbody></table>'+
  '<p class="notice">'+(c?(c.closed?esc(c.outcome):'本轮已挑战'+esc(c.name)+'。胜出可获经费 +'+c.bonus+'、声望 +'+c.prestige+'，否则声望 −1。'):v.ended?'本段任期已结束。':over?'本轮报名已结束，可在下一轮前两个学期签订目标。':ok.bonus?'胜出可获经费 +'+ok.bonus+'、声望 +'+ok.prestige+'。落后或并列则声望 −1。评估续任与财务审查独立进行。':'这所院系的名次未达挑战要求，请另选一所。')+'</p>'+
  (recent?'<details><summary>往届挑战</summary>'+recent+'</details>':'')+
  '<div class="dialog-actions"><button class="btn" data-route="ranking">全部排名</button>'+
  (ok.bonus?'<button class="btn btn-primary" data-main="raceSign7" data-id="'+esc(r.id)+'">确认挑战'+esc(r.name)+'</button>':'<button class="btn btn-primary" data-main="close">返回</button>')+'</div>');
}
function letters7(){
 const v=Game.view(state),o=v.office;
 const letters=[...o.history].reverse().map(x=>'<details class="letter7"><summary>'+esc(Game.date(x.term))+' · '+(x.story8?esc(x.person)+' · ':'')+esc(x.title)+'</summary>'+(x.body?'<p>'+esc(x.body)+'</p>':'')+'<p class="fine7">'+esc(x.summary)+'</p></details>').join('');
 openModal('系办信箱',(o.issue?'<button class="office-choice" data-main="office"><strong>待答复 · '+esc(o.issue.title)+'</strong><span>'+esc(o.issue.person)+' · 本学期截止</span></button>':'')+
  o.pending.map(x=>'<p class="notice">等待回信 · '+esc(x.title)+'<br>'+esc(x.detail)+'</p>').join('')+
  former8(v)+(letters||'<p>信箱里还没有办结的来信。挖角函、捐赠意向和校园来信都会在这里归档。</p>')+
  '<div class="dialog-actions"><button class="btn" data-route="history">历届纪要</button><button class="btn btn-primary" data-main="close">关闭</button></div>');
}
function twist7(v){
 if(v.ended)return v.won?'五届任满。系办想请你回来，给新主任开个会。':'交接清单的第一项，是把名字从工作群里改回来。';
 if(v.term===1)return state.v6Scenario==='rebuild'?'接手时排第 18 名。前任说，进步空间是他留给你的。':'前任留下了一把钥匙，还有一篇本学期到期的返修稿。';
 if(v.term%10===0)return '五年一度的评估到了。所有人都开始怀念去年的统计口径。';
 if(v.finance.frozen)return '财务处说他们一直支持你。垫付通知就在附件里。';
 if(v.rank===1&&v.term%5===0)return '校长刚发来祝贺。明年的考核标准也一起发来了。';
 const jokes=[
 '新学期的第一场会，议题是如何给老师们留出整块时间。',
 '有篇稿子终于有了新进展。编辑把状态改成了另一种蓝色。',
 '招聘委员会一致同意，要找一位跟大家都不一样的自己。',
 '本学期实行无纸化办公。申请表请双面打印，一式三份。',
 '审稿人二号只提了一个小问题。他想换个研究问题。',
 '评估办说排名仅供参考。拨款时主要参考这个。',
 '系里决定精简工作群。新建的协调群正在等你通过。',
 '统计显示，参加时间管理讲座的老师都没空填反馈表。',
 '图书馆订不起那本期刊了。好消息是，全系还在免费为它审稿。',
 '报告厅掌声雷动。主持人刚刚宣布，提问环节取消。',
 '为了提高匿名评审质量，学院请大家实名评价匿名评审。',
 '毕业生发来喜讯，终于有了可以报销求职差旅费的工作。',
 '“原则上可以”的意思，取决于下一封邮件抄送给谁。',
 '这次只返修了两页。其余四十页是给审稿人的回信。',
 '年轻老师们争取到了弹性工作制。周日几点上班，自己定。',
 '会上大家都赞成长期主义，前提是年底能看到效果。',
 '学术自由日定在周四。请提前两周预约自由时段。',
 '答辩委员会达成了共识，题目里的冒号可以保留。',
 '教务处说小班课很成功，建议把两个小班合并推广。',
 '一位同事刚实现了收支平衡，版面费恰好花完了论文奖金。',
 '学校征集原创口号。模板已经发到邮箱。',
 '新来的访问学者问这里几时下班。办公室里安静了一会儿。',
 '博士生终于找到了显著的异质性，主要存在于三位评委之间。',
 '本周的因果推断讲座因故取消。原因尚未识别。'
 ];
 return jokes[(v.term-2+(Number(state.seed)||0)%jokes.length+jokes.length)%jokes.length]||jokes[0];
}

function line7(action,ico,tone,title,desc,tag='',person=''){
 return '<button class="row7" '+action+'><span class="mark7 '+tone+'">'+(person||icon(ico))+'</span><span class="copy7"><b>'+esc(title)+(tag?'<small class="tag7 '+tone+'">'+esc(tag)+'</small>':'')+'</b><span>'+esc(desc)+'</span></span>'+icon('chevron-right')+'</button>';
}
function route7(page,focus=''){return 'data-route="'+esc(page)+'" data-focus="'+esc(focus)+'"'}
function m7(iconName,heading,number,unit,note,tone,where,grade=''){
 return '<button class="stat7" '+where+'><span class="mark7 '+tone+'">'+icon(iconName)+'</span><span class="cap7">'+heading+'</span><span class="value7">'+fmt(number)+'<small>'+unit+'</small>'+(grade?'<strong>'+esc(grade)+'</strong>':'')+'</span><span class="note7">'+esc(note)+'</span>'+icon('chevron-right')+'</button>';
}
function heading7(ico,title,action,label){
 return '<header class="heading7"><h2>'+icon(ico)+esc(title)+'</h2>'+(action?'<button class="link7" '+action+'>'+esc(label)+icon('chevron-right')+'</button>':label||'')+'</header>';
}
function home(v){
 const ct=v.cycleTerm, end=v.ended, spring=v.term%2===0, issue=v.office.issue;
 const lead=v.papers.filter(p=>p.stage==='返修').sort((a,b)=>a.deadline-b.deadline)[0];
 const todo=[], first=!end&&v.term===1;
 const face=(f,k='faculty')=>f?FaceCard.avatar(state,f,k):'';
 if(issue)todo.push(line7('data-main="office"','mail','red7',issue.title,issue.person+' · 未答复将按「'+issue.defaultLabel+'」处理',issue.type==='rare'?'校园来信':'急件'));
 if(v.finance.frozen||v.finance.balance+v.finance.net<0)todo.push(line7(route7('finance','ledger'),'wallet','red7',v.finance.frozen?'财务整改中':'本期收支预警','预计期末余额 '+fmt(v.finance.balance+v.finance.net)+' 单位，核查合同与固定开支。','财务'));
 if(v.waitlist>0)todo.push(line7(route7('schedule','teaching'),'users','amber7','核心课还有 '+v.waitlist+' 人候补','每班 24 人。可调课或临聘讲师。','课务'));
 if(lead){
  const f=v.faculty.find(f=>f.id===lead.leadId),due=lead.deadline===v.term;
  const ready=lead.authorSlots>0&&lead.progress+lead.plannedGain>=95;
  todo.push(line7(route7('research','paper:'+lead.id),'file','blue7',lead.leadName+'的返修稿'+(due?'本期截止':'待修改'),'《'+lead.title+'》'+(ready?'':' · 预计进度 '+Math.min(100,lead.progress+lead.plannedGain)+' / 95'),ready?'可按时交回':'待安排',face(f)));
 }
 const promise=v.promises.find(p=>p.kind==='meeting'&&p.status==='待兑现'&&p.due===v.term);
 if(promise)todo.push(line7(route7('students','current'),'clock','red7',promise.name+'的辅导约定到期','需要一次主任介入，失约会影响声望。','本期截止'));
 if(admissionsAvailable(v))todo.push(line7(route7('students','applicants'),'graduation-cap','purple7','秋季博士招生','还有 '+v.admissionSeats.remaining+' 个资助名额，'+v.applicants.filter(a=>a.status==='open').length+' 份申请待选。','招生'));
 if(spring){
  todo.push(line7(route7('league','rookies'),'briefcase','blue7','春季教职市场即将关闭','比较录用条件，留意其他院系对新博士的报价。','招聘'));
  if(v.promotions.cases.some(c=>c.canNominate))todo.push(line7(route7('people','promotions'),'award','purple7','青年教师晋升评审','本期最多提名一人，晋升将改变薪酬。'));
 }
 if(!lead)todo.push(line7(route7('research','paper'),'file-text','blue7','检查论文项目',v.papers.filter(p=>p.stage!=='录用').length+' 篇在研，查看投稿方向与主笔的科研时间。'));
 const student=v.students.find(x=>x.stage==='求职'&&x.coached!==v.term);
 if(student&&!promise)todo.push(line7(route7('students',spring?'market':'current'),'graduation-cap','teal7',student.name+'正在准备求职','志向 · '+student.goal+'　导师 · '+student.mentorName,'培养',face(student,'student')));
 if(!spring)todo.push(line7(route7('students','courses'),'book-open','teal7','本届博士基础课','为新生选择课程方向，秋季结算后锁定。'));
 if(!v.waitlist)todo.push(line7(route7('schedule','staff'),'check-circle','teal7','本学期课位充足','查看教学、科研与指导时间的分配。'));
 const past=v.reports.at(-1),line=v.rankings[v.cutoff-1], r=opponent7(v), c=challenge7(v), difference=v.score-line.score;
 const label='第 '+v.year+' 学年 · '+v.season+'学期';
 const aspiration=v.honors.endings.find(x=>x.id===v.honors.pinned);
 const metrics=m7('wallet','机动经费',v.cash,'单位',v.finance.frozen?'财务整改中':'预计本期结余 '+delta7(v.finance.net),'blue7',route7('finance','ledger'))+
 m7('flag','学系声望',v.reputation,'/ 100','影响引才与生源','teal7',route7('finance','reputation'))+
 m7('users','核心课候补',v.waitlist,'人',v.capacity+' 个课位 · '+v.undergrads+' 名学生','amber7',route7('schedule','teaching'))+
 m7('trophy',end?'最终排名':'预测排名',v.rank,'/ 20','本轮续任线 · 第 '+v.cutoff+' 名','purple7',route7('ranking'),v.grade);
 const progress=Array.from({length:10},(_,i)=>'<i class="'+(i<ct-1||end&&i===ct-1?'past7':i===ct-1?'at7':'')+'"></i>').join('');
 const bars=[['代表作质量','quality'],['发表数量','quantity'],['博士发展','phd'],['本科教学','teaching']].map(([name,k],i)=>
  '<div class="bar7 color7-'+i+'"><span>'+name+'<small class="weightLabel8">'+[30,10,30,30][i]+'%</small></span><div><i style="width:'+Math.min(100,Math.max(0,v[k]))+'%"></i></div><b>'+fmt(v[k])+'</b></div>').join('');
 const prefix7=first?'主任，开学了':end?v.ending:ct===10?'五年评估到了':spring?'春季，去留之间':'秋季，新一届报到';
 const period7=end?'任期结束':'第 '+v.cycle+' 轮评估';
 const cards=end?line7(route7('ending'),'archive','blue7',v.ending,'查看任期履历、达成的成就与最终题词。')+line7('data-main="new"','flag','amber7','接下新聘书','更换上任任务、情景或五届续任线。'):todo.slice(0,3).join('')+(todo.length>3?'<details class="extra7"><summary>其余 '+(todo.length-3)+' 项安排 '+icon('chevron-down')+'</summary>'+todo.slice(3).join('')+'</details>':'');
 const active7='<span class="actcount7" aria-label="剩余介入 '+v.interventions+' 次">主任介入 '+Array.from({length:2},(_,i)=>'<i class="'+(i<v.interventions?'on7':'')+'"></i>').join('')+'<b>'+v.interventions+' / 2</b></span>';
 const earnings=(past?.events||[]).filter(x=>!x.startsWith('导学共研')).slice(0,2);
 
 return '<section class="campus7 '+(spring?'spring7':'')+'"><div class="view7">'+campusArt7+'</div><div class="btext7">'+
 '<div class="dateline7">'+icon('landmark')+'东岭大学经济系<span></span>'+esc(label)+'</div>'+
 '<h1>'+esc(prefix7)+'</h1><p>'+esc(first&&state.chair8?'许老师把钥匙给了你，系办把课表也送来了。':twist7(v))+'</p><div class="cta7"><button class="gold7" data-main="'+(end?'ending':'advance')+'">'+icon(end?'archive':'play')+(end?'查看履历':ct===10?'提交五年评估':'推进本学期')+'</button>'+
 (end?'<button data-main="new">开始新任期</button>':'<button data-main="planner7">'+icon('calendar-days')+'试排课表</button>')+'</div></div>'+
 portraitDesk8(v)+'<button class="bannerTag7" data-route="honors">'+icon('trophy')+esc(aspiration?.title||'办系志向与成就')+icon('chevron-right')+'</button></section>'+
 prompts8(v)+'<section aria-label="本系指标" class="meters7">'+metrics+'</section>'+
 '<div class="split7"><section class="panel7">'+heading7('inbox',end?'任期交接':'主任待办','',end?'':active7)+cards+'</section>'+
 '<section class="panel7">'+heading7('chart','学科评估',route7('ranking'),'全部排名')+'<div class="gauges7"><div class="time7"><b>'+period7+'</b><span>第 '+ct+' / 10 学期</span></div><div class="ticks7">'+progress+'</div>'+bars+
 '<div class="floor7">综合得分 <b>'+fmt(v.score)+'</b><span class="'+(v.rank>v.cutoff?'warn7':'')+'">'+(v.rank===v.cutoff?'位于续任线':difference<0?'距续任线 '+fmt(-difference)+' 分':difference>0?'高于续任线 '+fmt(difference)+' 分':'与续任线同分')+'</span></div></div></section></div>'+
 '<div class="split7"><section class="panel7">'+heading7('mail','系办动态','data-main="letters7"','信箱'+(issue?' · 1 封待办':''))+
 '<div class="updates7">'+v.office.pending.map(x=>'<p><b>待回信</b><span>'+esc(x.title)+' · '+esc(Game.date(x.due))+'</span></p>').join('')+
 (earnings.length?earnings.map(x=>'<p><b>'+esc(Game.date(past.term))+'</b><span>'+esc(x)+'</span></p>').join(''):'<p><b>前任留言</b><span>许承平教授下学期末退休。新老师到岗要等一个学期，记得提前找人。</span></p>')+
 '<div class="jump7"><button class="link7" data-route="history">学期纪要'+icon('chevron-right')+'</button><button class="link7" data-route="finance" data-focus="ledger">收支与承诺'+icon('chevron-right')+'</button><button class="link7" data-route="honors">志向与成就'+icon('chevron-right')+'</button></div></div></section>'+
 '<section class="panel7">'+heading7('flag',c?'挑战对手':'校际竞争','data-main="race7"',end||c||ct>2?'对比实力':'选择对手')+'<div class="updates7"><div class="rival7"><span>第 '+r.rank+' 名</span><b>'+esc(r.name)+'</b><strong>'+fmt(r.score)+' 分</strong></div><p>'+esc(r.strategy)+' · '+esc(r.move)+'</p><div class="fine7">'+(c?c.closed?esc(c.outcome):'本轮胜出可获经费 +'+c.bonus+'、声望 +'+c.prestige+'。':end?'任期已结算。':ct<=2?'本轮可指定一所强校，五年评估时决出胜负。':'距东岭最近的对手 · 总分相差 '+fmt(Math.abs(r.score-v.score))+' 分')+'</div></div></section></div>';
}
function schoolTools7(v){
 const c=challenge7(v), rival=opponent7(v);
 return '<div class="tools7"><div><b>'+esc(c?'挑战目标 · '+rival.name:'校际挑战')+'</b><span>'+(c?.closed?esc(c.outcome):c?'东岭 '+fmt(v.score)+' 分，'+esc(rival.name)+' '+fmt(rival.score)+' 分。':v.ended||v.cycleTerm>2?'本轮已截止。点击排名中的校名查看对手的计划。':'前两学期可报名。选定对手后，以五年评估名次决胜。')+'</span></div><button class="btn btn-small" data-main="race7">'+(c||v.ended||v.cycleTerm>2?'对照院系':'选择对手')+'</button></div>';
}

function calendar(v){
 if(v.ended)return '';
 const entries=[];
 const add=(term,label,route,focus='')=>{if(term>=v.term&&term<=v.term+1)entries.push({term,label,route,focus});};
 for(const p of v.papers)if(p.stage==='返修')add(p.deadline,'《'+p.title+'》返修截止','research','paper:'+p.id);
 for(const f of v.faculty){
   const departure=Math.min(f.retire,f.departAfter??Infinity);
   if(departure>=v.term && departure<=v.term+1){
     const reason=departure===f.retire?'将在 '+People.profile(state,f,'faculty').retireAge+' 岁退休':'将转任外校';
     add(departure,f.name+reason+'，安排项目与学生交接','schedule','faculty:'+f.id);
   }
 }
 for(const c of v.promises)if(['待兑现','履行中'].includes(c.status))add(c.due,c.name+'的约定到期','finance','ledger');
 if(v.term<50)add(v.term%2?v.term+1:v.term,'春季教职、晋升与年度荣誉评审','league','honors');
 add(v.cycle*10,'本届学科评估封存','ranking');
 if(!entries.length)return '';
 return '<section class="section-card v6-calendar"><div class="section-head"><h2>'+icon('calendar')+'两学期日历</h2></div><div class="v6-dates">'+entries.sort((a,b)=>a.term-b.term).slice(0,5).map(e=>'<button class="v6-date" data-route="'+e.route+'" data-focus="'+esc(e.focus)+'"><small>'+esc(Game.date(e.term))+'</small><span>'+esc(e.label)+'</span></button>').join('')+'</div></section>';
}
function render(){
 const v=Game.view(state);nav(v);main.dataset.page=page;
 if(page==='home'){
       main.innerHTML=home(v)+calendar(v)+'<footer class="foot7"><span>作者 · yizhou_demog</span><span>仅供娱乐</span><span>v8 · '+(state.v6Difficulty==='pressure'?'高压':'常规')+'任期 · 第 '+v.term+' / 50 学期</span><button class="link7" data-main="settings">存档与新任期</button></footer>';
}else if(['league','scholarTable','yearAwards'].includes(page))LeagueUI.mount(main,state,v,helpers);
 else if(page==='honors')HonorsUI.mount(main,state,v,helpers);
 else if(page==='ending')HonorsUI.ending(main,state,v,helpers);
 else {
   Panels.mount(main,page,state,v,helpers);
   if(page==='ranking')main.querySelector('.gp-stat-grid')?.insertAdjacentHTML('afterend',schoolTools7(v));
  }
 renderSave();MobilePlay.refresh();
}
function guide(){
 const entries=[
   ...(state.chair8?[['你也是教员','点校园右上角的头像查看本人档案。每学期一格行政固定，另两格可调。栖霞的卓越经济学者称号保留至东岭任内，原校经费不转入。可在存档设置中开关第一轮的任期提示。']]:[]),
   ['上任第一天','你有 25 年、50 个学期，每 10 个学期评估一次。先看「主任待办」，再用「试排课表」比较方案。点「推进本学期」可以先检查风险，确认结算才会推进时间。每学期有 2 次主任介入，不用则作废。'],
   ['校际挑战与竞聘','每轮前两个学期，可挑战一所名次更高或位列前三的院系。封存评估时必须超过对方。前三、四至八名、其余目标分别奖励 7、5、3 单位经费和 3、2、1 点声望。没有超过会减 1 点声望。报名后不可改选，也可不报名。对手会根据师资和短板投资，临近续任线时会在评估前冲刺。招聘报价已考虑竞聘和原校挽留。'],
   ['系办信箱','有时会收到校园来信。打开待办即可作答，逾期按信中注明的默认选项办理。部分选择在一至两个学期后才见分晓。历次决定与回信可在「系办动态」的信箱中重读。'],
   ['试排课表','课位不足时，每次最多调整 4 位教师。推进论文、加强指导每次最多各调 2 位。先看变动再应用。可在手动修改课表或推进学期前撤销最近一次试排。照常保存课表，撤销记录只在本次打开游戏期间保留。'],
   ['第一学期怎样安排','核心课有 40 人候补。把陈知远的一格科研改给教学，可以增加 24 个座位，但这篇返修稿也会少一格主笔时间。你可以付费临聘讲师，给返修腾出时间。研究助理只能放大作者已投入的工作。'],
   ['秋季选人，春季看去向','每届三位博士申请人竞争两个资助名额。比较申请材料，决定是否用一次介入面谈，再选择导师。每年秋季可为本届新生确定基础课。在读档案记录课程和指导带来的变化，毕业后仍能翻查录取时的判断。'],
   ['学术求职季','秋季具备条件的学生形成求职论文初稿。春季可把两次主任介入中的一次用于模拟报告，春季结算时查看巡讲、匹配和去向。学位完成后结束资助，已毕业的学术候选人仍可等待签约。政策和业界去向也按本人志向计入培养成绩。'],
   ['师资、声望和承诺','每位教师每学期三格时间，主任有一格固定行政。春季可提名一位业绩达标的青年教师晋升。学系声望影响签约和新一届人才机会，已送达的材料固定。挖角与捐赠会送进主任待办，选择前可查看未来薪资、课表和逾期处理方式。'],
   ['学者排名与引才','在「师资与引才」按科研、教学或指导查看个人排名。想补眼前的短板，可以向外校教师开出安家费和期薪；想培养新人，秋季先看应届博士的材料，春季再开教职报价。两种招聘与常规应聘共用 12 个岗位，签约后下学期到岗。'],
   ['退休与交接','讲师、助理教授和副教授在 60 岁退休，教授和系主任在 63 岁退休。获得「卓越经济学者」后可以任职到 65 岁，「国际经济学会会士」到 70 岁；同一人按最高适用年龄退休。教师在达龄的学期完成最后一次教学和指导，学期末离岗。可提前在排班页安排论文接手人，在博士生档案里更换导师。'],
   ['年度人才荣誉','每年春季结算时评出青年、资深和会士三个层级的学术荣誉。历届得主与获奖学校都可查阅，东岭获得的声望与专项拨款会进入系里的账目。'],
   ['志向、成就和离任交接','在「成就与结局」里，可以置顶一条办系路线。八项经营成就之外，新任期另有一项隐藏成就；五届任满后，根据真实的人事、论文、教学和财务记录结算十二种圆满题词。同局可获得多项，并能用同一个开局尝试另一种打法。'],
   ['五年一次续任评估','20 个系按代表作质量 30%、发表数量 10%、博士发展 30%、本科教学 30% 排名。常规任期前 15 名入围。高压任期五届续任线为 15、15、14、14、13 名。财务缺口长期无法偿付也可能提前离任。'],
 ];
 openModal('新主任上任手册',entries.map(([title,body])=>'<h3>'+title+'</h3><p>'+body+'</p>').join('')+'<p class="muted tiny">进度保存在当前浏览器。换设备前可在存档设置里导出。</p><div class="dialog-actions"><button class="btn btn-primary" data-main="close">返回办公室</button></div>');
}
function openOffice(){
 const issue=Game.view(state).office.issue;
 if(!issue){closeModal();return}
 const choices=issue.choices.map(c=>'<button class="office-choice" data-main="office-choice" data-issue="'+esc(issue.id)+'" data-choice="'+esc(c.id)+'" '+(c.enabled===false?'disabled':'')+'><strong>'+esc(c.label)+'</strong><span>'+esc(c.detail)+'</span>'+(c.enabled===false&&c.reason?'<small>'+esc(c.reason)+'</small>':'')+'</button>').join('');
 openModal(issue.title,(issue.type==='rare'?'<div class="fine7">校园来信 · '+esc(issue.category)+'　'+esc(Game.date(issue.due))+'</div>':'')+'<p>'+esc(issue.body)+'</p><div class="office-choices">'+choices+'</div><p class="muted tiny">'+esc(Game.date(issue.due))+'结算前有效。逾期处理为「'+esc(issue.defaultLabel)+'」。</p>');
}
function cutoffDecision(v){
 if(state.deadlineHandled===v.term)return null;
 const meeting=v.promises.find(p=>p.kind==='meeting'&&p.status==='待兑现'&&p.due===v.term);
 if(meeting&&v.interventions>0&&v.students.some(d=>d.id===meeting.person&&d.coached!==v.term))return {title:meeting.name+'的辅导约定今天到期',desc:'兑现需要一次主任介入。忽略本次约定会影响学生的求职准备和信任。',label:'兑现约定 · 1 次介入',type:'coach',id:meeting.person};
 const paper=v.papers.find(p=>p.stage==='返修'&&p.deadline===v.term&&p.assisted!==v.term&&p.authorSlots>0);
 if(paper&&paper.progress+paper.plannedGain<95&&v.cash>=2)return {title:'《'+paper.title+'》返修截止',desc:paper.leadName+'可以获得研究助理支援。增拨经费能加快修改，录用由期刊决定。',label:'拨研究助理经费 · 2 单位',type:'assist',id:paper.id};
 const student=v.students.find(d=>d.stage==='求职'&&d.coached!==v.term);
 if(student&&v.interventions>0)return {title:student.name+'正在准备求职报告',desc:'你可以抽出一次主任介入陪练，改善本期进展和求职准备。',label:'安排模拟面试 · 1 次介入',type:'coach',id:student.id};
 return null;
}
function cutoffHtml(v){
 const d=cutoffDecision(v);
 if(!d)return state.deadlineHandled===v.term?'<p class="notice">本次截止日事项已处理，资源已计入当前安排。</p>':'';
 return '<div class="cutoff"><span class="cutoff-label">'+icon('clock')+'截止日事项</span><h3>'+esc(d.title)+'</h3><p>'+esc(d.desc)+'</p><button class="btn btn-small" data-main="deadline">'+esc(d.label)+'</button></div>';
}
function handleCutoff(){const v=Game.view(state),d=cutoffDecision(v);if(!d)return;const r=act(d.type,{id:d.id});if(r.ok){state.deadlineHandled=v.term;save()}confirmAdvance()}
function closeoutRisks(v){
 const issues=[];
 if(v.office.issue)issues.push('<div class="notice">「'+esc(v.office.issue.title)+'」尚待答复，结算时将按「'+esc(v.office.issue.defaultLabel)+'」处理。 <button class="text-btn" data-main="office">处理急件</button></div>');
 const late=v.papers.filter(p=>p.stage==='返修'&&p.deadline<=v.term&&(p.progress+p.plannedGain<95||p.authorSlots===0));
 if(late.length)issues.push('<div class="notice">本期有 '+late.length+' 篇返修稿按当前排班会逾期。<button class="text-btn" data-route="research" data-focus="paper:'+esc(late[0].id)+'">去调整</button></div>');
 const idle=v.papers.filter(p=>p.assisted===v.term&&p.authorSlots===0&&['返修','工作论文'].includes(p.stage));
 if(idle.length)issues.push('<div class="notice">《'+esc(idle[0].title)+'》已配助理，主笔本期科研为零，稿件不会推进。 <button class="text-btn" data-route="schedule">调整排班</button></div>');
 return issues.join('');
}
function seasonalReminder(v){
 if(admissionsAvailable(v))return '<div class="notice">本届还有 '+v.admissionSeats.remaining+' 个博士资助名额。结算后结束本届招生。 <button class="text-btn" data-route="students" data-focus="applicants">查看申请</button></div>';
 if(v.promotions.cases.some(c=>c.canNominate))return '<div class="notice">本春季还有一次晋升提名机会。符合条件的教师也可以留到明年参评。 <button class="text-btn" data-route="people" data-focus="promotions">查看业绩</button></div>';
 return '';
}
function confirmAdvance(){const v=Game.view(state);if(v.ended)return ending();const closing=v.term%10===0;openModal(closing?'提交五年评估':'结算本学期','<p>将按目前的分工结算第 '+v.year+' 学年'+esc(v.season)+'学期。教师时间、招生和已签的聘约会影响结果。</p><div class="term-grid"><div>核心课候补<b>'+fmt(v.waitlist)+' 人</b></div><div>机动经费<b>'+fmt(v.cash)+'</b></div><div>剩余介入<b>'+fmt(v.interventions)+' 次</b></div></div>'+closeoutRisks(v)+seasonalReminder(v)+(v.term%2===0?'<p class="notice">春季年度人才荣誉自动评审，本期可额外推举一人。 <button class="text-btn" data-route="league" data-focus="honors">查看评审单</button></p>':'')+cutoffHtml(v)+(closing?'<p class="notice">本学期末将封存五年成绩。本届第 '+v.cutoff+' 名为续任线。</p>':'')+'<div class="dialog-actions"><button class="btn" data-main="close">继续安排</button><button class="btn btn-primary" data-main="commit">'+(closing?'封存并评估':'确认结算')+'</button></div>')}
function reportDelta7(old,v){
 const now=v.history.at(-1);
 if(!now)return '';
 const swing=old.rank-now.rank;
 const urgent=(!v.ended&&v.office.issue)?'<button class="office-choice" data-main="office"><strong>新学期来信 · '+esc(v.office.issue.title)+'</strong><span>'+esc(v.office.issue.person)+' · 点此查看并答复</span></button>':'';
 return '<div class="term-grid"><div>本期排名<b>第 '+now.rank+' 名'+(swing?' '+(swing>0?'↑':'↓')+Math.abs(swing):'')+'</b></div><div>评估总分<b>'+fmt(now.score)+'</b></div><div>期末账面余额<b>'+fmt(now.cash)+'</b></div></div>'+urgent;
}
function reportItems(events){
 const show=list=>list.map(t=>'<li>'+esc(t)+'</li>').join('');
 return '<ul>'+show(events.slice(0,3))+'</ul>'+(events.length>3?'<details class="more-report"><summary>查看其余 '+(events.length-3)+' 条系务记录</summary><ul>'+show(events.slice(3))+'</ul></details>':'');
}
function honorsNotice(v,term){
 if(term%2)return '';
 const winners=v.scholars.history.filter(r=>r.year===term/2);
 const ours=winners.filter(r=>r.school===v.boardName);
 const announcement=ours.length?ours.map(r=>r.name+'获「'+r.label+'」').join('，')+'。':'本年度共有 '+winners.length+' 位学者获选。';
 return '<p class="notice">'+esc(announcement)+' <button class="text-btn" data-route="league" data-focus="honors">查看本届人才荣誉</button></p>';
}
function progressNotice(v,assessment){
 const h=v.honors, pinned=h.endings.find(x=>x.id===h.pinned);
 const earned=h.recent.map(x=>x.title).join('、');
 return (earned?'<div class="notice">新成就 · '+esc(earned)+' <button class="text-btn" data-route="honors">查看获称事由</button></div>':'')+(assessment&&pinned?'<div class="notice">'+esc(pinned.title)+' · '+esc(pinned.progress)+'</div>':'')+(assessment?assessmentNote(assessment):'');
}
function assessmentNote(a){
 const line=a.cutoff||15, boundary=a.table[line-1];
 const scores=[['代表作质量',a.quality],['发表数量',a.quantity],['博士发展',a.phd],['本科教学',a.teaching]].sort((a,b)=>b[1]-a[1]);
 const near=a.table.filter(r=>!r.self&&Math.abs(r.rank-a.rank)<=1).slice(0,2).map(r=>r.name);
 return '<p>续任线第 '+line+' 名 · 与分界线相差 '+fmt(a.score-boundary.score)+' 分。'+(near.length?'相邻院系有'+esc(near.join('、'))+'。':'')+'本届最高分项为'+scores[0][0]+'（'+fmt(scores[0][1])+'），最低为'+scores[3][0]+'（'+fmt(scores[3][1])+'）。</p>';
}
function commit(){undo7=null;const old=Game.view(state);if(old.ended)return ending();const r=act('advance',{});if(!r.ok){closeModal();return toast(r.message)}const v=Game.view(state),rep=v.reports.at(-1),assessment=rep?.assessment;openModal('第 '+old.year+' 学年'+old.season+' · 学期结算',reportDelta7(old,v)+(assessment?'<p><span class="report-grade">'+esc(assessment.grade)+'</span>　五年评估第 '+esc(assessment.rank)+' 名</p>':'') + progressNotice(v,assessment) + honorsNotice(v,old.term) + reportItems((rep?.events||[r.message]).filter(text=>!text.startsWith('办系志向「')&&!text.startsWith('本期新成就 · '))) + (v.ended?'<p class="notice">'+esc(v.ending)+'</p>':'')+'<div class="dialog-actions"><button class="btn" data-route="history">查看任期档案</button><button class="btn btn-primary" data-main="'+(v.ended?'ending':'close')+'">'+(v.ended?'查看最终履历':'进入下一学期')+'</button></div>')}
function ending(){navigate(state.ended?'ending':'honors')}
function publicPlayUrl(loc){
 if(loc.protocol!=='https:'&&loc.protocol!=='http:')return '';
 return loc.origin+loc.pathname.replace(/index[.]html$/i,'');
}
const webGameUrl=publicPlayUrl(window.location);
document.querySelector('meta[property="og:url"]').content=webGameUrl;
if(webGameUrl)document.querySelector('meta[property="og:image"]').content=new URL('./campus.png',webGameUrl).href;
const gameShare = {
 title:document.querySelector('meta[property="og:title"]').content,
 text:document.querySelector('meta[property="og:description"]').content,
 url:webGameUrl
};
function shareCopyText(){
 return '《这个经济系，交给你了》｜开学第一天，核心课有 40 人候补，陈教授的返修稿也快到期了。给你 25 年，和另外 19 个经济系竞争，你能带东岭大学拿到第几名？\n点开就能玩 '+gameShare.url;
}
function openShare(){
 const canShareLink=typeof navigator.share==='function' && (!navigator.canShare || navigator.canShare(gameShare));
 const credits='<p class="share-game-title">《'+esc(gameShare.title)+'》</p><p class="game-credit">作者：<b>yizhou_demog</b></p><p class="game-disclaimer">本游戏仅供娱乐。游戏中的院校、人物、人才称号和评估规则均为虚构。</p>';
 const online=gameShare.url?'<section><h3>分享游戏 · v8</h3><label class="share-label" for="play-link">试玩链接</label>'+
  '<input id="play-link" class="share-link" type="text" readonly value="'+esc(gameShare.url)+'">'+
  '<div class="share-buttons">'+(canShareLink?'<button type="button" class="btn btn-primary" data-main="system-share">分享链接</button>':'')+
  '<button type="button" class="btn '+(canShareLink?'':'btn-primary')+'" data-main="copy-link">复制链接</button>'+
  '<button type="button" class="btn" data-main="copy-post">复制微博文案和链接</button></div>'+
  '<textarea id="post-copy" aria-label="微博文案和链接" readonly rows="4" style="width:100%;margin-top:12px;padding:10px;line-height:1.65;border-radius:10px;border:1px solid var(--line);background:#f5f8ff;color:var(--ink)">'+esc(shareCopyText())+'</textarea>'+
  '<p>每个人的进度都保存在自己的浏览器里。分享链接不包含存档。</p></section>':'';
 const offline='<section id="mobile-offline-panel"><h3>把离线版发给朋友</h3><p data-mobile-status role="status"></p><p data-mobile-tip></p><div class="share-buttons" data-mobile-buttons></div></section>';
 const sections=online+offline;
 openModal('邀请朋友来当系主任','<div class="mobile-share">'+credits+sections+'</div>');
 MobilePlay.show(document.querySelector('#mobile-offline-panel'));
}
async function copyPlayLink(post=false){
 const field=document.getElementById(post?'post-copy':'play-link');
 if(!field)return;
 const copied=post?'微博文案和链接已复制':'试玩链接已复制';
 if(navigator.clipboard?.writeText){
  try{await navigator.clipboard.writeText(field.value);toast(copied);return;}catch{}
 }
 if(!field.isConnected)return;
 field.focus();field.select();field.setSelectionRange(0,field.value.length);
 try{if(document.execCommand('copy')){toast(copied);return;}}catch{}
 toast('已选中，请长按复制');
}
async function systemShare(){
 try{await navigator.share(gameShare)}
 catch(error){if(error?.name!=='AbortError')toast('可复制链接或微博文案分享')}
}
function settings(){openModal('存档与任期 · v8','<p class="game-credit">作者：yizhou_demog · 仅供娱乐</p><p>进度保存在当前浏览器。本版可导入 v6、v7 和 v8 的 JSON 存档。换浏览器、移动文件或清理缓存前，请先导出存档。</p><div class="settings-list">'+(state.chair8?'<button class="btn" data-main="dossier8">我的档案</button><button class="btn" data-main="toggle8">'+(state.quiet8?'开启任期提示':'关闭任期提示')+'</button>':'')+'<button class="btn" data-main="title8">返回主菜单</button><button class="btn" data-main="export">导出存档</button><button class="btn" data-main="import">导入存档</button><button class="btn danger" data-main="new">开始新任期</button></div><input id="load-file" type="file" accept=".json,application/json" hidden>')}
function resetDialog(){Start8.create(false)}
function exportSave(){const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify({format:1,state,honorsArchive:HonorsUI.exportArchive()})],{type:'application/json'}));a.href=u;a.download=gameShare.title+'-v8-主任任期-第'+Game.view(state).term+'学期.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2500);toast('存档已导出')}
let imported=null,importedArchive=null;
async function readFile(file){try{if(!file||file.size>8000000)throw Error();const j=JSON.parse(await file.text());if(j.format===5){toast("这是另一版本的存档。请从本游戏的「存档设置」导出 JSON。");return;}if(j.format!==1||!valid(j.state))throw Error();imported=j.state;importedArchive=j.honorsArchive;const v=Game.view(imported);openModal('载入这份存档？','<p>第 '+v.year+' 学年'+esc(v.season)+'，已完成 '+v.reports.length+' 个学期。确认后将替换当前进度。</p><div class="dialog-actions"><button class="btn" data-main="close">取消</button><button class="btn btn-primary" data-main="load">确认载入</button></div>')}catch{toast('无法读取该存档，请选择从游戏导出的 JSON 文件。')}}
document.addEventListener('click',e=>{const route=e.target.closest('[data-route]');if(route){
 let id=route.dataset.route,focus=route.dataset.focus;
 if(id==='people'){LeagueUI.focus(focus==='market'?'applicants':focus||'team');id='league';}
 else if(id==='league'&&focus){
   if(focus==='honors')id='yearAwards';else if(focus==='ranking')id='scholarTable';else LeagueUI.focus(focus);
 }else if(id==='league')LeagueUI.focus('team');
 if(focus&&!['league','people'].includes(route.dataset.route)&&window.Panels?.focus)Panels.focus(id,focus.split(':')[0],focus.split(':')[1]);
 return navigate(id);
}
const btn=e.target.closest('[data-main]');if(!btn)return;if(btn.dataset.main==='close')return closeModal();switch(btn.dataset.main){
 case 'title8':return Start8.home();
 case 'dossier8':return dossier8();
 case 'class8':return firstClass8();
 case 'addClass8':return addClass8(btn.dataset.id);
 case 'dismiss8':state.tipDismiss8=state.term;save();return render();
 case 'toggle8':state.quiet8=!state.quiet8;save();render();return settings();
 case 'planner7':return planner7();
 case 'try7':return try7(+btn.dataset.idx);
 case 'undo7':return undoPlan7();
 case 'letters7':return letters7();
 case 'race7':return openRace7(btn.dataset.id);
 case 'raceSign7':if(act('challenge7',{id:btn.dataset.id}).ok)closeModal();return;
 case 'office':openOffice();break;case 'office-choice':{
 const result=act('officeChoice',{id:btn.dataset.issue,choice:btn.dataset.choice});
 if(result.ok){closeModal()}else{openOffice()}break;
}case 'more':more();break;case 'share':openShare();break;case 'system-share':systemShare();break;case 'copy-link':copyPlayLink();break;case 'copy-post':copyPlayLink(true);break;case 'guide':guide();break;case 'settings':settings();break;case 'new':resetDialog();break;case 'advance':case 'work-advance':confirmAdvance();break;case 'commit':commit();break;case 'deadline':handleCutoff();break;case 'ending':ending();break;case 'export':exportSave();break;case 'import':document.querySelector('#load-file').click();break;case 'load':if(imported){if(state)HonorsUI.remember(state);Start8.leave();undo7=null;state=imported;imported=null;if(importedArchive)HonorsUI.importArchive(importedArchive);importedArchive=null;save();navigate('home');toast('已载入存档')}break}});
document.addEventListener('change',e=>{if(e.target.id==='opponent7')return openRace7(e.target.value);if(e.target.id==='load-file')readFile(e.target.files[0]);if(e.target.id==='mission')resetMission=e.target.value});
modal.addEventListener('click',e=>{if(e.target===modal)closeModal()});
document.addEventListener('keydown',e=>{if(modal.hidden)return;if(e.key==='Escape')return closeModal();if(e.key==='Tab'){const items=[...modal.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not([hidden]):not(:disabled),textarea,summary,a[href]')].filter(el=>el.getClientRects().length);if(!items.length)return;if(e.shiftKey&&(document.activeElement===items[0]||document.activeElement===modal.querySelector('.dialog'))){e.preventDefault();items.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}}});
window.addEventListener('storage',e=>{if(e.key===key){const newer=restore();if(newer){undo7=null;state=newer;if(Start8.active())return;closeModal();render();toast('已同步其他标签页的进度')}}});
document.querySelector('#crest').innerHTML='<svg viewBox="0 0 42 46" fill="none" aria-hidden="true"><path fill="#3454ba" d="M2 5L21 1 40 5v15q0 15-19 25Q2 35 2 20Z"/><path d="M6 8l15-3 15 3v12q0 12-15 20Q6 32 6 20Z" stroke="#7791e8" stroke-width=".9"/><path d="M9 16l12-6 12 6-12 6Z" fill="#ffda87"/><path d="M12 20v8l9 5 9-5v-8l-9 5z" fill="white"/><path stroke="#4464c3" stroke-width="1.6" d="M21 24v10"/><path d="M32 16v8" stroke="#ffda87" stroke-width="1.5"/></svg>';
// The prologue replays a separate, fixed spring on each visit. No career, archive
// or random number from the live Dongling game is read or stored here.
const Practice8 = (() => {
  function run(profile, step=0) {
    const s=Game.create('qixia-1'); s.prologue8=true;
    const [author,chair]=s.faculty, student=s.students[0], paper=s.papers[0];
    s.term=10;
    s.cash=40;
    s.reputation=95;
    s.undergradCohorts=[60,60,60,60];
    // Nine terms of sealed teaching, PhD performance and already accepted work.
    s.ledger.n=9;
    s.ledger.phd=9*93.6;
    s.ledger.teaching=9*90.5;
    s.ledger.works=[96,94,92,91,88,81,79,77].map((quality,i)=>({id:'q'+i,title:'前期成果 '+(i+1),quality}));
    s.previous=[96,90,94,91];
    const former=s.rivals.find(r=>r.name==='栖霞大学');
    if(former)Object.assign(former,{name:'东岭大学',scores:[65,56,61,64],anchor:62});
    Object.assign(chair,{name:profile.name,field:profile.field,role:'副系主任',slots:['admin','research','research']});
    Object.assign(author,{name:profile.name==='顾嘉宁'?'乔静宜':'顾嘉宁',role:'副教授'});
    Object.assign(paper,{title:'高铁开通与企业创新',leadName:author.name,progress:55,target:'top',deadline:10});
    s.papers=[paper];
    s.students.forEach(d=>{const f=s.faculty.find(x=>x.id===d.mentorId);d.mentorName=f.name;d.field=f.field;});
    Object.assign(student,{name:profile.name==='夏时雨'?'方思齐':'夏时雨',progress:96,marketDraft:{term:9,paper:81},prep:44});
    function act(op,data){
      const res=Game.act(s,op,data);
      if(!res.ok)throw Error(res.message);
      return res;
    }
    if(step>=1)act('slot',{id:chair.id,index:2,kind:'teach'});
    if(step>=2)act('assist',{id:paper.id});
    if(step>=3)act('coach',{id:student.id});
    const view=Game.view(s), manuscript=view.papers[0];
    const details={wait:view.waitlist,teach:view.teachingScore,cash:view.cash,interventions:view.interventions,
      author:author.name,paper:paper.title,progress:manuscript.progress,gain:manuscript.plannedGain,
      student:student.name,prep:student.prep};
    const result=step>=4?act('advance').report.assessment:view;
    const {score,rank,grade,quality,quantity,phd,teaching}=result;
    const destination=s.alumni.find(d=>d.id===student.id)?.destination||'';
    return {...details,score,rank,grade,quality,quantity,phd,teaching,accepted:paper.stage==='录用',destination};
  }
  return {run};
})();

function portraitDesk8(v){
 if(!state.chair8)return '';
 const p=Profile8.normalize(state.chair8),f=v.faculty.find(x=>x.id==='f2');
 return '<button class="cast8" data-main="dossier8" title="查看我的学术档案" aria-label="我的学术档案，'+esc(p.name)+'">'+(f?FaceCard.avatar(state,f,'faculty'):Profile8.avatar(p,65))+'<span>'+esc(p.name)+'<small>我的档案</small></span>'+icon('chevron-right')+'</button>';
}
function dossier8(){
 const v=Game.view(state),p=Profile8.normalize(state.chair8),f=v.faculty.find(x=>x.id==='f2');
 const row=v.scholars.rows.find(x=>x.id==='f2'),age=f?People.profile(state,f,'faculty').age:65;
 const mine=v.papers.filter(x=>x.leadId==='f2'),ds=v.students.filter(x=>x.mentorId==='f2');
 const old=(state.office?.history||[]).filter(x=>x.story8);
 const letters=old.toReversed?old.toReversed():[...old].reverse();
 const pub=mine.filter(a=>a.stage==='录用').length;
 const person='<div class="mybio8">'+Profile8.avatar(p,age)+'<div><strong>'+esc(p.name)+'</strong>　'+age+' 岁 · '+esc(p.gender)+'<p>'+esc(p.field)+'　·　'+esc(row?.honor||'卓越经济学者')+'</p></div></div>';
 const past=state.honorBook?.awards?.qixia;
 openModal('我的学术档案',person+
  '<p>曾任栖霞大学经济系副主任，先后入选青年经济学者和卓越经济学者。40 岁回到母校东岭。'+(past?'第 '+Math.ceil(past.term/2)+' 学年，你带东岭在正式评估中超越了栖霞。':'')+'</p>'+
  '<div class="term-grid"><div>学者综合排名<b>'+(row?'第 '+row.rank+' 名':'已离任')+'</b></div><div>主笔录用<b>'+pub+' 篇</b></div><div>在带博士<b>'+ds.length+' 人</b></div></div>'+
  (f?'<h3>本学期时间</h3><p>'+f.slots.map(x=>({admin:'行政（固定）',teach:'教学',research:'科研',mentor:'指导',service:'讲席工作'})[x]||'履约').join('　/　')+'</p>':'')+
  (mine.length?'<h3>主笔项目</h3>'+mine.map(x=>'<button class="office-choice" '+route7('research','paper:'+x.id)+'><strong>《'+esc(x.title)+'》</strong><span>'+esc(x.stage)+(x.stage==='录用'?' · 质量 '+fmt(x.quality):' · 进度 '+fmt(x.progress))+'</span></button>').join(''):'')+
  (ds.length?'<h3>指导中的博士生</h3><p>'+ds.map(d=>esc(d.name)+'（'+esc(d.stage)+'）').join('、')+'</p>':'')+
  (letters.length?'<h3>故人来信</h3>'+letters.map(x=>'<details class="letter7"><summary>'+esc(x.person)+' · '+esc(x.title)+'</summary><p>'+esc(x.body)+'</p><p class="fine7">'+esc(x.summary)+'</p></details>').join(''):'')+
  '<div class="dialog-actions"><button class="btn" data-route="scholarTable">学者排名</button><button class="btn btn-primary" data-route="schedule" data-focus="faculty:f2">我的排班</button></div>');
}
function prompts8(v){
 if(!state.chair8||state.quiet8||v.ended||v.term>10||state.tipDismiss8===v.term)return '';
 const line=v.term===1&&v.waitlist?['开学第一课','谁来多开一班？先看看经费、课位和返修进度会怎么变。','比较安排','data-main="class8"']:
 v.term===1&&admissionsAvailable(v)?['秋季招生','申请人的方向和导师对口，指导就更有效。结算前可以录取两人。','查看申请',route7('students','applicants')]:
 v.term===1?['可以结算了','点「推进本学期」先核对风险，确认后才会进入春季。','核对安排','data-main="advance"']:
 v.term===2?['许老师要退休了','新教师签约后下学期到岗。先看看接班人的条件，留意长期薪酬。','春季招聘',route7('league','rookies')]:
 v.term===3?['留住年轻人','教师的教学、科研和指导都会留下记录。春季可提名一人晋升。','查看师资',route7('league','team')]:
 v.term===4?['春季人才评审','符合条件的老师会自动参评。用一次主任介入，还可以推举一人。','查看荣誉',route7('yearAwards')]:
 v.term===5?['看一眼长账','聘人之前先看未来五年的收支。短期补贴到期后，工资还得照发。','查看预算',route7('finance','ledger')]:
 v.term===6?['看看对手','找出最接近的院系，比较四个分项。下一轮前两学期可以发起挑战。','对比实力','data-main="race7"']:
 v.term===9?['评估倒计时','还有两个学期。先检查论文期限和博士生的求职准备。','查看论文',route7('research','paper')]:
 v.term===10?['第一次独立评估','本学期结算后封存成绩。进入前 '+v.cutoff+' 名才能通过本轮评估。','看分项',route7('ranking')]:null;
 if(!line)return '';
 return '<aside class="hintbar8"><div><strong>'+esc(line[0])+'</strong> <span>'+esc(line[1])+'</span></div><button class="link7" '+line[3]+'>'+line[2]+icon('chevron-right')+'</button><button class="mute8" data-main="dismiss8" aria-label="收起本学期提示" title="收起本学期提示">'+icon('x')+'</button></aside>';
}
function firstClass8(){
 const v=Game.view(state);
 if(v.ended||v.term!==1||!v.waitlist)return planner7();
 const opts=[];
 for(const id of ['f2','f1','temp']){
  const f=v.faculty.find(x=>x.id===id),sim=clone7(state),idx=f?.slots.findIndex((k,i)=>k==='research'&&!f.lockedSlots.includes(i));
  if(id==='temp'?state.lecturer:!f||idx<0)continue;
  const action=f?'slot':'lecturer',params=f?{id,index:idx,kind:'teach'}:{};
  let res=Game.act(sim,action,params);
  if(!res.ok){opts.push('<p class="fine7">'+esc(res.message)+'</p>');continue}
  const after=Game.view(sim),paper=f&&after.papers.find(x=>x.leadId===id&&x.stage!=='录用');
  const cost=paper?.stage==='返修'&&paper.authorSlots===0?'返修稿将逾期':paper&&paper.plannedGain===0?'主笔论文暂停一学期':f?'科研时间减少一格':'全系科研时间不变';
  opts.push('<button class="office-choice" data-main="addClass8" data-id="'+id+'"><strong>'+(f?(id==='f2'?'我来上':esc(f.name)+'来上'):'临聘讲师')+'　·　'+cost+'</strong><span>候补 '+v.waitlist+' → '+after.waitlist+' 人　经费 '+fmt(v.cash)+' → '+fmt(after.cash)+'　教学分 '+fmt(v.teachingScore)+' → '+fmt(after.teachingScore)+'</span></button>');
 }
 openModal('谁来多开一班？','<p>每班 24 个课位。点选方案即可安排，时间不会推进。也可以先试排一份全系课表。</p><div class="office-choices">'+opts.join('')+'</div><p class="fine7">调课可在排班页改回，临聘可在本科课务里撤回。学科排名要到学期结算才更新。</p><div class="dialog-actions"><button class="btn" data-route="schedule" data-focus="faculty:f2">自己排班</button><button class="btn btn-primary" data-main="planner7">试排全系课表</button></div>');
}
function addClass8(id){
 const f=Game.view(state).faculty.find(x=>x.id===id),index=f?.slots.findIndex((k,i)=>k==='research'&&!f.lockedSlots.includes(i));
 closeModal();
 if(state.term!==1||state.ended)return;
 if(id==='temp'){if(!state.lecturer)act('lecturer');}
 else if(index>=0)act('slot',{id,index,kind:'teach'});
}
function former8(v){
 const c=v.mobility.external.find(x=>x.id==='league-r18-1'&&x.school==='栖霞大学'&&x.status==='open');
 return c&&v.office.history.some(r=>r.code==='colleague8')?'<button class="office-choice" data-route="league" data-focus="transfers"><strong>'+esc(c.name)+' · 在职引才</strong><span>这位栖霞旧同事目前仍可联系。查看竞聘条件。</span></button>':'';
}

// The prologue is a separate rehearsal. Only accepting the appointment writes a new career.
const Start8=(()=>{
 const el=document.getElementById('entry8'),dk='econ-chair-draft-v8';
 let draft,part='title',memory=null;
 const $=id=>document.getElementById(id);
 const crest=()=>'<span class="crest8">'+$('crest').innerHTML+'</span>';
 const arrow='<svg class="i" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
 const back=(id,label)=>'<button class="back8" data-go8="'+id+'">'+icon('chevron-right')+label+'</button>';
 const btn=(id,label,cl='prim8',ic='')=>'<button type="button" class="'+cl+'" data-go8="'+id+'">'+(ic?icon(ic):'')+label+'</button>';
 const face=(gender,avatar,age)=>Profile8.avatar({gender,avatar,name:'来宾',field:'经济史'},age);
 function loadDraft(){
  try{
   let r=JSON.parse(localStorage.getItem(dk));
   if(!r||!Number.isInteger(r.scene)||r.scene<0||r.scene>8||!r.p)return null;
   return {...clean(r),p:Profile8.normalize(r.p),scene:r.scene,seed:+r.seed||newSeed(),done:r.done===true&&r.scene>=1&&r.scene<=3,direct:false};
  }catch{return null}
 }
 function clean(d){
  return {mode:['mentoring','research','teaching'].includes(d.mode)?d.mode:'balanced',scenario:d.scenario==='rebuild'?'rebuild':'standard',difficulty:d.difficulty==='pressure'?'pressure':'standard'};
 }
 function keep(){
  if(part!=='story')return;
  memory=JSON.parse(JSON.stringify(draft));
  try{localStorage.setItem(dk,JSON.stringify(draft))}catch{}
 }
 function leave(){
  el.hidden=true;el.innerHTML='';document.body.classList.remove('intro8');
  main.removeAttribute('aria-hidden');main.removeAttribute('inert');part='game';closeModal();
 }
 function screen(p,html,reset=true){
  part=p;closeModal();document.body.classList.add('intro8');el.hidden=false;
  main.setAttribute('aria-hidden','true');main.setAttribute('inert','');
  el.className='front8 '+p+'8';el.innerHTML=html;
  if(reset){window.scrollTo(0,0);el.focus({preventScroll:true})}
 }
 function home(){
  const r=memory||loadDraft();
  const current=state?Game.view(state):null;
  const name=state?.chair8?.name||'林书衡';
  const info=current?(current.ended?'查看离任履历':'第 '+current.year+' 学年 · '+current.season+'学期'):'';
  const recent=current?btn('continue','<span>继续游戏<small>'+esc(name)+' · '+info+'</small></span>'+arrow,'gold8 recent8'):'';
  const resume=r?btn('resume','<span>继续序章<small>'+esc(r.p.name)+' · '+(r.scene>=6?'东岭的邀请':'离开栖霞之前')+'</small></span>'+arrow,recent?'ghost8 recent8':'gold8 recent8'):'';
  screen('title','<div class="cover8"><div class="shell8"><div class="caph8"><div class="caption8">'+crest()+'<span>东岭大学　经济系</span></div><div class="nav8">'+btn('import','导入存档','link8','archive')+'<button class="link8" data-main="share">'+icon('share')+'分享</button></div></div>'+
   '<div class="startcol8"><div class="eyebrow8">学术生涯模拟经营</div><h1>这个经济系，<br><em>交给你了</em></h1><p>一纸聘书，二十五年。<br>你能带东岭重回巅峰吗？</p><div class="choices8">'+recent+resume+
   '<div class="choicepair8">'+btn('create','新的学术生涯'+arrow,recent||resume?'ghost8':'gold8')+btn('direct','直接赴任','simple8')+'</div></div></div>'+
   '<footer><span>yizhou_demog　·　v8</span><span>院校及人物均属虚构　仅供娱乐</span></footer></div></div>');
 }
 function create(direct){
  draft={p:Profile8.normalize({name:'林书衡',gender:'男',avatar:0,field:'公共经济学'}),direct,seed:newSeed(),scene:0,done:false,...clean({})};
  editor();
 }
 function portraits(){
  const p=draft.p;
  $('pick8').innerHTML=Array.from({length:12},(_,i)=>'<button type="button" class="portrait8" aria-label="头像 '+(i+1)+'" data-go8="portrait" data-num="'+i+'" aria-pressed="'+(i===p.avatar)+'">'+Profile8.avatar({...p,avatar:i})+'</button>').join('');
 }
 function preview(){
  const p=draft.p;
  $('large8').innerHTML=Profile8.avatar(p);
  $('signature8').textContent=p.name.trim()||'未署名';
  $('discipline8').textContent=p.field;
  $('project8').textContent='《'+Profile8.title(p)+'》';
  el.querySelectorAll('[data-go8=gender]').forEach(b=>b.setAttribute('aria-pressed',b.textContent===p.gender));
  el.querySelectorAll('[data-go8=portrait]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.num===p.avatar));
 }
 function editor(){
  const p=draft.p;
  screen('edit','<div class="frame8"><div class="cap8">'+back('title','主菜单')+'<span>这个经济系，交给你了</span></div>'+
   '<div class="creator8"><aside class="id8"><div class="camp8"></div><div class="idstamp8">'+crest()+' 栖霞大学 <i>教职工证</i></div><div class="identity8"><div id="large8"></div><div><h2 id="signature8"></h2><p>40 岁　·　教授　·　博士生导师</p><b>经济系副系主任</b></div></div>'+
   '<div class="study8"><small>研究领域</small><strong id="discipline8"></strong><small>在研论文</small><strong id="project8"></strong></div><div class="idfoot8">FACULTY　/　ECONOMICS <i></i></div></aside>'+
   '<section class="form8"><div class="formhead8"><h1>学者档案</h1>'+btn('roll','随机生成','thin8','pen')+'</div>'+
   '<div class="name8"><label>姓名<input id="name8" value="'+esc(p.name)+'" maxlength="12" autocomplete="off" placeholder="输入姓名"></label><div>性别<div class="gen8">'+btn('gender','男','pick8')+btn('gender','女','pick8')+'</div></div></div>'+
   '<div class="label8">头像</div><div id="pick8" role="group" aria-label="选择头像"></div>'+
   '<label>研究领域<select id="disciplineSelect8">'+Profile8.fields.map(f=>'<option '+(p.field===f?'selected':'')+'>'+esc(f)+'</option>').join('')+'</select></label>'+
   '<div class="hint8">领域影响论文选题与博士指导。头像和性别不影响能力。</div>'+
   '<details class="options8"><summary>任期设置 <span id="setting8"></span></summary><div class="setup8">'+
    '<label>上任任务<select id="mode8"><option value="balanced">均衡发展</option><option value="research">研究突破</option><option value="teaching">本科重建</option><option value="mentoring">博士培养</option></select></label>'+
    '<label>接任情景<select id="scenario8"><option value="standard">常规系务</option><option value="rebuild">弱系重建 · 第 18 名</option></select></label>'+
    '<label>续任要求<select id="diff8"><option value="standard">普通 · 前 15</option><option value="pressure">高压 · 最终前 13</option></select></label></div></details>'+
   '<div class="actions8">'+btn(draft.direct?'appoint':'begin', (draft.direct?'直接赴任':'进入序章')+arrow)+btn(draft.direct?'begin':'appoint',draft.direct?'体验序章':'跳过序章','thin8')+'</div>'+
   '<div class="hint8">'+(state?'新任期开始前可保留或导出原存档。':'序章约 3 分钟。两种方式的入职待遇相同。')+'</div></section></div></div>');
  $('mode8').value=draft.mode;$('scenario8').value=draft.scenario;$('diff8').value=draft.difficulty;
  summary();portraits();preview();
 }
 function summary(){
  Object.assign(draft,clean({mode:$('mode8').value,scenario:$('scenario8').value,difficulty:$('diff8').value}));
  $('setting8').textContent=[$('mode8').selectedOptions[0].textContent,draft.scenario==='rebuild'?'重建':'常规',draft.difficulty==='pressure'?'高压':'普通'].join(' · ');
 }
 function check(){
  if(part!=='edit')return true;
  const nm=($('name8').value||'').trim();
  if(!nm){$('name8').focus();toast('请在档案上签个名。');return false}
  if(!nm.replace(/[<>&`"\s]/g,'')){toast('请填写姓名');return false}
  draft.p=Profile8.normalize({...draft.p,name:nm,field:$('disciplineSelect8').value});
  if(!draft.p.name){toast('请填写姓名');return false}
  summary();return true;
 }
 function start(){
  if(!check())return;
  if(state){
   openModal('确认接任东岭大学经济系主任？','<p>开始新任期将替换本机当前进度。原有成就保留，想回顾整段任期可以先导出存档。</p><div class="settings-list"><button class="btn" data-main="export">导出原存档</button></div><div class="dialog-actions"><button class="btn" data-main="close">返回</button><button class="btn btn-primary" data-go8="confirm">开始新任期</button></div>');
  }else beginJob();
 }
 function clear(){
  memory=null;try{localStorage.removeItem(dk)}catch{}
 }
 function beginJob(){
  const d=draft;
  const next=Game.create(d.seed,d.mode,{scenario:d.scenario,difficulty:d.difficulty,profile:d.p});
  if(state)HonorsUI.remember(state);
  state=next;undo7=null;clear();leave();save();navigate('home');
 }
 function continueJob(){
  if(!state)return home();
  leave();save();navigate(state.ended?'ending':'home');
 }
 const headers=['离开栖霞之前','空出来的一格','最后一次小修','上场之前','提交学科评估','保住了','两封来信','回去，还是留下？','一把旧钥匙'];
 function story(n,done=false){
  draft.scene=n;draft.done=done;
  const p=draft.p,name=esc(p.name),school=n===8?'东岭大学':'栖霞大学';
  const who=(id)=>{
   let [v,t,about]=id===1?[face('男',7,62),'许承平','东岭大学 · 你的本科老师']:id===2?[Profile8.avatar(p),name,'栖霞大学 · 经济系副系主任']:[face('男',4,58),'章明远','栖霞大学 · 经济系主任'];
   return '<div class="speaker8">'+v+'<div><b>'+t+'</b><small>'+about+'</small></div></div>';
  };
  const next=(s='继续')=>btn('next',s+arrow);
  const prev=()=>back(n===0?'edit':'prev',n===0?'修改档案':'上一步');
  let a='',foot='',kind='',art='',subtitle='',whoid=0;
  const practice=n>=1&&n<=4;
  if(n===0){
   subtitle='评估前的最后一个春季';
   a='<div class="prose8"><p>'+name+'教授，坐。</p><p>校长昨天专门来电，说今年的学科评估，千万不要有压力。</p><p>通常他说这句话的时候，事情就比较严重了。</p><p>这学期的系务，你来主持。我在旁边看看。</p></div><div class="fine8">你今年 40 岁，是栖霞大学经济系的副主任，曾入选「青年经济学者」。全系已连续两届排名第一。距离本轮评估，只剩最后一个学期。</div>';
   foot=next('接过课表');
  }else if(practice){
   const i=n-1,d=Practice8.run(p,i+(done?1:0)),old=done?Practice8.run(p,i):d;
   const tab=['排班与科研','论文项目','博士培养','学科评估'];
   const xt=['本科教学　30%','代表作质量　30%　·　发表数量　10%','博士发展　30%','五年一轮　·　20 个系'];
   const prompt=[
    '核心课还有 24 人候补。教务处说，大学目前仍然保留着教学这项职能。',
    '两位审稿人很满意。第三位建议把论文重写一遍。编辑管这叫“小修”。',
    '这孩子的论文不错。唯一的问题是，想在九十分钟内讲完自己的整个博士生涯。',
    '前九学期的成绩已经入账。把这学期的工作交上去，看看咱们守住了没有。'
   ];
   const exp=[
    '在「排班与科研」点选教员的时间格。每格教学增加 24 个课位。你的行政时间固定，另外两格可以在教学、科研和指导之间调配。',
    '到「排班与科研 → 论文项目」配助理。主笔须留科研时间，达到 95 可交回，录用由期刊决定。',
    '在「博士培养」里安排陪练。每学期两次主任介入，过期不累积。博士进展和去向都会影响成绩。',
    '前三篇代表作决定质量分。博士发展和本科教学看十个学期的平均表现，临时突击可不容易。'
   ];
   const meter=(label,before,after,unit='')=>'<div><small>'+label+'</small><b>'+(before!==after?'<s>'+fmt(before)+'</s> '+arrow:'')+fmt(after)+unit+'</b></div>';
   const stats=(b,c)=>'<div class="meters8">'+b+c+'</div>';
   const cmd=(str)=>btn('apply',str, 'prim8 action8', 'plus');
   const badge=(str)=>'<p class="success8">'+icon('check-circle')+str+'</p>';
   let task='';
   if(i===0){
    task='<div class="paper8">'+Profile8.avatar(p)+'<div><b>'+name+'　·　你</b><small>每学期三格时间</small></div></div><div class="slots8"><span>行政 · 固定</span><span>科研</span>'+(done?'<span class="applied8">教学 ✓</span>':btn('apply','科研 → 教学','target8'))+'</div>'+
     stats(meter('核心课候补',old.wait,d.wait,' 人'),meter('本期教学分',old.teach,d.teach))+
     (done?badge('学生全部选上了课。你留给论文的时间只剩一格。'):'<div class="instruction8">点选蓝色时间格，亲自多开一个班。</div>');
   }else if(i===1){
    const gain=x=>Math.min(100,Math.round((x.progress+x.gain)*10)/10);
    task='<div class="article8"><b>《'+esc(d.paper)+'》</b><small>'+esc(d.author)+' 副教授 · 主笔科研 1 格 · 本期截止</small></div>'+
     stats(meter('机动经费',old.cash,d.cash),meter('预计返修进度 · 需 95',gain(old),gain(d)))+
     (done?badge('能赶上截止日了。录用的论文计入发表数量，最好的三篇计入代表作。'):cmd('拨付研究助理经费 · 2 单位'));
   }else if(i===2){
    task='<div class="paper8">'+face('女',2,27)+'<div><b>'+esc(d.student)+'　·　应届博士</b><small>学术求职　/　春季巡讲</small></div></div>'+
     stats(meter('剩余介入',old.interventions,d.interventions,' 次'),meter('求职准备度',old.prep,d.prep))+
     (done?badge('试讲结束了。多出来的二十分钟，终于可以留给提问。'):cmd('安排模拟报告 · 1 次介入'));
   }else{
    task='<div class="review8">'+[['本科教学','24 个新课位'],['论文返修','已安排助理'],['博士培养','完成模拟报告']].map(([k,x])=>'<div>'+icon('check-circle')+k+'<span>'+x+'</span></div>').join('')+'</div>'+btn('assess','提交五年评估'+arrow,'prim8 action8');
   }
   subtitle='春季学期　/　'+tab[i];
   art='<div class="steps8">'+tab.map((t,k)=>'<div class="'+(k===i?'present8':k<i?'finished8':'')+'"><i>'+(k<i?'✓':'0'+(k+1))+'</i>'+t+'</div>').join('')+'</div>';
   kind=' working8';
   a='<p class="line8">'+prompt[i]+'</p><div class="lab8">'+task+'</div><div class="weight8">'+xt[i]+'</div><div class="why8">'+exp[i]+'</div>';
   foot=done?next(n===3?'核对评估材料':'下一项'):'';
  }else if(n===5){
   const d=Practice8.run(p,4);
   subtitle='本轮学科评估结果';
   a='<p class="line8">“不错，保住了。” 他把成绩单推给你。“你以后就会知道，有些地方拿第一，只能叫保住了。”</p>'+
    '<div class="result8"><div><b>第 '+d.rank+' 名 <i>'+esc(d.grade)+'</i></b><span>综合得分　<strong>'+fmt(d.score)+'</strong></span></div>'+
    [['代表作质量',30,d.quality],['发表数量',10,d.quantity],['博士发展',30,d.phd],['本科教学',30,d.teaching]].map(([k,w,v],i)=>'<div class="bar7 color7-'+i+'"><span>'+k+' '+w+'%</span><div><i style="width:'+v+'%"></i></div><b>'+fmt(v)+'</b></div>').join('')+'</div>'+
    '<p class="why8">新增的课位消化了全部候补。'+(d.accepted?'返修稿也收到了录用通知。':'返修稿已按期交回。')+(d.destination?esc(d.student)+'的去向是'+esc(d.destination)+'。':'')+'</p>';
   foot=next('查收来信');
  }else if(n===6){
   kind=' mail8';subtitle='暑假第一天　/　收件箱';whoid=-1;
   a='<article class="notice8">'+icon('award')+'<div><strong>入选「卓越经济学者」</strong><small>人才评审委员会　·　08:30</small><p>经同行推荐及专家评议，您已获选。请在五个工作日内提交证明材料，共 17 项。</p></div></article>'+
    '<article class="letter8"><strong>有件事，想听听你的意见</strong><small>许承平　·　东岭大学　·　22:17</small><div class="prose8"><p>'+name+'，恭喜！在名单里看到你，比我自己当年评上还高兴。</p><p>你读本科时，东岭还在全国前三。那时候，栖霞的学生也来我们这儿读博士。后来老先生们退休，年轻人也走了不少。</p><p>明年春天，我就退休了。学校想请你回来，接任系主任。</p><p>我知道，这个决定很难。但总得有人回来。</p></div></article>';
   foot=next('去找章主任');
  }else if(n===7){
   subtitle='离开前的那场谈话';
   a='<div class="prose8"><p>东岭的事，我听说了。</p><p>留在栖霞，过几年你大概就能坐到我这个位置。</p><p>去东岭，你可能要花十年时间，才能把那里变成一个值得你留下来的地方。</p><p>不过，我年轻的时候，大概也会去。</p></div>'+
    '<div class="fine8">东岭大学聘书　·　经济系主任<br>五年一聘，最多五届。个人荣誉随你赴任，原校的评估成绩与经费留在栖霞。</div>';
   foot=next('接受聘任，前往东岭');
  }else{
   kind=' return8';subtitle='第一章　/　秋季开学前一天';whoid=1;
   a='<p class="why8">墙上挂着二十年前的合影。许老师从抽屉里找出一把旧钥匙，放到你手边。</p><div class="prose8"><p>当年你来报到，是我领你去的宿舍。</p><p>没想到最后，还是我给你交钥匙。</p><p class="last8">“这个经济系，交给你了。”</p></div>';
   foot=btn('appoint','接过钥匙，开始任期'+arrow);
  }
  screen('story','<div class="frame8"><div class="cap8">'+back('title','主菜单')+'<span>'+(n===8?'东岭大学':'序章 · 离开栖霞之前')+'</span>'+(n<8?btn('appoint','跳过序章','thin8'):'')+'</div>'+
   '<section class="scene8'+kind+'"><aside><div class="camp8"></div><div class="tag8">'+crest()+school+'</div><div class="place8"><span>'+subtitle+'</span><h1>'+headers[n]+'</h1>'+art+'</div></aside>'+
   '<section class="text8">'+(whoid<0?'':who(whoid))+a+'<div class="foot8">'+(done?back('undo','撤回操作'):prev())+foot+'</div></section></section></div>');
  keep();
 }
 function go(b){
  switch(b.dataset.go8){
   case 'title':return home();
   case 'create':return create(false);
   case 'direct':return create(true);
   case 'continue':return continueJob();
   case 'import':$('import8').value='';return $('import8').click();
   case 'resume':draft=memory?JSON.parse(JSON.stringify(memory)):loadDraft();return draft?story(draft.scene,draft.done):home();
   case 'edit':return editor();
   case 'roll':{
    let rd=a=>a[Math.floor(Math.random()*a.length)];
    draft.p={name:rd(Array.from('沈顾陆夏程林徐周梁宋江许'))+rd(['慕秋','之南','怀远','明澄','以安','思源','知意','清和','若宁','书怀','允恒','令仪']),gender:rd(['男','女']),avatar:Math.floor(Math.random()*12),field:rd(Profile8.fields)};
    $('name8').value=draft.p.name;$('disciplineSelect8').value=draft.p.field;portraits();return preview();
   }
   case 'gender':draft.p.gender=b.textContent;portraits();return preview();
   case 'portrait':draft.p.avatar=+b.dataset.num;return preview();
   case 'begin':if(check())story(0);return;
   case 'appoint':return start();
   case 'confirm':return beginJob();
   case 'next':return story(draft.scene+1);
   case 'prev':return story(draft.scene-1,draft.scene>=2&&draft.scene<=4);
   case 'apply':return story(draft.scene,true);
   case 'undo':return story(draft.scene,false);
   case 'assess':return story(5);
  }
 }
 el.addEventListener('input',e=>{if(e.target.id==='name8'){draft.p.name=e.target.value;preview()}});
 el.addEventListener('change',e=>{if(part!=='edit')return;
  if(e.target.id==='disciplineSelect8'){draft.p.field=e.target.value;preview()}else summary();
 });
 $('import8').addEventListener('change',e=>readFile(e.target.files[0]));
 document.addEventListener('click',e=>{const b=e.target.closest('[data-go8]');if(b&&b.isConnected)go(b)});
 return {home,create,leave,clear,active:()=>part!=='game'};
})();

tplIcons(document);state=restore();Start8.home();
})();
