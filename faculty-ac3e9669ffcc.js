/* Department decisions are tied to a named faculty member, an open term and a dated contract. */
(function (root) {
  "use strict";

  function book(s) {
    if (!s.office) s.office = {issue:null, history:[], reputationLog:[], poolInfo:null};
    return s.office;
  }

  function adjustReputation(s, delta, source) {
    const before = s.reputation;
    const balance = Math.round(Math.max(0, Math.min(100, before + delta)) * 100) / 100;
    const change = Math.round((balance - before) * 100) / 100;
    if (change) book(s).reputationLog.push({term:s.term, source, change, balance});
    s.reputation = balance;
    return change;
  }

  function hashDraw(seed, key) {
    let h = 2166136261;
    for (const c of String(seed) + "/" + key) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  }

  function sample(s, choices, key) {
    return choices[Math.floor(hashDraw(s.seed, key) * choices.length)];
  }

  function freezePool(s) {
    const reputation = s.reputation;
    const chance = Math.max(.04, Math.min(.8, (reputation - 12) / 110));
    function apply(list, kind) {
      // Choose the outreach slot before drawing its outcome. Slot identity is not a quality signal.
      const person = sample(s, list, kind + "-outreach-slot-" + s.term);
      if (!person) return null;
      const attracted = hashDraw(s.seed, kind + "-outreach-draw-" + s.term) < chance;
      person.poolBonus = attracted ? 5 + Math.floor(5 * hashDraw(s.seed, person.id + "-pool")) : 0;
      return person.id;
    }
    book(s).poolInfo = {
      reputation,
      boostedFacultyId:apply(s.candidates.filter(c => !c.alumId), "faculty"),
      boostedApplicantId:apply(s.applicants, "student")
    };
  }

  function fiscalDate(term) {
    return "第" + Math.ceil(term / 2) + "学年" + (term % 2 ? "秋" : "春") + "季";
  }

  function dutyLocked(f, term, index) {
    const duty = f.serviceDuty;
    return !!duty && duty.start <= term && term <= duty.end && duty.index === index;
  }

  function canPledge(s, f, duration) {
    return !!f && f.id !== "f2" && !f.departAfter && f.retire >= s.term + duration
      && f.reliefUntil <= s.term && (!f.serviceDuty || f.serviceDuty.end <= s.term)
      && s.term + duration <= 50;
  }

  function reviewRetention(s) {
    for(const f of s.faculty){
      if(f.id==="f2"||f.retire<=s.term)continue;
      const last=f.retention;
      if(last?.term===s.term)continue;
      const honor=root.Scholars.honours(s,f.scholarId||f.id).length>0;
      const benchmark=(f.role==="教授"?5:f.role==="副教授"?4:2)+(honor?1:0);
      const focus=f.skill.indexOf(Math.max(...f.skill));
      const reasons=[];
      if((f.promotionPay?.amount||f.salary)+1<benchmark)reasons.push("期薪低于同职级学者参考薪资 "+benchmark+" 单位");
      if(focus!==0&&f.slots.every(k=>k==="teach"))reasons.push("本期承担三格授课，专长方向缺少时间");
      if(s.promises.some(p=>p.person===f.id&&p.kind==="relief"&&p.due>=s.term&&!f.slots.includes("research")))reasons.push("本期承诺的研究时间没有兑现");
      const streak=reasons.length?(last?.term===s.term-1?last.streak:0)+1:0;
      const openness=streak>=2?"思迁":streak===1?"观望":"稳固";
      f.retention={term:s.term,status:openness,streak,reason:reasons.join("，")||"目前薪资与分工符合岗位预期",benchmark};
    }
  }

  function retain(s,id,choice) {
    const f=s.faculty.find(f=>f.id===id), issue=book(s).issue;
    if(s.ended||s.frozenSince||!f||s.term>=50||!s.interventions||s.retainedTerm===s.term||!["观望","思迁"].includes(f.retention?.status)||f.retire<=s.term+1||f.departAfter||issue?.facultyId===id) return {ok:false,message:"这项主动挽留当前不可用。"};
    if(choice==="raise"){
      if(f.promotionPay)return {ok:false,message:"已有待生效的调薪。"};
      f.promotionPay={from:s.term+1,amount:f.salary+1};
      s.promises.push({id:"retain-salary-"+s.term+"-"+id,kind:"office-raise",person:id,name:f.name,due:s.term+1,status:"履行中",text:"下学期起期薪增加 1 单位"});
    }else if(choice==="relief"&&canPledge(s,f,2))bindDuty(s,f,"research",reliefSlot(f),2);
    else return {ok:false,message:"现有合同无法容纳这项承诺。"};
    s.retainedTerm=s.term;s.interventions--;
    const message="已与"+f.name+"谈妥"+(choice==="raise"?"调薪":"两学期研究时间")+"，在下一次结算复核留任意愿。";
    s.actionsLog.push(message);return {ok:true,message};
  }

  function findPoach(s, history) {
    const people = s.faculty.filter(f => canPledge(s, f, 2) && f.retention?.status==="思迁"
      && !history.some(x => x.type === "poach" && x.facultyId === f.id && s.term-x.term < 10));
    if(!people.length)return null;
    const f = sample(s, people, "poach-person-" + s.term), compensation=root.AcademicMarket.compensation(f,s.term);
    const allowance=3+compensation+2*(f.salary+1);
    const rivals=s.rivals.filter(r=>r.staff<12&&r.cash>=allowance);
    if(!rivals.length)return null;
    const oldDept=s.chair8&&rivals.find(r=>r.id==="r18");
    const r=oldDept && hashDraw(s.seed,"alma/"+s.term)<.28 ? oldDept : sample(s,rivals,"poach-rival-"+s.term);
    const school8=!!(s.chair8&&r.id==="r18");
    return {type:"poach",story8:school8,title:school8?"栖霞的来电":"竞争院校发来聘约",facultyId:f.id,person:f.name,compensation,signingFee:3,v6:true,
      rivalId:r.id,rival:r.name,defaultChoice:"release",defaultLabel:"同意下学期转任"};
  }

  function findDonation(s) {
    const donors = s.alumni.filter(a => !a.academic && a.matched && a.destination);
    if (s.reputation < 55 && !donors.length) return null;
    const alum = sample(s, donors, "donor-" + s.term);
    const possible = s.faculty.filter(f => canPledge(s, f, 3) && ["副教授","教授"].includes(f.role));
    if (!possible.length) return null;
    const ordered = possible.sort((a,b) => hashDraw(s.seed, a.id + "-chair-" + s.term)
      - hashDraw(s.seed, b.id + "-chair-" + s.term));
    return {type:"donation", title:"系友捐赠意向书", person:alum ? alum.name : "东岭经济系校友会",
      sponsor:alum?.destination || "", facultyIds:ordered.slice(0,2).map(f => f.id),
      defaultChoice:"small", defaultLabel:"接受无附加条件的 5 单位捐赠"};
  }


  // Campus mail is separate from the regular retention/donation calendar.
  // Roll once at term opening. IDs, quoted choices and reply dates survive export.
  function openTerm(s) {
    openRoutine(s);
    const o=book(s), t=s.term;
    if(s.ended || t<2 || t>48 || o.issue)return;
    // No story draws in legacy saves or in the tutorial.
    if(s.chair8 && !s.prologue8){
      const xu=s.faculty.find(f=>f.id==="f8" && f.retire===t && !f.departAfter);
      const seenCode=code=>o.history.some(r=>r.code===code);
      const start=(code,person,title,body,plans)=>{
        const options=plans.map(([label,fx],i)=>({id:"pick"+i,label,fx})),last=options.at(-1);
        o.issue={story8:true,id:code+"-"+t,type:"rare",code,person,category:person,title,body,options,due:t,
          defaultChoice:last.id,defaultLabel:last.label};
      };
      if(xu && !seenCode("xu8")){
        start("xu8","许承平","许老师的最后一课",
          "许老师来还钥匙，口袋里还装着一截粉笔。“这学期就退了。想把当年给你们讲的那道题再讲一遍。教务处说，退休纪念课也得写教学目标。”他把空表推到你面前。",
          [["亲自和他合上一课",{time:1,fid:"f2",teach:1}],
           ["把老讲义印给新生",{cash:-1,rep:1}],
           ["填上「让学生敢于问第二个问题」",{}]]);
        return;
      }
      // One invitation at most. Use the ordinary archive, deadline and default-choice rules.
      if(t>=11 && t<=15 && !seenCode("zhang8") && hashDraw(s.seed,"zhang8/"+t)<.13){
        const draft=s.papers.find(p=>p.leadId==="f2" && p.stage==="工作论文" && p.progress<44);
        start("zhang8","章明远","附件「最后一稿_最终版_3」",
          "章明远发来一份你们在栖霞没写完的手稿。“当初说等不忙了再接着写。我最近想了想，这个识别假设可能不成立。”"+
          (draft?"旧数据恰好能用在你主笔的《"+draft.title+"》里。":"他想约你和东岭的年轻老师一起读一读。"),
          [[draft?"核对原始数据，补进自己的工作论文":"腾出一个下午，和章老师推一遍模型",
             draft?{time:1,pid:draft.id,progress:12}:{time:1,fid:"f2",research:1}],
           ["请他到东岭讲讲研究的弯路",{cash:-2,rep:1.5}],
           ["建议把文件改名为「初稿」",{}]]);
        return;
      }
    }
    const seen=o.history.filter(x=>x.type==="rare");
    const gap=t-(seen.at(-1)?.term||0);
    if(gap<2 || seen.some(x=>x.due===t))return;
    const chance=gap>=7?.36:.22;
    if(hashDraw(s.seed,"mail/open/"+t)>=chance)return;
    const pool=campusMail(s).filter(x=>!seen.some(y=>y.code===x.code));
    const letter=sample(s,pool,"mail/topic/"+t);
    if(!letter)return;
    const last=letter.options.at(-1);
    o.issue={...letter,id:"mail-"+t,type:"rare",due:t,person:letter.category,
      defaultChoice:last.id,defaultLabel:last.label};
  }

  function campusMail(s){
    const mail=[], t=s.term;
    const chooseOne=(arr,k)=>sample(s,arr,"mail/"+k+"/"+t);
    const C=(label,fx={},later=null)=>({label,fx,later});
    const L=(delay,chance,yes,yNote,no={},nNote="未获批准。")=>({delay,chance,yes,yNote,no,nNote});
    const E=(code,category,title,body,...options)=>mail.push({code,category,title,body,
      options:options.map((c,i)=>({...c,id:"pick"+i}))});
    const faculty=chooseOne(s.faculty.filter(f=>f.retire>t+1&&!f.departAfter),"faculty");
    const teacher=chooseOne(s.faculty.filter(f=>f.retire>t+1&&f.slots.includes("teach")&&f.skill[0]<98),"teacher");
    const draft=chooseOne(s.papers.filter(p=>p.stage==="工作论文"&&p.progress<44),"draft");
    const rev=chooseOne(s.papers.filter(p=>p.stage==="返修"&&p.progress<94&&p.deadline<50),"rev");
    const review=chooseOne(s.papers.filter(p=>p.stage==="在审"),"review");
    const junior=chooseOne(s.students.filter(d=>!d.marketDraft&&d.progress<70),"junior");
    const senior=chooseOne(s.students.filter(d=>d.progress>=65&&d.prep<90),"senior");
    const alum=chooseOne(s.alumni.filter(a=>a.matched&&a.destination),"alum");

    E("lift","行政后勤","一部只到三楼的电梯",
      "经济系在四楼。新电梯的验收报告说，项目已解决了 75% 的问题。基建处问你是否愿意联合申报最后一层。",
      C("联名申请补建",{time:1},L(2,65,{rep:2,cash:2},"电梯到了四楼。访学基金也终于找到门了。",{},"申请被转交四楼办公室，尚无人签收。")),
      C("资助无障碍通行方案",{cash:-2,rep:1.5}),
      C("先把公开课移到一楼"));
    E("meeting","行政后勤","关于减少会议的会议",
      "校办要开三场会，讨论如何少开两场会。若能提交书面建议，经济系可以免去一次汇报。",
      C("交一份会议成本测算",{time:1,rep:1},L(1,75,{cash:2},"校办采纳了测算，把节省的会务费拨给了你们。",{},"校办决定再开一次会核实测算。")),
      C("把会议室借给校办",{cash:1,rep:-.5}),
      C("请把会议纪要抄送给我"));
    E("naming","对外合作","冠名到小数点后两位",
      "一家咨询公司想冠名计量实验室，条件是每张回归表的脚注里都要出现它的名字。财务说，至少这回赞助是显著的。",
      C("只给实验室门牌冠名",{time:1,cash:2}),
      C("同意脚注冠名",{cash:4,rep:-2}),
      C("谢绝赞助"));
    E("invoice","财务审查","一张跨越两任主任的发票",
      "旧档案里掉出一张盖齐了章的报销单。报销事由是“购置档案盒”。附件中缺的正是那只盒子。",
      C("循着编号追查",{time:1},L(1,70,{cash:3},"找到了盒子，也找到了三笔尚未入账的退款。",{},"盒子里还有一张购买档案盒的发票。")),
      C("交给档案馆作校史展品",{rep:.5}));
    E("media","公共讨论","结论先到，采访随后",
      "记者发来题为《经济学家认为房价将上涨》的专访清样，问系里哪位老师有空接受采访。",
      C("请对方改做预测误差专题",{time:1,rep:1.5}),
      C("承办有偿市场论坛",{cash:3,rep:-1.5}),
      C("婉拒这次采访"));
    E("survey","行政后勤","匿名满意度调查",
      "问卷开头郑重承诺匿名。第二页只有一道必答题，要求填写本系唯一的主任工号。",
      C("亲自重做随机化问卷",{time:1,rep:1},L(2,60,{cash:3},"新版问卷拿到教改经费。匿名建议里有一条“别再调查了”。",{},"新版问卷被退回，理由是无法逐人确认匿名意愿。")),
      C("委托第三方调查",{cash:-2,rep:1.5}),
      C("建议改为自愿填写"));
    E("forecast","对外合作","去年经济形势预测大赛",
      "主办方把年份印错了。消息传开，报名人数创下新高，去年未能预测到这一点的组委会邀请你接手。",
      C("改办样本外预测赛",{cash:-2,rep:1},L(2,70,{cash:4,rep:1},"预测全错。复盘报告却成了畅销教材。",{},"冠军模型输给了“和去年一样”，赞助人决定明年再说。")),
      C("出租场地，赛务自理",{cash:1}));
    E("coffee","行政后勤","咖啡机的遗嘱",
      "老咖啡机吐出最后一杯热水后，屏幕上留下四个字“请联系我”。设备处翻遍台账，发现它比本系还老。",
      C("修好它，办一场茶歇募捐",{cash:-1},L(1,65,{cash:4},"校友争相认领自己当年欠下的咖啡钱。",{},"到场校友一致认为，味道和当年一样糟。")),
      C("将它拍卖给校友",{cash:1}));
    E("library","科研资源","请证明你读过它",
      "图书馆要停订全校最贵的数据库，因为没有下载记录。老师们解释，供应商从来没让人成功登录过。",
      C("联合其他院系重新议价",{time:1},L(1,80,{cash:2,rep:1},"合同终于按成功登录次数计费。第一张账单是零。",{},"议价会议要求先登录数据库预约。")),
      C("开放共享本系整理的资料",{cash:-2,rep:2}),
      C("接受停订"));
    E("prize","学术声誉","年度终身成就奖",
      "一封贺信通知全系荣获“终身成就奖”，并附上下年度的续费链接。",
      C("把来信做成防骗教学案例",{time:1,rep:1.5}),
      C("订购一页获奖广告",{cash:-1},L(1,45,{cash:4},"一位校友看见广告，寄来一笔不署名的捐款。",{rep:-1},"学生查到，隔壁打印店也拿到了同一个奖。")),
      C("退订邮件"));
    if(t%2===1)E("orientation","本科教学","新生的第一堂稀缺性课",
      "新生见面会只有一半座位。负责排课的同事建议，干脆把排队本身算作第一堂经济学课。",
      C("出资增开第二场",{cash:-2,rep:1.5}),
      C("亲自录制导览课",{time:1},L(1,80,{rep:2},"导览课成了热门视频。最受欢迎的是最后八秒的食堂路线。",{rep:.5},"观看量不多，好在每位新生都找到了教室。")),
      C("分批入场，缩短见面时间"));
    if(t%2===0)E("graduation","毕业季","毕业致辞限时九十秒",
      "学校临时通知，每个系只能保留九十秒。去年主任讲到“首先”，背景音乐就响了。",
      C("把时间交给毕业生",{rep:1}),
      C("播放企业校招短片",{cash:2,rep:-.5}),
      C("提前九十秒散会",{rep:.5}));
    if(s.cash<8||s.frozenSince)E("audit","财务审查","零预算示范单位",
      "学校拟将本系列为节约典型。你仔细看了看，评选依据是账户余额。",
      C("携账本申请周转补助",{time:1,cash:3}),
      C("接受牌匾和奖金",{cash:2,rep:-1}),
      C("申请复核评选标准"));
    if(s.reputation>=55)E("ranking","学术声誉","榜单中的平行宇宙",
      "一份新榜单把东岭排到了全国第一。注脚里写着“仅统计校名以东岭开头的大学”。",
      C("公开拆解排名算法",{time:1,rep:2}),
      C("接受庆功会赞助",{cash:3,rep:-1.5}),
      C("把榜单放进茶水间"));
    if(alum)E("reunion","校友来信","迟到的样本",
      alum.name+"从"+alum.destination+"来信，提议只请事业有成的同届同学，拍一部名为《我们这一届》的纪录片。",
      C("补贴差旅，邀请全班",{cash:-2,rep:1},L(2,75,{cash:4,rep:1},"纪录片获奖。评委说终于见到一个普通的经济系毕业生了。",{},"拍摄花掉了整整一年，片名改为《还在等大家有空》。")),
      C("由校友承担费用并选角",{cash:2,rep:-1}),
      C("改拍口述史，开放自荐",{rep:.5}));
    if(teacher){
      const f=teacher.name, fid=teacher.id;
      E("slides","本科教学","永不过时的幻灯片",
        f+"在课件里发现一行批注：“下学期换掉这个过时的例子。”批注日期是十二年前。",
        C("拨款重做整套案例",{cash:-2,fid,teach:3}),
        C("和老师一起改最老的一章",{time:1,fid,teach:2,rep:.5}),
        C("列为经济史延伸阅读"));
      E("exam","本科教学","考题泄露了，答案没有",
        f+"发现一张往年试卷在学生群里流传。题目没变，过去三年的标准答案倒是变了两回。",
        C("改考政策变化的原因",{time:1,fid,teach:2,rep:1}),
        C("资助建设开放题库",{cash:-3,fid,teach:3,rep:.5}),
        C("启用备用卷"));
    }
    if(faculty){
      const f=faculty.name,fid=faculty.id;
      E("visitor","学术交流","嘉宾还在机场",
        "讲座即将开始，嘉宾从机场发来消息：“我到了。”照片上的机场在另一座同名的城市。"+f+"已经打开了备用课件。",
        C("支持"+f+"即兴报告",{cash:-1,fid,research:1}),
        C("亲自接通远程连线",{time:1,rep:1},L(1,60,{cash:2},"对方学校退回差旅费，还寄来了正确的城市地图。",{},"嘉宾讲得很好，一直到机场广播通知登机。")),
        C("改期，按规定退回赞助",{rep:-.5}));
      E("mentor","博士培养","如何指导导师",
        f+"收到一封措辞极其委婉的来信。博士生们想办一场“如何给出比‘再想想’更具体的意见”的工作坊。",
        C("从系里支付培训费",{cash:-2,fid,mentor:3}),
        C("亲自主持案例讨论",{time:1,fid,mentor:2,rep:.5}),
        C("请大家先写一份建议"));
    }
    if(draft){
      const pid=draft.id, p="《"+draft.title+"》";
      E("replicate","科研现场","只有旧电脑知道答案",
        p+"的代码在全系只有一台电脑能跑通。那台电脑今天贴上了报废标签。",
        C("抢救硬盘并重建环境",{cash:-2,pid,progress:16}),
        C("组织复现马拉松",{time:1,pid,progress:8,rep:.5}),
        C("先用旧机跑完最后一轮"));
      E("null","科研现场","一颗星也没有",
        p+"的结果很稳定。换了十五种设定，每一种都不显著。合作者第一次在群里全员保持沉默。",
        C("支持撰写零结果报告",{time:1,pid,progress:10,rep:1}),
        C("申请重复验证资助",{cash:-1},L(2,65,{cash:4,rep:1.5},"资助通过。评委认为你的零结果显著地减少了重复劳动。",{},"申请被拒，评审说选题“没有明显效果”。")),
        C("保留现有分析，照常推进"));
      E("appendix","科研现场","附录开始引用正文",
        p+"的附录长到了 187 页。为了节约篇幅，正文决定把引言也搬进去。",
        C("雇人重整材料",{cash:-1,pid,progress:9}),
        C("亲自精简论证",{time:1,pid,progress:14}),
        C("先按现有目录整理"));
    }
    if(rev){
      const pid=rev.id,p="《"+rev.title+"》";
      E("r2","期刊来信","二号审稿人改主意了",
        p+"收到补充意见。二号审稿人希望恢复上一轮应他要求删掉的章节。编辑愿意考虑延期。",
        C("致信编辑申请延期",{time:1,pid,extension:1}),
        C("请助理找回旧版本",{cash:-2,pid,progress:13}),
        C("按原定期限自行处理"));
      E("page","期刊来信","最后一个小问题",
        "编辑要求"+p+"在不增加字数的前提下，再解释四个机制。好消息是，参考文献可以用小五号字。",
        C("申请技术性延期",{time:1,pid,extension:1}),
        C("购买专业编辑服务",{cash:-1,pid,progress:8}),
        C("由作者自行压缩"));
    }
    if(review)E("referee","期刊来信","请推荐一位活跃的审稿人",
      "负责《"+review.title+"》的编辑联系了八位专家，唯一的回复是一封三年前设置的休假自动邮件。",
      C("整理一份回避名单和专家库",{time:1,rep:.5},L(1,80,{rep:2},"六位专家愿意审稿。其中五位是被第一位推荐的。",{},"最新自动回复显示，专家们将在本世纪内陆续返岗。")),
      C("请编辑继续物色"));
    if(junior){
      const d=junior.name,did=junior.id;
      E("missing","博士培养","失踪的受访者",
        d+"研究人口流动，追访时发现样本全搬走了。答辩委员说，这至少证明研究问题真实存在。",
        C("补贴异地追访",{cash:-2,did,methods:5}),
        C("一起研究样本流失",{time:1,did,originality:4,methods:2}),
        C("整理失访日志",{did,feedback:1}));
      E("reader","博士培养","读书会的第一位读者",
        "读书会开到第七周，"+d+"读完了原文。大家发现，过去六周一直在批评作者从未说过的话。",
        C("请学生主持下一轮",{time:1,did,feedback:4,prep:6}),
        C("购买复现数据",{cash:-1,did,methods:3}),
        C("把更正写进纪要",{did,originality:1}));
      E("thesis","博士培养","终于有人做过",
        d+"在一本旧书里找到了自己的论文核心结论。书页边上还有导师当年写的“很有新意”。",
        C("陪同重写研究问题",{time:1,did,originality:5}),
        C("资助跨校访学",{cash:-2,did,methods:3,originality:3}),
        C("先补好文献综述",{did,feedback:1}));
    }
    if(senior){
      const d=senior.name,did=senior.id;
      E("talk","求职季","还剩一分钟",
        d+"的试讲用了二十九分钟介绍文献。第一位听众举手问：“请问今天能讲到你自己的部分吗？”",
        C("主任亲自扮演急性子听众",{time:1,did,prep:14,feedback:2}),
        C("资助参加校外模拟会",{cash:-2,did,prep:12}),
        C("把计时器借给学生",{did,prep:2}));
      E("flight","求职季","面试在同一天",
        d+"收到两场面试邀请，分别在两座相距千里的城市。两边都要求候选人解释时空约束。",
        C("资助改签交通",{cash:-2,did,prep:15}),
        C("亲自协调远程面试",{time:1,did,prep:10,rep:1}),
        C("请学生自行取舍",{did,prep:1}));
    }
    return mail;
  }

  // Preview and application share the same caps and the same resource checks.
  const fmtDelta=n=>(n>0?"+":"")+n;
  const scaled=n=>Math.round(n*100)/100;
  function effectText(fx){
    const labels={cash:"经费",rep:"声誉"};
    return Object.keys(labels).filter(k=>fx[k]).map(k=>labels[k]+" "+fmtDelta(fx[k])).join("，")||"无额外变化";
  }
  function effect(s,fx,title,apply=false){
    const parts=[];
    const f=fx.fid&&s.faculty.find(x=>x.id===fx.fid);
    const d=fx.did&&s.students.find(x=>x.id===fx.did);
    const p=fx.pid&&s.papers.find(x=>x.id===fx.pid);
    const available=s.cash-s.reserved-(s.lecturer?(s.discount?4:6):0);
    let reason="";
    if(fx.fid&&!f||fx.did&&!d||fx.pid&&!p)reason="相关人员或论文已不在本系";
    if(fx.time>s.interventions)reason="本学期主任介入次数不足";
    if(fx.cash<0&&scaled(available+fx.cash)<0)reason="可用经费不足";
    function add(k,obj,key,label,max=100){
      if(!fx[k]||!obj)return;
      const before=obj[key]||0, after=scaled(Math.min(max,before+fx[k]));
      const delta=scaled(after-before);
      parts.push(label+(delta?" "+fmtDelta(delta):"已达上限"));
      if(apply&&!reason)obj[key]=after;
    }
    if(fx.time){
      parts.push("主任介入 −"+fx.time);
      if(apply&&!reason)s.interventions-=fx.time;
    }
    add("cash",s,"cash","经费",Infinity);
    if(fx.rep){
      const delta=scaled(Math.max(0,Math.min(100,s.reputation+fx.rep))-s.reputation);
      parts.push("声誉"+(delta?" "+fmtDelta(delta):"已达边界"));
      if(apply&&!reason)adjustReputation(s,fx.rep,title);
    }
    if(f){
      add("teach",f.skill,0,f.name+"教学能力");
      add("research",f.skill,1,f.name+"科研能力");
      add("mentor",f.skill,2,f.name+"指导能力");
    }
    if(p){
      add("progress",p,"progress","论文进度");
      add("extension",p,"deadline","返修期限",50);
      if(fx.extension)parts[parts.length-1]+=" 学期";
    }
    if(d){
      const start=parts.length;
      add("methods",d.traits,"methods",d.name+"方法");
      add("originality",d.traits,"originality",d.name+"构想");
      add("feedback",d.traits,"feedback",d.name+"反馈");
      add("prep",d,"prep",d.name+"求职准备");
      if(apply&&!reason)d.development.push({term:s.term,text:title+"，"+parts.slice(start).join("，")+"。"});
    }
    return {reason,detail:parts.join("，")||"按原计划进行，无额外变化"};
  }
  function laterText(t,L){
    return fiscalDate(t+L.delay)+"，"+L.chance+"% 机会"+effectText(L.yes)+"，否则"+effectText(L.no)+"。";
  }
  function rareView(s,issue){
    const {options,...plain}=issue;
    const choices=options.map(c=>{
      const result=effect(s,c.fx,issue.title);
      return option(c.id,c.label,result.detail+"。"+(c.later?laterText(s.term,c.later):""),result.reason);
    });
    return {...plain,choices};
  }
  function rareChoice(s,issue,choice,automatic){
    const o=book(s), plan=issue.options.find(x=>x.id===choice.id);
    const result=effect(s,plan.fx,issue.title,true);
    if(result.reason)return {ok:false,message:result.reason};
    const summary=(automatic?"到期默认 · ":"")+choice.label+"。"+choice.detail;
    const entry={type:"rare",code:issue.code,title:issue.title,body:issue.body,category:issue.category,
      term:s.term,person:issue.person,choice:choice.id,choiceLabel:choice.label,summary,automatic};
    if(plan.later){
      entry.due=s.term+plan.later.delay;
      (o.pending||=[]).push({term:s.term,code:issue.code,title:issue.title,due:entry.due,
        detail:laterText(s.term,plan.later),plan:plan.later});
    }
    if(issue.story8)entry.story8=true;
    o.history.push(entry);
    o.issue=null;
    s.actionsLog.push(issue.title+" · "+summary);
    return {ok:true,message:choice.label+"。"+result.detail+"。"+(plan.later?"后续结果将另行来信。":"")};
  }
  function resolveLater(s,events){
    const o=book(s);
    if(!o.pending?.length)return;
    for(const reply of o.pending.filter(x=>x.due<=s.term)){
      const L=reply.plan;
      const good=hashDraw(s.seed,"mail/reply/"+reply.code+"/"+reply.term)<L.chance/100;
      const award=effect(s,good?L.yes:L.no,reply.title+" · 回信",true);
      const text=(good?L.yNote:L.nNote)+award.detail+"。";
      const rec=o.history.find(x=>x.term===reply.term&&x.code===reply.code);
      if(rec){rec.followup=text;rec.summary+=" 回信："+text;}
      events.unshift("开学回信 · "+reply.title+"："+text);
    }
    o.pending=o.pending.filter(x=>x.due>s.term);
  }

  function openRoutine(s) {
    if (s.ended || s.term < 3 || s.term > 47) return;
    const office = book(s);
    if (office.issue) return;
    const block = Math.floor((s.term-3)/5);
    const scheduled = 3 + 5*block + Math.floor(3*hashDraw(s.seed, "event-window-" + block));
    if (s.term !== scheduled) return;
    const last = office.history.filter(x=>x.type!=="rare" && x.type!=="story").at(-1);
    if (last && s.term-last.term < 3) return;
    const types = last?.type === "poach" ? ["donation","poach"] : ["poach","donation"];
    for (const type of types) {
      if (office.history.some(x => x.type === type && s.term-x.term < 6)) continue;
      const issue = type === "poach" ? findPoach(s,office.history) : findDonation(s);
      if (!issue) continue;
      office.issue = {...issue, id:type+"-"+s.term, due:s.term};
      break;
    }
  }

  function downstream(s, f) {
    const students = s.students.filter(d => d.mentorId === f.id);
    const papers = s.papers.filter(p => p.leadId === f.id && p.stage !== "录用");
    const example = [students[0]?.name, papers[0] ? "《"+papers[0].title+"》" : ""].filter(Boolean).join("、");
    return students.length + " 位博士生、" + papers.length + " 篇在研论文需要交接" + (example ? "，包括" + example : "") + "。";
  }

  function option(id, label, detail, reason="") {
    return {id, label, detail, enabled:!reason, reason};
  }

  function describe(s, issue) {
    if (!issue) return null;
    if (issue.type==="rare") return rareView(s,issue);
    let body, choices;
    if (issue.type === "poach") {
      const f = s.faculty.find(x => x.id === issue.facultyId);
      if (!f) return null;
      body = (issue.story8?"栖霞的老同事说，他们只是想请人来讲一场。第二天，讲座邀请里又多了一份劳动合同。":"")+ issue.rival + "向" + f.name + "发出下学期到岗的聘约。" + (issue.v6?"对方支付安家费 "+issue.signingFee+" 和原校补偿 "+issue.compensation+"。"+f.retention.reason+"。":"") + downstream(s,f);
      choices = [
        option("raise","匹配薪酬", "从下学期起，期薪由 " + f.salary + " 增至 " + (f.salary+1) + "。",
          s.frozenSince ? "财务整改期间暂停新增薪资承诺" : issue.v6&&!s.interventions ? "本期主任介入已用完" : ""),
        option("relief","承诺连续两学期减课","从下学期起，将第 " + (reliefSlot(f)+1) + " 格固定为研究，连续 2 学期。",
          canPledge(s,f,2)&&(!issue.v6||s.interventions>0) ? "" : "请检查剩余介入或合同期限"),
        option("release","同意转任", "本学期照常履职，下学期释放 " + f.salary + " 单位期薪，可提前指定论文接手人。")
      ];
    } else {
      body = (issue.sponsor ? "在"+issue.sponsor+"工作的系友" : "") + issue.person + "愿意资助学系。接受讲席资助需要一位教师连续三个学期主持项目汇报。";
      choices = [option("small","接受自由捐赠","立即到账 5 单位，系内可自由使用。")];
      for (const id of issue.facultyIds) {
        const f = s.faculty.find(x => x.id === id);
        if (f) choices.push(option("chair:"+id,"由"+f.name+"主持讲席",
          "立即到账 12 单位，"+f.name+"从下学期起连续 3 学期将第 3 格用于讲席服务。",
          canPledge(s,f,3) ? "" : "教师的在岗时间或现有合同不足以履约"));
      }
    }
    return {...issue, body, choices};
  }

  function reliefSlot(f) {
    const teaching = f.slots.indexOf("teach");
    return teaching >= 0 ? teaching : 1;
  }

  function bindDuty(s,f,kind,index,duration) {
    const start = s.term+1, end = s.term+duration;
    const dutyName = kind === "service" ? "主持捐赠讲席的课题汇报" : "保留一格研究时间";
    // Pending contracts begin after the current one has settled at the end of this term.
    f.nextOfficeDuty = {kind,index,start,end};
    s.promises.push({id:"office-"+kind+"-"+s.term+"-"+f.id, kind:"office-duty",
      name:f.name,person:f.id,text:fiscalDate(start)+"至"+fiscalDate(end)+"，每学期"+dutyName,due:end,status:"履行中"});
  }

  function choose(s,id,selected,automatic=false) {
    const office=book(s), issue=office.issue;
    if (!issue || issue.id!==id || issue.due!==s.term) return {ok:false,message:"这件急件已处理或到期。"};
    const shown=describe(s,issue);
    const choice=shown?.choices.find(x=>x.id===selected);
    if (!choice?.enabled) return {ok:false,message:choice?.reason || "此项处理方式暂不可用。"};
    if (issue.type==="rare") return rareChoice(s,issue,choice,automatic);
    let summary;
    if (issue.type==="poach") {
      const f=s.faculty.find(x=>x.id===issue.facultyId);
      if(issue.v6 && selected!=="release")s.interventions--;
      if (selected==="raise") {
        f.promotionPay={from:s.term+1,amount:f.salary+1};
        summary=f.name+"接受续聘。"+fiscalDate(s.term+1)+"起期薪增加 1 单位。";
        s.promises.push({id:"office-raise-"+s.term+"-"+f.id,kind:"office-raise",name:f.name,
          person:f.id,text:"从下学期开始期薪增加 1 单位",due:s.term+1,status:"履行中"});
      } else if (selected==="relief") {
        bindDuty(s,f,"research",reliefSlot(f),2);
        summary=f.name+"留任。未来两个学期各保留一格研究时间。";
      } else {
        if(issue.v6){
          const dest=s.rivals.find(r=>r.id===issue.rivalId);
          if(!dest||dest.staff>=12||dest.cash<issue.signingFee+issue.compensation+2*(f.salary+1)){
            office.issue=null;
            summary=issue.rival+"的空缺或经费已经改变，聘约未成交。";
            s.actionsLog.push(summary);return {ok:true,message:summary};
          }
          dest.cash-=issue.signingFee+issue.compensation;s.cash+=issue.compensation;
          dest.staff++;f.moveSeatReserved=true;f.movePaid=true;
        }
        f.departAfter=s.term; f.departTo=issue.rival; f.departRivalId=issue.rivalId;
        summary=f.name+"接受"+issue.rival+"的聘约，学期结束后转任。";
      }
    } else if (selected==="small") {
      s.cash+=5; summary=issue.person+"的 5 单位自由捐赠已到账。";
    } else {
      const f=s.faculty.find(x=>"chair:"+x.id===selected);
      bindDuty(s,f,"service",2,3);
      s.cash+=12;
      summary=issue.person+"捐赠 12 单位。"+f.name+"将主持三学期的讲席汇报。";
    }
    if (automatic) summary="到期按默认方案处理。"+summary;
    office.history.push({type:issue.type,term:s.term,title:issue.title,person:issue.person,...(issue.story8?{body:shown.body,story8:true}:{}),
      facultyId:issue.facultyId||null,choice:selected,summary});
    office.issue=null;
    s.actionsLog.push(summary);
    return {ok:true,message:summary};
  }

  function settleDefault(s) {
    const issue=s.office?.issue;
    if (issue && issue.due===s.term) choose(s,issue.id,issue.defaultChoice,true);
  }

  function applyTerms(s,events) {
    resolveLater(s,events);
    for (const f of s.faculty) {
      if (f.serviceDuty && s.term>f.serviceDuty.end) {
        f.slots[f.serviceDuty.index]=f.serviceDuty.previous;
        delete f.serviceDuty;
      }
      if (f.nextOfficeDuty && s.term===f.nextOfficeDuty.start) {
        const duty=f.nextOfficeDuty;
        f.serviceDuty={...duty,previous:f.slots[duty.index]};
        f.slots[duty.index]=duty.kind;
        delete f.nextOfficeDuty;
        events.push(f.name+"的"+(duty.kind==="service"?"讲席服务":"减课留任")+"安排从新学期生效。");
      }
    }
    for (const p of s.promises) {
      if (p.kind==="office-raise" && p.due===s.term) p.status="已兑现";
    }
  }

  function completeTerms(s) {
    reviewRetention(s);
    for (const p of s.promises) {
      if (p.kind==="office-duty" && p.due===s.term && p.status==="履行中") p.status="已兑现";
    }
  }

  function view(s) {
    const o=s.office;
    return {issue:s.ended?null:describe(s,o?.issue), history:o?.history||[],
      pending:s.ended?[]:(o?.pending||[]).map(({title,due,detail})=>({title,due,detail})),
      reputationLog:o?.reputationLog||[], poolInfo:o?.poolInfo||null};
  }

  root.ChairOffice = {adjustReputation, freezePool, dutyLocked, openTerm, choose, retain,
    settleDefault, applyTerms, completeTerms, view};
})(typeof globalThis!=="undefined"?globalThis:window);

;/* chair module */
/* Stable applicant records and noisy observations. Reading a file never advances the season RNG. */
(function (root) {
  "use strict";

  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

  function draw(seed, id, measure, low, high) {
    let h = 2166136261;
    for (const c of JSON.stringify([String(seed), id, measure])) {
      h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    return low + (h >>> 0) % (high - low + 1);
  }

  function studentTraits(seed, id, bonus=0) {
    return {
      methods: Math.min(100, draw(seed, id, "methods", 48, 96) + bonus),
      originality: Math.min(100, draw(seed, id, "originality", 48, 97) + bonus),
      feedback: Math.min(100, draw(seed, id, "feedback", 48, 97) + bonus)
    };
  }

  function facultySkills(s, c) {
    const ranges = c.role === "讲师" ? [[78, 98], [57, 85], [65, 93]]
      : c.role === "副教授" ? [[69, 96], [74, 98], [69, 95]]
      : [[66, 95], [65, 96], [63, 94]];
    const skills = ranges.map(([low, high], i) => Math.min(100, draw(s.seed, c.id, "faculty" + i, low, high) + (c.poolBonus || 0)));
    const alumnus = c.alumId && s.alumni.find(a => a.id === c.alumId);
    if (alumnus && (alumnus.graduateTraits || alumnus.applicationId)) {
      const t = alumnus.graduateTraits || studentTraits(s.seed, alumnus.applicationId);
      skills[1] = Math.round(.45 * skills[1] + .35 * t.originality + .20 * t.methods);
    }
    return skills;
  }

  // A dossier summarizes a work sample or an interview. The prose describes the
  // observed sample, so it cannot inadvertently give away a hidden trait.
  const studentRubrics = [
    { label: "方法基础",
      file: ["复现附件缺少检验步骤。", "复现结果完整，附有变量说明。", "复现附录逐一核查了识别假设。"],
      interview: ["更换样本后，仍需提示才能选对检验。", "能自行复现并说明标准误的处理。", "限时复现中发现了设定错误，并给出修正。"] },
    { label: "研究构想",
      file: ["计划书延续已有题目，新问题还待厘清。", "计划书提出了可用数据区分的解释。", "用一个反常事实提出了可检验的新机制。"],
      interview: ["面对反例时仍在复述既有解释。", "能针对新材料提出一项可检验的预测。", "为陌生材料提出两个解释，并说明如何区分。"] },
    { label: "吸收反馈",
      file: ["两版习作间的修改集中在表述。", "修改稿回应了关于样本选择的意见。", "修改稿检验了质疑，还解释了取舍。"],
      interview: ["提示后完成了局部修改，尚未改动论证。", "听取反馈后能重做关键一步并解释改动。", "当场重构了研究设计，还指出一项残余局限。"] }
  ];
  const facultyRubrics = [
    { label: "课堂教学",
      file: ["教案信息齐全，对常见误解着墨较少。", "课程样例用实例解释了核心概念。", "课程样例用对照案例逐步拆解了难点。"],
      interview: ["试讲遇到追问时，多次回到讲义原文。", "试讲中换了一个例子回应学生追问。", "试讲中辨认出学生的误解，现场重做了示范。"] },
    { label: "独立研究",
      file: ["工作论文列出了想法，独立贡献仍待说明。", "研究陈述交代了本人负责的识别环节。", "工作论文的附录展示了本人提出的新检验。"],
      interview: ["研讨中对替代解释的回应还需补充。", "能解释识别假设，并提出补充检验。", "研讨中把反例转化为新的可验证预测。"] },
    { label: "博士指导",
      file: ["指导记录以提供书目和修改措辞为主。", "反馈样例把论文问题拆成下一步任务。", "学生修改稿展示了多轮有针对性的指导。"],
      interview: ["模拟指导时给出结论，留给学生的步骤较少。", "能把学生的模糊问题拆成两周内可做的工作。", "模拟指导先找出学生卡点，再引导其独立检验。"] }
  ];

  function observation(seed, id, actual, rubric, inspected) {
    const label = rubric.label;
    const initial = clamp(actual + draw(seed, id, label + "file", -10, 10), 12, 91);
    let low = initial - 16;
    let high = initial + 16;
    let observed = initial;
    if (inspected) {
      observed = actual + draw(seed, id, label + "followup", -4, 4);
      // The second source adds information while retaining the first source.
      low = Math.max(low, observed - 8);
      high = Math.min(high, observed + 8);
    }
    const tier = observed < 69 ? 0 : observed < 84 ? 1 : 2;
    const evidence = (inspected ? rubric.interview : rubric.file)[tier];
    return {label, low: clamp(low, 0, 100), high: clamp(high, 0, 100), evidence};
  }

  function dossier(s, person, kind) {
    const isStudent = kind === "student";
    // Earlier saves have no record tying a signed offer to a measured profile.
    if ((isStudent && person.status === "admitted" && !person.studentId)
        || (!isStudent && person.status === "hired" && !person.hireId)) return null;
    const inspected = Boolean(isStudent ? person.assessed : person.interviewed);
    const traits = isStudent && studentTraits(s.seed, person.id, person.poolBonus || 0);
    const values = isStudent ? [traits.methods, traits.originality, traits.feedback] : facultySkills(s, person);
    const rubrics = isStudent ? studentRubrics : facultyRubrics;
    return {
      inspected,
      source: isStudent ? (inspected ? "申请材料与研究面谈" : "复现作业、研究计划与两版习作")
        : (inspected ? "履历、试讲与学术访谈" : "课程样例、工作论文与指导记录"),
      followUp: isStudent ? (inspected ? "研究面谈已归档。" : "面谈将增加限时复现、提出新问题和现场修改的观察。")
        : (inspected ? "试讲与学术访谈已归档。" : "访谈将增加试讲、研究答辩和模拟指导的观察。"),
      observations: values.map((actual, i) => observation(s.seed, person.id, actual, rubrics[i], inspected))
    };
  }

  function admissionSeats(s) {
    const limit = 2;
    const used = s.applicants.filter(a => a.status === "admitted").length;
    return {limit, used, remaining: Math.max(0, limit - used)};
  }

  // IDs in applications, appointments and the public scholar table are different
  // handles for one person. Keep the immutable birth record in the save only once.
  function handle(id) {
    return String(id ?? "").replace(/^(alum-|candidate-)/, "");
  }

  function keys(p) {
    return [p.applicationId,p.alumId,p.scholarId,p.id].filter(Boolean).map(handle);
  }

  function retirementAge(s,p) {
    const id=p.scholarId || (p.alumId ? "alum-"+p.alumId : p.id);
    const base=p.role==="教授" || p.role==="系主任" ? 63 : 60;
    const history=s.scholarWorld?.history || [];
    const key=s.people?.aliases[handle(id)];
    let age=s.chair8 && id==="f2" ? 65 : base;
    for(const h of history) if(h.scholarId===id || (key && s.people.aliases[handle(h.scholarId)]===key)) {
      if(h.tier===3) return 70;
      if(h.tier===2) age=65;
    }
    return age;
  }

  function ageAtEntry(s,p,kind,key) {
    let low=22, high=26, anchor=s.term;
    if(p.role || kind==="candidate" || kind==="scholar") {
      [low,high]=p.role==="教授"?[43,60]:p.role==="副教授"?[34,54]:[27,35];
      if(p.id==="f2") {low=34;high=37;anchor=1;}
    } else if(p.term && !p.applicationId && !p.intakeTerm) {
      low=27;high=32;anchor=p.term;
    } else {
      anchor=p.intakeTerm || p.joined || s.term;
      if(!p.applicationId && (p.stage || p.intakeTerm===1)) {
        const extra=p.term?3:Math.min(4,Math.floor((p.progress||0)/24));
        low+=extra;high+=extra;
      }
    }
    return anchor-2*draw(s.seed,key,"age-at-entry",low,high)-draw(s.seed,key,"birthday-half",0,1);
  }

  function record(s,p,kind,keepDeadline=false) {
    const book=s.people;
    const handles=keys(p);
    const key=handles.map(k=>book.aliases[k]).find(Boolean) || handles[0];
    if(!key) throw new Error("人物档案缺少身份编号");
    if(!book.cards[key]) {
      if(key==="f2" && s.chair8){
        const chair=root.Profile8.normalize(s.chair8);
        book.cards[key]={birthTerm:-80,gender:chair.gender,portraitSeed:chair.avatar};
      } else {
      const birthTerm=keepDeadline && Number.isInteger(p.retire) && p.id!=="f2"
        ? p.retire-2*retirementAge(s,p) : ageAtEntry(s,p,kind,key);
      book.cards[key]={birthTerm,gender:draw(s.seed,key,"gender",0,1) ? "女" : "男",
        portraitSeed:draw(s.seed,key,"portrait",0,0xffffffff)};
      }
    }
    if(s.chair8 && key==="f8")Object.assign(book.cards[key],{gender:"男",portraitSeed:7});
    if(s.chair8 && key==="league-r18-1")Object.assign(book.cards[key],{gender:"女",portraitSeed:9});
    for(const k of handles) book.aliases[k]=key;
    return book.cards[key];
  }

  function align(s,p) {
    if(!p.role) return;
    const bio=record(s,p,"faculty");
    p.retire=bio.birthTerm+2*retirementAge(s,p);
  }

  function link(s,from,to) {
    record(s,from,from.role?"faculty":"student");
    const key=s.people.aliases[handle(from.id)];
    for(const k of keys(to)) s.people.aliases[k]=key;
    if(to.role && !to.status) align(s,to);
  }

  function ensurePeople(s) {
    if(s.people) return;
    s.people={version:1,cards:{},aliases:{}};
    const academics=[...s.faculty,...s.pendingHires,...(s.scholarWorld?.external || [])];
    const students=[...s.students,...s.alumni];
    const graduates=new Set(students.map(d=>d.id));
    // Back-calculate established appointments from known retirement dates. For
    // returning alumni keep their student timeline, except an imminent handover.
    for(const f of academics) {
      const hasStudent=graduates.has(f.alumId || handle(f.scholarId || f.id));
      if(!hasStudent || f.retire<=s.term+2) record(s,f,"faculty",true);
    }
    for(const d of students) record(s,d,"student");
    for(const p of s.applicants) {
      const d=students.find(d=>d.id===p.studentId);
      if(d) link(s,d,p); else record(s,p,"applicant");
    }
    for(const c of s.candidates) {
      const f=academics.find(f=>f.id===c.hireId);
      if(f) link(s,f,c); else record(s,c,"candidate");
    }
    for(const c of s.mobilityOffice?.fresh || []) record(s,c,"candidate");
    for(const f of academics) align(s,f);
    // Preserve the selected portrait. Two faces with the same column and age band
    // otherwise look identical in the opening roster.
    if(s.chair8){
      const used=new Set();
      const byId=id=>s.faculty.find(f=>f.id===id);
      for(const f of [byId('f2'),byId('f8'),...s.faculty.filter(x=>!['f2','f8'].includes(x.id))]){
        if(!f)continue;
        const b=record(s,f,"faculty"),age=Math.floor((s.term-b.birthTerm)/2);
        const group=b.gender+(age<32?0:age<46?1:age<59?2:3);
        for(let i=0;i<12&&used.has(group+"/"+(b.portraitSeed%12));i++)b.portraitSeed=(b.portraitSeed+1)>>>0;
        used.add(group+"/"+(b.portraitSeed%12));
      }
    }
    for(const r of s.rivals) for(const h of r.hirings) {
      const f=s.scholarWorld?.external.find(p=>p.schoolId===r.id && p.id===h.scholarId);
      if(f) h.left=Math.max(1,f.retire-s.term+1);
    }
  }

  function profile(s,p,kind) {
    ensurePeople(s);
    const bio=record(s,p,kind);
    const staff=!!p.role || ["faculty","candidate","scholar","fresh","external"].includes(kind);
    const ref=staff && !p.role ? [...s.faculty,...s.pendingHires,...(s.scholarWorld?.external || []),...s.candidates]
      .find(f=>f.id===p.id || f.scholarId===p.id) || p : p;
    const retireAge=staff ? retirementAge(s,ref) : null;
    return {...bio,age:Math.floor((s.term-bio.birthTerm)/2),retireAge,
      retireTerm:staff ? bio.birthTerm+2*retireAge : null};
  }

  function titleAwarded(s,id) {
    for(const f of [...s.faculty,...s.pendingHires,...s.scholarWorld.external]) {
      const scholarId=f.scholarId || (f.alumId ? "alum-"+f.alumId : f.id);
      if(scholarId!==id) continue;
      align(s,f);
      if(!f.schoolId) continue;
      const hire=s.rivals.find(r=>r.id===f.schoolId)?.hirings.find(h=>h.scholarId===id);
      if(hire) hire.left=f.retire-s.term+1;
    }
  }

  root.People={profile,ensure:ensurePeople,align,link,titleAwarded};
  root.Talent = {studentTraits, facultySkills, dossier, admissionSeats};
})(typeof globalThis !== "undefined" ? globalThis : window);

;/* chair module */
(function (root) {
  "use strict";

  const requiredTerms = 3;
  const isJunior = f => f.role === "讲师" || f.role === "助理教授";

  function initialRecord(s, f) {
    // The old save contains named accepted papers, but no settled teaching or advising loads.
    const papers = s.papers.filter(p => p.leadId === f.id && p.stage === "录用");
    const previous = s.term > 1 && !s.promotionOffice;
    const founder = f.id === "f5" || f.id === "f6";
    return {
      terms: previous && founder ? s.term - 1 : 0,
      teaching: 0, research: 0, mentoring: 0, milestones: 0,
      revisionIds: papers.map(p => p.id),
      submittedIds: papers.map(p => p.id), publishedIds: papers.map(p => p.id),
      lastTerm: 0, legacy: previous
    };
  }

  function criteria(m) {
    return [
      {label:"研究", skill:1, met:m.publications >= 1 || (m.revisions >= 1 && m.research >= 4),
        detail:"录用 " + m.publications + "/1 篇，或获邀返修 " + m.revisions + "/1 篇且投入科研 " + m.research + "/4 格"},
      {label:"培养", skill:2, met:m.mentoring >= 3 && m.milestones >= 2,
        detail:"实际指导 " + m.mentoring + "/3 学期，学生跨过培养节点 " + m.milestones + "/2 次"},
      {label:"教学", skill:0, met:m.teaching >= 6, detail:"已承担教学 " + m.teaching + "/6 格"}
    ];
  }

  function history(s) {
    return s.promotionOffice?.history || [];
  }

  function dossier(s, f, used) {
    const r = s.promotionOffice?.records[f.id] || initialRecord(s, f);
    const metrics = {teaching:r.teaching, research:r.research, mentoring:r.mentoring, milestones:r.milestones,
      submissions:r.submittedIds.length, revisions:r.revisionIds.length, publications:r.publishedIds.length};
    const routes = criteria(metrics);
    const preferred = routes.find(route => route.met);
    const eligible = r.terms >= requiredTerms && !!preferred;
    let reason = "";
    if (s.ended) reason = "本届主任任期已结束";
    else if (f.retire <= s.term) reason = "本学期末退休";
    else if (s.frozenSince) reason = "财务整改期间暂停调薪";
    else if (!eligible) reason = r.terms < requiredTerms ? "还需完成 " + (requiredTerms-r.terms) + " 个在岗学期" : "再完成任一条业绩要求即可申报";
    else if (s.term % 2) reason = "已具备资格，春季开放提名";
    else if (used) reason = "本春季名额已使用，资格保留";
    else reason = "可按" + preferred.label + "业绩提名";
    return {id:f.id, name:f.name, role:f.role, target:"副教授", terms:r.terms, requiredTerms,
      metrics, routes, eligible, canNominate:eligible && !s.ended && f.retire > s.term && !s.frozenSince && s.term % 2 === 0 && !used,
      review:f.developmentContract && r.terms>=6 ? (r.terms===6?"首聘六期复核":"首聘复核后继续任教") : "", reason, salary:f.salary, nextSalary:f.salary+1, route:preferred?.label || "",
      skillBefore:preferred ? f.skill[preferred.skill] : null,
      skillAfter:preferred ? Math.min(100, f.skill[preferred.skill]+6) : null, legacy:r.legacy};
  }

  function view(s) {
    const entries = history(s);
    const used = entries.some(x => x.term === s.term);
    return {cases:s.faculty.filter(isJunior).map(f => dossier(s, f, used)),
      history:entries.map(x => ({...x})), isSpring:s.term % 2 === 0, used};
  }

  function office(s) {
    if (!s.promotionOffice) {
      const records = {};
      for (const f of s.faculty.filter(isJunior)) records[f.id] = initialRecord(s, f);
      s.promotionOffice = {records, history:[]};
    }
    return s.promotionOffice;
  }

  function startTermReview(s) {
    const book = office(s);
    for (const f of s.faculty.filter(isJunior)) {
      if (!book.records[f.id]) book.records[f.id] = initialRecord(s, f);
    }
    return {students:s.students.map(d => ({id:d.id, mentor:d.mentorId, stage:d.stage})),
      inReview:new Set(s.papers.filter(p => p.stage === "在审").map(p => p.id))};
  }

  function recordTerm(s, before) {
    const stages = new Map(s.students.map(d => [d.id, d.stage]));
    for (const a of s.alumni) if (a.term === s.term) stages.set(a.id, "毕业");
    for (const f of s.faculty.filter(isJunior)) {
      const r = s.promotionOffice.records[f.id];
      if (r.lastTerm === s.term) continue;
      r.lastTerm = s.term;
      r.terms++;
      r.teaching += f.slots.filter(k => k === "teach").length;
      r.research += f.slots.filter(k => k === "research").length;
      const advisees = before.students.filter(d => d.mentor === f.id);
      if (f.slots.includes("mentor") && advisees.length) {
        r.mentoring++;
        r.milestones += advisees.filter(d => stages.has(d.id) && stages.get(d.id) !== d.stage).length;
      }
      for (const p of s.papers.filter(p => p.leadId === f.id)) {
        if (p.submitted === s.term && !r.submittedIds.includes(p.id)) r.submittedIds.push(p.id);
        if (before.inReview.has(p.id) && p.stage === "返修" && !r.revisionIds.includes(p.id)) r.revisionIds.push(p.id);
        if (p.accepted === s.term && !r.publishedIds.includes(p.id)) r.publishedIds.push(p.id);
      }
    }
  }

  function nominate(s, id, requestedRoute) {
    const f = s.faculty.find(f => f.id === id);
    if (!f || !isJunior(f)) return {ok:false, message:"请选择仍在本系任职的讲师或助理教授。"};
    const d = dossier(s, f, history(s).some(x => x.term === s.term));
    if (!d.canNominate) return {ok:false, message:d.reason + "。"};
    const route = d.routes.find(x => x.met && (!requestedRoute||x.label===requestedRoute));
    if(!route)return {ok:false,message:"所选晋升路径尚未达到评审要求。"};
    d.skillBefore=f.skill[route.skill];d.skillAfter=Math.min(100,d.skillBefore+6);
    const entry = {id, name:f.name, from:f.role, to:d.target, term:s.term,
      route:route.label, salary:f.salary, nextSalary:d.nextSalary, evidence:{...d.metrics}, terms:d.terms,
      skillBefore:d.skillBefore, skillAfter:d.skillAfter};
    office(s).history.push(entry);
    f.role = d.target;
    root.People.align(s,f);
    f.promotionPay = {from:s.term+1, amount:d.nextSalary};
    f.skill[route.skill] = d.skillAfter;
    const previousReputation = s.reputation;
    root.ChairOffice.adjustReputation(s,1,f.name+"晋升副教授");
    const message = f.name + "凭" + route.label + "业绩晋升副教授，该项能力 " + d.skillBefore + " → " + d.skillAfter + "，学系声望 " + Math.round(previousReputation) + " → " + Math.round(s.reputation) + "。下学期起期薪由 " + entry.salary + " 调至 " + entry.nextSalary + "。";
    s.actionsLog.push(message);
    return {ok:true, message};
  }

  function scheduledRaise(s, term) {
    return s.faculty.reduce((extra, f) => extra + (f.promotionPay && f.promotionPay.from <= term ? f.promotionPay.amount-f.salary : 0), 0);
  }

  function applyRaises(s) {
    for (const f of s.faculty) {
      if (f.promotionPay && f.promotionPay.from <= s.term) {
        f.salary = f.promotionPay.amount;
        delete f.promotionPay;
      }
    }
  }

  root.FacultyPromotion = {view, nominate, startTermReview, recordTerm, scheduledRaise, applyRaises};
})(typeof globalThis !== "undefined" ? globalThis : window);

;/* chair module */
/* Doctoral training, the spring job market and the graduate record. */
(function (root) {
  "use strict";
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = n => Math.round(n * 10) / 10;
  const autumn = term => term % 2 === 1 ? term : term - 1;
  const tracks = {
    balanced: {name:"均衡基础课", text:"复现与选题各练一次，两项能力都缓慢成长。", methods:1.2, originality:1.2},
    methods: {name:"方法训练", text:"集中做识别与复现，方法成长更快，本学期论文进度略慢。", methods:3.2, originality:0},
    seminar: {name:"论文研讨", text:"练习提出可检验的问题，研究构想成长更快；方法薄弱时选题会慢一些。", methods:0, originality:3.2}
  };
  const fields = ["计量经济学","劳动经济学","发展经济学","公共经济学","产业组织","国际经济学","金融经济学","经济史"];
  const traitLabels = {methods:"方法", originality:"构想", feedback:"反馈"};
  function coreTerm(s, d) {
    if (d.applicationId || s.promises.some(p => p.kind === "fund" && p.person === d.id)) return d.joined;
    // Only the two youngest members of the inherited roster are first-year students.
    return d.joined === 1 && (d.id === "d9" || d.id === "d10") ? 1 : null;
  }
  function sample(traits, axis) {
    const score=traits[axis];
    if (axis==="methods") return score>=83?"在复现附录中加入了识别假设与稳健性检验。":score>=69?"能够独立复现主要结果，正在补对照检验。":"复现习作仍需要逐步核查变量与对照组。";
    if (axis==="feedback") return score>=83?"能针对外部意见重做检验，并解释取舍。":score>=69?"修改说明能逐条回应已有意见。":"修改稿主要调整表述，下一步需要回应质疑。";
    return score>=83?"用两条不同预测区分了竞争性解释。":score>=69?"将研究问题改写成一条可以用数据回答的预测。":"计划书已经选题，下一步要写出可检验的新解释。";
  }
  function prepare(s, d, intake) {
    if (d.traits) return;
    let traits = intake;
    if (!traits && d.applicationId) traits = root.Talent.studentTraits(s.seed, d.applicationId);
    if (!traits) {
      const seedTraits = root.Talent.studentTraits(s.seed, d.id);
      traits = Object.fromEntries(Object.entries(seedTraits).map(([key,value]) => [key,round(72+(value-72)*.40)]));
    }
    d.traits = {...traits};
    d.initialTraits = {...traits};
    d.profileOrigin = d.applicationId ? "入学基线" : "接任时的阶段评估";
    d.courseTerm = coreTerm(s,d);
    d.development = [];
    d.workSample={initial:sample(traits,"originality"), latest:null};
    d.rehearsals = 0;
    d.prep = clamp(d.prep || 0, 0, 100);
  }
  function writeNote(d, term, text) {
    d.development.push({term,text});
  }
  function plan(s) {
    const current = s.cohortCourses?.[autumn(s.term)] || s.cohortCourses?.[autumn(s.term)-2] || "balanced";
    return {course:current, courseName:tracks[current].name, canChoose:!s.ended && s.term % 2 === 1};
  }
  function setCourse(s, track) {
    if (!Object.hasOwn(tracks,track) || !plan(s).canChoose) return {ok:false,message:"每届新生的课程在秋季结算时确定。"};
    s.cohortCourses ||= {};
    s.cohortCourses[s.term] = track;
    const message = "本届一年级博士生的秋、春课程确定为"+tracks[track].name+"。";
    s.actionsLog.push(message);
    return {ok:true,message};
  }
  function pending(s, id) {
    return s.alumni.find(d => d.id === id && d.awaitingMarket && !d.placement);
  }
  function practice(s, d) {
    prepare(s,d);
    const previous = d.prep;
    const gain = 17*(1-previous/110)/(1+.25*d.rehearsals);
    d.prep = round(clamp(previous+gain,0,100));
    d.rehearsals++;
    d.coached = s.term;
    if (!d.awaitingMarket && !d.marketDraft) d.traits.originality = round(Math.min(100,d.traits.originality+1/d.rehearsals));
    const text = (s.term % 2 === 0 && (d.marketDraft || d.awaitingMarket) ? "春季模拟报告" : "主任一对一演练")+"让准备度从 "+round(previous)+" 升到 "+d.prep+"。";
    writeNote(d,s.term,text);
    return text;
  }
  function learn(s, d, f, attention) {
    prepare(s,d);
    const prior = {...d.traits};
    let adjustment = 0;
    const reasons = [];
    if (d.courseTerm && s.term>=d.courseTerm && s.term<d.courseTerm+2) {
      const choice = s.cohortCourses?.[d.courseTerm] || "balanced", track = tracks[choice];
      d.traits.methods += track.methods;
      d.traits.originality += track.originality;
      if (choice === "methods" || (choice === "seminar" && prior.methods < 65)) adjustment = -.8;
      reasons.push(track.name);
    }
    if (attention>0) {
      const fit = f.field === d.field ? 1.2 : .85;
      d.traits.feedback += attention*(f.skill[2]/100)*fit;
      d.traits.originality += attention*.6*fit;
      reasons.push(f.name+"投入 "+round(attention)+" 格指导");
    }
    const changes=[];
    for (const key of Object.keys(traitLabels)) {
      d.traits[key]=round(clamp(d.traits[key],0,100));
      const delta=round(d.traits[key]-prior[key]);
      if (delta>0) changes.push(traitLabels[key]+" +"+delta);
    }
    if (changes.length) {
      writeNote(d,s.term,reasons.join("、")+"，"+changes.join("、")+"。");
      const strongest=Object.keys(traitLabels).sort((a,b)=>(d.traits[b]-prior[b])-(d.traits[a]-prior[a]))[0];
      if (d.workSample) d.workSample.latest={term:s.term,text:sample(d.traits,strongest),source:reasons.join("、")};
    }
    const learning=1+(d.traits.feedback-72)*.010+(f.field===d.field?.10:0);
    const independent=3+(d.traits.originality-72)*.048;
    d.prep=round(clamp(d.prep+attention*2*learning*(1-d.prep/105),0,100));
    return independent+attention*(7+f.skill[2]/30)*learning+adjustment+(d.coached===s.term?5:0);
  }
  function paper(d) {
    return round(d.traits.originality*.50+d.traits.methods*.32+d.traits.feedback*.18);
  }
  function talk(d) {
    return round(d.traits.feedback*.48+d.traits.originality*.24+d.prep*.28);
  }
  function autumnDraft(s,d,events) {
    if (s.term%2===0 || d.progress<90 || d.goal!=="学术研究" || d.placement || d.marketDraft) return;
    d.marketDraft={term:s.term,paper:paper(d)};
    const note="秋季求职论文定稿，论文质量 "+d.marketDraft.paper+" 分。下学期可参加模拟报告，春季末匹配岗位。";
    writeNote(d,s.term,note);
    events.push(d.name+"的"+note);
  }
  function graduate(s,d) {
    const a={id:d.id,name:d.name,field:d.field,goal:d.goal,term:s.term,mentorId:d.mentorId,mentorName:d.mentorName,
      academic:false,destination:"待签约",matched:null,trust:d.trust||0,offered:false,hired:false,
      awaitingMarket:!d.placement, initialTraits:{...d.initialTraits},traits:{...d.traits},graduateTraits:{...d.traits},
      profileOrigin:d.profileOrigin,development:[...d.development],workSample:d.workSample,prep:d.prep,rehearsals:d.rehearsals,coached:d.coached,
      marketDraft:d.marketDraft || null,courseTerm:d.courseTerm};
    a.intakeGoal=d.intakeGoal||d.goal;
    a.intakeTerm=d.intakeTerm||d.joined;
    a.intakeSeen=!!d.intakeSeen;
    if(d.firstPaidTerm)a.firstPaidTerm=d.firstPaidTerm;
    if (d.applicationId) a.applicationId=d.applicationId;
    if (d.dossier) a.dossier=d.dossier;
    if (d.placement) {
      a.placement={...d.placement};
      Object.assign(a,{matched:d.placement.matched,academic:d.placement.academic,destination:d.placement.destination});
    }
    root.People.link(s,d,a);
    s.alumni.push(a);
    s.ledger.outcomes.push({id:a.id,name:a.name,goal:a.goal,term:a.term,academic:a.academic,matched:a.matched,destination:a.destination});
    const funding=s.promises.find(x=>x.person===d.id && x.kind==="fund");
    if (funding) funding.status="已兑现";
    return a;
  }
  function annualCredit(s,d,placement) {
    if (!placement.matched && !placement.tour) return;
    const year=autumn(s.term);
    s.placementCredits ||= {};
    const used=s.placementCredits[year] || 0;
    const credit=Math.min(2-used,placement.tour?1.5:.25);
    if (credit<=0) return;
    s.placementCredits[year]=used+credit;
    root.ChairOffice.adjustReputation(s,credit,d.name+(placement.tour?"入选春季巡讲":"获意向岗位"));
  }
  function recordPlacement(s,d,out,events) {
    d.placement=out;
    if (d.awaitingMarket) {
      Object.assign(d,{awaitingMarket:false,academic:out.academic,matched:out.matched,destination:out.destination});
      // The assessment keeps its own outcome snapshot, independent of later hiring.
      const ledger=s.ledger.outcomes.find(a=>a.id===d.id);
      if (ledger && ledger!==d) Object.assign(ledger,{awaitingMarket:false,academic:out.academic,matched:out.matched,destination:out.destination,placement:{...out}});
    }
    annualCredit(s,d,out);
    writeNote(d,s.term,out.reason);
    events.unshift(d.name+(out.tour?"入选新星巡讲，":"完成岗位匹配，")+"去往"+out.destination+"。"+out.reason);
  }
  function professional(s,d,random,events) {
    const ability = (d.goal==="公共政策" ? d.traits.originality*.4+d.traits.feedback*.6 : d.traits.methods*.65+d.traits.feedback*.35);
    const matched = random(s)<clamp(.59+(ability-72)*.007+d.prep*.004+s.reputation*.0014,.35,.95);
    const destination=matched?(d.goal==="公共政策"?"城市政策研究院":"经济研究咨询中心"):"地方发展研究所";
    const reason=matched ? (d.goal==="公共政策"?"论文能回应政策问题，研究表达与岗位相符。":"实证方法和复现工作获得业界研究团队认可。") : "本季意向岗位未匹配，先进入地方研究岗位。";
    recordPlacement(s,d,{term:s.term,matched,academic:false,tour:false,destination,reason},events);
  }
  function opening(s,r) {
    return fields[(Number(r.id.slice(1))+Math.ceil(s.term/2))%fields.length];
  }
  function springMarket(s,random,events,ranking) {
    if (s.term%2) return;
    const active=s.students.filter(d=>d.goal==="学术研究" && !d.placement && d.marketDraft && d.marketDraft.term<s.term);
    const group=active.concat(s.alumni.filter(d=>d.goal==="学术研究" && d.awaitingMarket));
    if (!group.length) return;
    const allSchools=ranking.filter(r=>!r.self);
    const files=group.map(d=>{
      const manuscript=d.marketDraft?.paper ?? paper(d), seminar=talk(d);
      return {d,manuscript,seminar,strength:round(.68*manuscript+.32*seminar)};
    }).sort((a,b)=>b.strength-a.strength || a.d.id.localeCompare(b.d.id));
    let awarded=false;
    for (const {d,manuscript,seminar,strength} of files) {
      const tour=!awarded && !!d.marketDraft && strength>=75 && random(s)<.40;
      if (tour) awarded=true;
      const schools=allSchools.filter(row=>{
        const r=s.rivals.find(r=>r.id===row.id);
        return r && r.staff<12 && r.cash>=6;
      });
      const strong=schools.slice(0,3);
      const aligned=schools.filter(r=>opening(s,r)===d.field);
      const interview=tour && strong.length ? (strong.find(r=>opening(s,r)===d.field)||strong[Math.floor(random(s)*strong.length)]) : null;
      const chance=clamp(.55+(manuscript-72)*.007+(seminar-64)*.006+(s.reputation-44)*.0015+(tour?.07:0),.32,.94);
      const matched=schools.length>0 && random(s)<chance;
      let destination="地方发展研究所";
      if (matched) {
        const pool=aligned.length?aligned:schools;
        const employer=interview && opening(s,interview)===d.field ? interview : pool[Math.floor(random(s)*pool.length)];
        destination=employer.name;
        const rival=s.rivals.find(r=>r.id===employer.id);
        rival.cash-=2;rival.staff++;
        (s.scholarWorld.placementHolds ||= {})[d.id]=rival.id;
      }
      const evidence=manuscript>=82?"求职稿的识别与构想突出。":d.rehearsals?"主任演练改善了现场准备。":"本次评议参考论文定稿与导师指导记录。";
      const outcome="论文 "+manuscript+"、报告 "+seminar+" 分。"+evidence+(interview?"巡讲获得"+interview.name+"面试。":"")+
        (matched?"获与学术志向相符的教职。":"学术岗位未签约，本季转入专业研究岗位。");
      if (tour) {
        const f=s.faculty.find(f=>f.id===d.mentorId);
        if (f) {
          const old=f.skill[2]; f.skill[2]=Math.min(100,old+2);
          events.push(f.name+"指导巡讲入选者，指导能力 "+old+" → "+f.skill[2]+"。");
        }
      }
      recordPlacement(s,d,{term:s.term,matched,academic:matched,tour,destination,paper:manuscript,talk:seminar,interview:interview?.name||"",reason:outcome},events);
    }
  }
  function view(s) {
    const nextMarketTerm=s.term%2 ? s.term+1:s.term;
    const spring=s.term%2===0;
    const candidates=s.students.filter(d=>d.goal==="学术研究" && !d.placement && (d.marketDraft || d.progress>=80));
    const market=[...candidates,...s.alumni.filter(a=>a.awaitingMarket)].map(d=>({
      id:d.id,name:d.name,graduated:!!d.awaitingMarket,field:d.field,paper:d.marketDraft?.paper??null,
      prep:d.prep,coached:d.coached===s.term,draftTerm:d.marketDraft?.term??null,
      status:d.awaitingMarket?"已毕业 · 待签约":d.marketDraft?"秋季稿已定":spring?"达毕业线即可入场":"冲刺秋季定稿"
    }));
    return {...plan(s),nextMarketTerm,market,tracks};
  }
  root.Careers={prepare,plan,setCourse,pending,practice,learn,autumnDraft,graduate,professional,springMarket,view};
})(typeof globalThis!=="undefined"?globalThis:window);

;/* chair module */
/* Named faculty and their public, rolling academic records across the twenty departments. */
(function (root) {
  "use strict";
  const localId = "player", localName = "东岭大学";
  const fields = ["计量经济学", "劳动经济学", "发展经济学", "公共经济学", "产业组织", "国际经济学", "金融经济学", "经济史"];
  const family = Array.from("宋唐郑顾林俞江方周陶许钟陈赵彭乔燕陆段郭叶韩杨贺胡赖高马姜冯朱钱孟邵韦成沈何戴黄齐杨潘武蒋傅");
  const given = ["知行","望舒","亦青","初阳","闻溪","清越","思成","嘉树","书桐","云舟","向南","望之","思衡","明哲","黛宁","惟真","闻远","锦书","至简","梓言","彦霖","可唯","沅芷","向微","文心","景山","玉笙","南乔","疏影"];
  const tiers = [
    {tier:1,label:"青年经济学者",grant:1,reputation:2,description:"讲师或助理教授，近六学期有论文录用、承担至少两格教学或指导学生毕业。按最强单项与综合表现评选。"},
    {tier:2,label:"卓越经济学者",grant:2,reputation:4,description:"近六学期至少有一篇录用、四格教学或两人毕业。兼顾综合表现和最强单项，所有职级均可入选。"},
    {tier:3,label:"国际经济学会会士",grant:3,reputation:6,description:"副教授、教授或系主任，近六学期至少两篇录用且一篇质量达到 85。综合比较科研与整体表现。"}
  ];
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  const round = n => Math.round(n * 10) / 10;
  const who = f => f.scholarId || (f.alumId ? "alum-" + f.alumId : f.id);
  const schoolName = (s,id) => id === localId ? localName : s.rivals.find(r=>r.id===id)?.name || "";

  function draw(s,id,key,low,high) {
    let h=2166136261;
    for (const c of JSON.stringify([s.seed,id,key])) h=Math.imul(h^c.charCodeAt(0),16777619);
    h^=h>>>16; h=Math.imul(h,0x85ebca6b); h^=h>>>13;
    return low + (h>>>0) % (high-low+1);
  }

  function starter(s,r,index,w) {
    const id = "league-" + r.id + "-" + index;
    const kind = index%3;
    const specialty = [1,0,2][r.style];
    const focus = (specialty+kind)%3;
    const skill = [0,1,2].map(i=>clamp(Math.round(52+r.anchor*.26)+draw(s,id,"skill"+i,-8,15)+(focus===i?7:0)+(kind===2?3:0),52,98));
    const surname = family[draw(s,id,"surname",0,family.length-1)];
    let n = draw(s,id,"given",0,given.length-1);
    const names = new Set([...w.external,...s.faculty].map(f=>f.name));
    for(let attempt=0;attempt<given.length && names.has(surname+given[n]);attempt++) n=(n+1)%given.length;
    const member={id,schoolId:r.id,name:surname+given[n],role:["助理教授","副教授","教授"][kind],
      field:fields[draw(s,id,"field",0,fields.length-1)],skill,salary:kind+2+(Math.max(...skill)>90?1:0),
      protectedUntil:s.version>=6 && kind===0 ? s.term+draw(s,id,"initial-protection",2,5) : 0,
      joined:s.term,retire:s.term+draw(s,id,"retire",20-kind*6,52-kind*9),focus};
    if(s.chair8&&r.id==="r18"&&index===1){
      member.name=s.chair8.name==="顾嘉宁"?"乔静宜":"顾嘉宁";
      member.field="产业组织";
    }
    if(s.people) root.People.align(s,member);
    return member;
  }

  function ensure(s) {
    if (s.scholarWorld) return s.scholarWorld;
    const w=s.scholarWorld={external:[],records:{},serial:{},history:[],lastTerm:s.term-1,created:s.term,placements:{}};
    if(s.chair8) w.history.push({term:0,year:0,tier:2,label:tiers[1].label,scholarId:"f2",
      name:s.chair8.name,schoolId:"r18",school:"栖霞大学",prior:true,from:0,until:0,grant:0,reputation:0,
      reason:"赴任前在栖霞大学入选。个人称号随任，原校经费与声望不计入东岭。"});
    for (const r of s.rivals) {
      w.serial[r.id]=3;
      for(let i=0;i<3;i++) w.external.push(starter(s,r,i,w));
      // Legacy rival contracts already count towards staffing. Preserve their remaining terms.
      for (let i=0;i<r.hirings.length;i++) {
        const h=r.hirings[i];
        const alum=s.alumni.find(a=>a.academic && a.name===h.name && a.field===h.field && a.destination===r.name && !a.hired);
        const id=alum ? "alum-"+alum.id : "legacy-"+r.id+"-"+i;
        const role="副教授";
        h.scholarId=id;
        place(s,r,{id,name:h.name,field:h.field,role,skill:root.Talent.facultySkills(s,{id,role,alumId:alum?.id}),salary:h.salary,retire:s.term+h.left-1});
      }
    }
    // Only facts already recorded in a legacy save can contribute to its past evidence.
    for (const f of s.faculty) {
      const id=who(f);
      for (const p of s.papers.filter(p=>p.leadId===f.id && p.accepted>=s.term-6 && p.accepted<s.term && p.stage==="录用")) {
        const entry=evidence(w,id,p.accepted); entry.papers++; entry.best=Math.max(entry.best,p.quality);
      }
      for (const a of s.alumni.filter(a=>a.mentorId===f.id && a.term>=s.term-6 && a.term<s.term)) evidence(w,id,a.term).graduates++;
    }
    syncGraduates(s);
    return w;
  }

  function evidence(w,id,term) {
    const records = w.records[id] ||= [];
    const existing = records.find(x=>x.term===term);
    if(existing) return existing;
    const entry={term,courses:0,papers:0,best:0,graduates:0,advising:0};
    records.push(entry);
    return entry;
  }

  function place(s,r,person) {
    const w=ensure(s), id=who(person);
    const existing=w.external.find(f=>f.id===id);
    const fresh={id,name:person.name,field:person.field,role:person.role,skill:[...person.skill],salary:person.salary,
      retire:person.retire,schoolId:r.id,joined:s.term,focus:person.skill.indexOf(Math.max(...person.skill))};
    if(person.alumId || id.startsWith("alum-")) fresh.alumId=person.alumId||id.slice(5);
    if(person.developmentContract) fresh.developmentContract=person.developmentContract;
    fresh.protectedUntil=person.protectedUntil||0;
    if(s.people) root.People.link(s,person,fresh);
    if(existing) Object.assign(existing,fresh); else w.external.push(fresh);
    return id;
  }

  function detach(s,p) {
    const w=ensure(s), r=s.rivals.find(r=>r.id===p.schoolId);
    w.external=w.external.filter(f=>f.id!==p.id);
    if(!r) return;
    r.staff=Math.max(0,r.staff-1);
    r.hirings=r.hirings.filter(h=>h.scholarId!==p.id);
    r.anchor=Math.max(28,r.anchor-(Math.max(...p.skill)>=88?.85:.45));
  }

  function sign(s,id,f) {
    const w=ensure(s), p=w.external.find(x=>x.id===id && x.retire>s.term);
    if(!p||p.signedAway) return false;
    p.signedAway=s.term;
    f.scholarId=id; f.scholarOrigin=p.schoolId; f.scholarArrival=s.term+1; f.scholarOriginSince=p.joined;
    f.role=p.role; f.skill=[...p.skill]; f.retire=p.retire;
    root.People.link(s,p,f);
    if(p.developmentContract) f.developmentContract=p.developmentContract;
    const alum=s.alumni.find(a=>id==="alum-"+a.id);
    if(alum) {
      f.alumId=alum.id; alum.hired=true; alum.offered=true; alum.destination=localName;
      for(const c of s.candidates.filter(c=>c.alumId===alum.id && (c.status==="open" || c.status==="counter"))) {
        if(c.status==="counter") s.reserved=Math.max(0,s.reserved-c.offer.startup);
        c.hireId=f.id; c.status="hired";
      }
    }
    return true;
  }

  function finishMove(s) {
    const world=ensure(s);
    for(const person of world.external.filter(p=>p.signedAway===s.term))detach(s,person);
  }

  function transferBetweenRivals(s,person,buyer,fee,compensation,salary) {
    const original=ensure(s).external.find(p=>p.id===person.id && !p.signedAway);
    const seller=original&&s.rivals.find(r=>r.id===original.schoolId);
    if(!seller||seller===buyer||buyer.staff>=12||buyer.cash<fee+compensation+2*salary||original.retire<=s.term+2)return false;
    detach(s,original);seller.cash=round(seller.cash+compensation);
    buyer.cash=round(buyer.cash-fee-compensation);buyer.staff++;
    const id=place(s,buyer,{...original,salary,protectedUntil:Math.min(original.retire,s.term+6)});
    const moved=s.scholarWorld.external.find(p=>p.id===id);
    moved.joined=s.term+1;
    buyer.hirings.push({scholarId:id,name:moved.name,field:moved.field,salary,left:moved.retire-s.term});
    const alum=moved.alumId&&s.alumni.find(a=>a.id===moved.alumId);
    if(alum)alum.destination=buyer.name;
    return true;
  }

  function alumniReturn(s,c,f) {
    if(!c.alumId) return;
    const id="alum-"+c.alumId, p=ensure(s).external.find(x=>x.id===id);
    if (p) {
      sign(s,id,f);
    }
    f.scholarId=id;
  }

  function depart(s,f,r) {
    if(!r || f.retire<=s.term) return;
    const id=place(s,r,{...f,salary:f.salary+1,protectedUntil:Math.min(f.retire,s.term+6)});
    const entry=r.hirings.findLast(h=>!h.scholarId && h.name===f.name && h.field===f.field);
    if(entry) entry.scholarId=id;
    const a=f.alumId && s.alumni.find(a=>a.id===f.alumId);
    if(a) { a.hired=false; a.destination=r.name; }
  }

  function hireAtRival(s,r,c) {
    const w=ensure(s), id=c.alumId?"alum-"+c.alumId:"candidate-"+c.id;
    const entry=r.hirings.findLast(h=>h.name===c.name && h.field===c.field && !h.scholarId);
    if(!entry) return;
    const previous=w.external.find(f=>f.id===id);
    const skill=previous ? [...previous.skill] : root.Talent.facultySkills(s,c);
    if(previous) detach(s,previous);
    entry.scholarId=id;
    const person={...previous,id,name:c.name,field:c.field,role:previous?.role||c.role,skill,salary:entry.salary};
    root.People.link(s,c,person);
    entry.left=person.retire-s.term+1;
    place(s,r,person);
  }

  function expireRivalHire(s,h,r) {
    if(!h.scholarId) return;
    const w=ensure(s);
    w.external=w.external.filter(f=>f.id!==h.scholarId || f.schoolId!==r.id);
  }

  function syncGraduates(s) {
    const w=s.scholarWorld;
    for(const a of s.alumni) {
      if(!a.academic || a.hired || w.placements[a.id]) continue;
      const r=s.rivals.find(r=>r.name===a.destination);
      if(!r) continue;
      const id="alum-"+a.id;
      w.placements[a.id]=r.id;
      if(w.external.some(f=>f.id===id) || s.faculty.concat(s.pendingHires).some(f=>who(f)===id)) continue;
      const role="助理教授", salary=2, left=draw(s,id,"career",15,30);
      // A departmental placement already reported by the doctoral job market is an actual appointment.
      const alreadyReserved=w.placementHolds?.[a.id]===r.id;
      if(alreadyReserved) delete w.placementHolds[a.id];
      else r.staff++; // Previously signed appointments from v5 lacked a reservation.
      r.hirings.push({scholarId:id,name:a.name,field:a.field,salary,left});
      const person={id,alumId:a.id,name:a.name,field:a.field,role,salary,retire:s.term+left-1,skill:root.Talent.facultySkills(s,{id,role,alumId:a.id})};
      if(s.people) {
        root.People.link(s,a,person);
        r.hirings[r.hirings.length-1].left=person.retire-s.term+1;
      }
      place(s,r,person);
    }
  }

  function external(s) {
    return ensure(s).external.filter(f=>!f.signedAway&&f.retire>=s.term).map(f=>({...f,skill:[...f.skill],school:schoolName(s,f.schoolId)}));
  }

  function honours(s,id) {
    return ensure(s).history.filter(h=>h.scholarId===id).map(h=>({...h}));
  }

  function rows(s) {
    const w=ensure(s);
    const roster=s.faculty.map(f=>({person:f,schoolId:localId,incoming:false}));
    for(const p of w.external) if(!p.signedAway&&p.retire>=s.term) roster.push({person:p,schoolId:p.schoolId,incoming:false});
    for(const p of s.pendingHires) if(p.scholarOrigin) roster.push({person:p,schoolId:p.scholarOrigin,incoming:true});
    const result=roster.map(({person:p,schoolId,incoming})=>{
      const id=who(p), e={courses:0,papers:0,graduates:0,advising:0,best:0};
      for(const row of w.records[id] || []) {
        if(row.term<=w.lastTerm-6 || row.term>w.lastTerm) continue;
        for(const key of ["courses","papers","graduates","advising"]) e[key]+=row[key];
        e.best=Math.max(e.best,row.best);
      }
      const teaching=round(.82*p.skill[0]+Math.min(18,1.8*e.courses));
      const research=round(.82*p.skill[1]+.08*e.best+Math.min(10,e.papers*10/3));
      const mentoring=round(.82*p.skill[2]+Math.min(18,2.5*e.graduates+1.5*e.advising));
      const overall=round(.4*research+.3*teaching+.3*mentoring);
      const honors=honours(s,id).sort((a,b)=>b.tier-a.tier);
      return {id,name:p.name,field:p.field,role:p.role,schoolId,school:schoolName(s,schoolId),local:schoolId===localId,
        incoming,overall,teaching,research,mentoring,honor:honors[0]?.label||"",honors,
        evidence:e,since:(incoming?p.scholarOriginSince:p.scholarArrival)||p.joined||w.created,retire:p.retire,ranks:{}};
    });
    for(const dim of ["teaching","research","mentoring","overall"]) {
      result.sort((a,b)=>b[dim]-a[dim] || a.id.localeCompare(b.id));
      let rank=0;
      result.forEach((p,i)=>{if(!i || result[i-1][dim]!==p[dim]) rank=i+1; p.ranks[dim]=rank;});
    }
    for(const p of result) p.rank=p.ranks.overall;
    return result;
  }

  function grantAt(s,term) {
    const w=ensure(s);
    const payroll=term>s.term ? s.faculty.concat(s.pendingHires) : s.faculty;
    const active=new Set(payroll.filter(f=>term<=Math.min(f.retire,f.departAfter??Infinity)).map(who));
    const amounts=new Map();
    for(const h of w.history) if(h.from<=term && term<=h.until && active.has(h.scholarId)) amounts.set(h.scholarId,Math.max(amounts.get(h.scholarId)||0,h.grant));
    return [...amounts.values()].reduce((total,n)=>total+n,0);
  }

  function eligible(tier,row) {
    const {courses,papers,best,graduates}=row.evidence;
    if(tier===3) return ["副教授","教授","系主任"].includes(row.role) && papers>=2 && best>=85;
    if(tier===2) return papers>=1 || courses>=4 || graduates>=2;
    return ["助理教授","讲师"].includes(row.role) && (papers>=1 || courses>=2 || graduates>=1);
  }

  function merit(tier,row) {
    const best=Math.max(row.research,row.teaching,row.mentoring);
    if(tier===3) return .7*row.research+.3*row.overall;
    return tier===2 ? .65*row.overall+.35*best : .35*row.overall+.65*best;
  }

  function awardsBoard(s,table) {
    const chosen=s.scholarWorld.nomination;
    const candidates=table.filter(p=>p.local && !p.incoming && p.retire>=s.term).map(p=>{
      const eligibleTiers=tiers.filter(rule=>eligible(rule.tier,p)&&!p.honors.some(h=>h.tier>=rule.tier));
      return {id:p.id,name:p.name,role:p.role,tiers:eligibleTiers.map(r=>r.label),
        strength:Math.max(0,...eligibleTiers.map(r=>merit(r.tier,p))),evidence:p.evidence};
    }).filter(p=>p.tiers.length).sort((a,b)=>b.strength-a.strength||a.id.localeCompare(b.id));
    return {candidates,chosen:chosen?.term===s.term?chosen:null,open:!s.ended&&s.term%2===0&&s.interventions>0&&chosen?.term!==s.term};
  }
  function nominate(s,id) {
    const board=awardsBoard(s,rows(s)), candidate=board.candidates.find(c=>c.id===id);
    if(!board.open||!candidate)return {ok:false,message:"春季可用一次主任介入，推举一位已有参评实绩的本系学者。"};
    s.scholarWorld.nomination={term:s.term,id,name:candidate.name};s.interventions--;
    const message="已推举"+candidate.name+"参加本届人才评审。其他合资格者照常参评。";
    s.actionsLog.push(message);return {ok:true,message};
  }

  function elect(s,events) {
    const table=rows(s), year=s.term/2, granted=new Set(), names=[];
    for(const rule of [...tiers].reverse()) {
      const pool=table.filter(p=>p.retire>=s.term && !granted.has(p.id) && !p.honors.some(h=>h.tier>=rule.tier) && eligible(rule.tier,p));
      const nominee=s.scholarWorld.nomination;
      const points=p=>merit(rule.tier,p)+(nominee?.term===s.term && nominee.id===p.id && p.local ? 1.4 : 0);
      pool.sort((a,b)=>points(b)-points(a) || b.overall-a.overall || a.id.localeCompare(b.id));
      const p=pool[0]; if(!p) continue;
      const e=p.evidence;
      const reason="近六学期录用 "+e.papers+" 篇（最高质量 "+e.best+"），承担教学 "+e.courses+" 格，指导 "+e.graduates+" 人毕业；综合 "+p.overall+" 分。";
      const record={term:s.term,year,tier:rule.tier,label:rule.label,scholarId:p.id,name:p.name,schoolId:p.schoolId,school:p.school,
        from:s.term+1,until:s.term+6,grant:rule.grant,reputation:rule.reputation,reason};
      s.scholarWorld.history.push(record); granted.add(p.id); names.push(p.name+"（"+rule.label+"）");
      root.People.titleAwarded(s,p.id);
      if(p.local) {
        const delta=root.ChairOffice.adjustReputation(s,rule.reputation,p.name+"获评"+rule.label);
        events.unshift(p.name+"获评「"+rule.label+"」，本系声望 +"+delta+"。下一学期起六学期内，在岗期间每学期配套拨款 "+rule.grant+"。");
      } else {
        const r=s.rivals.find(r=>r.id===p.schoolId);
        if(r) r.anchor=clamp(r.anchor+.16*rule.reputation,28,98);
      }
    }
    events.push("第 "+year+" 年学者荣誉公布："+(names.join("、")||"本届各奖项暂缺")+"。完整名单可在学者榜查看。");
  }

  function recordExternal(s,p) {
    const w=s.scholarWorld, e=evidence(w,p.id,s.term), key="term"+s.term;
    const teaching=p.focus===0?2:1;
    e.courses=draw(s,p.id,key+"class",0,99)<76?teaching:Math.max(0,teaching-1);
    e.advising=Number(draw(s,p.id,key+"advising",0,99)<(p.focus===2?87:40));
    e.graduates=Number(e.advising>0 && draw(s,p.id,key+"graduate",0,99)<22+(p.skill[2]-70)*.4);
    const contract=p.developmentContract;
    if(contract && s.term>=contract.start && s.term<=contract.until && contract.last!==s.term) {
      const researchSlots=Math.max(0,3-e.courses-e.advising);
      const assigned=[e.courses,researchSlots,e.advising];
      for(let axis=0;axis<assigned.length;axis++) {
        const room=contract.ceilings[axis]-p.skill[axis];
        if(!assigned[axis] || room<=0) continue;
        const delta=Math.min(room,assigned[axis]+(room>=12?1:0));
        p.skill[axis]+=delta; contract.gains[axis]+=delta;
      }
      contract.last=s.term;
      contract.note=schoolName(s,p.schoolId)+"按在岗排课、科研与指导投入完成培养。";
    }
    const paidBelow=p.salary+1<((p.role==="教授"?5:p.role==="副教授"?4:2)+(honours(s,p.id).length?1:0));
    p.retentionStreak=paidBelow?(p.retentionStreak||0)+1:0;
    p.retentionStatus=p.retentionStreak>=2?"思迁":p.retentionStreak?"观望":"稳固";
    p.retentionReason=paidBelow?"期薪持续低于相近岗位参考薪资。":"近期薪资与岗位参考区间相符。";
    const chance=10+(p.skill[1]-60)*.36+(p.focus===1?12:0);
    if(draw(s,p.id,key+"paper",0,99)<chance) {
      e.papers=1; e.best=clamp(Math.round(p.skill[1]*.65)+draw(s,p.id,key+"journal",10,39),48,99);
    }
  }

  function settle(s,events,beforeTraining) {
    const w=ensure(s);
    if(w.lastTerm>=s.term) return;
    const prior=beforeTraining?.students || s.students.map(d=>({mentor:d.mentorId}));
    for(const f of s.faculty) {
      const e=evidence(w,who(f),s.term);
      e.courses=f.slots.filter(x=>x==="teach").length;
      e.advising=Number(f.slots.includes("mentor") && prior.some(d=>d.mentor===f.id));
      e.graduates=s.alumni.filter(a=>a.term===s.term && a.mentorId===f.id).length;
      const accepted=s.papers.filter(p=>p.leadId===f.id && p.stage==="录用" && p.accepted===s.term);
      e.papers=accepted.length; e.best=Math.max(0,...accepted.map(p=>p.quality));
    }
    // A scholar stays on the old institution's roster and payroll through their last term.
    const atRivals=w.external.filter(f=>!f.signedAway&&f.retire>=s.term).concat(s.pendingHires.filter(f=>f.scholarOrigin).map(f=>({...f,id:who(f),schoolId:f.scholarOrigin,focus:f.skill.indexOf(Math.max(...f.skill))})));
    for(const p of atRivals) {
      recordExternal(s,p);
      const amount=Math.max(0,...honours(s,p.id).filter(h=>h.from<=s.term && s.term<=h.until).map(h=>h.grant));
      const r=s.rivals.find(r=>r.id===p.schoolId);
      if(r && amount) r.cash=clamp(r.cash+amount,0,60);
    }
    w.lastTerm=s.term;
    for(const id of Object.keys(w.records)) {
      w.records[id]=w.records[id].filter(x=>x.term>s.term-6);
      if(!w.records[id].length) delete w.records[id];
    }
    if(s.term%2===0) elect(s,events);
    syncGraduates(s);
    w.external=w.external.filter(p=>p.retire>s.term);
    if(s.term%2===0) for(const r of s.rivals) {
      let count=w.external.filter(p=>p.schoolId===r.id).length;
      while(count<Math.min(3,r.staff)) { w.external.push(starter(s,r,w.serial[r.id]++,w)); count++; }
    }
  }

  function view(s) {
    const w=ensure(s),table=rows(s);
    return {rows:table,awardBoard:awardsBoard(s,table),history:[...w.history].sort((a,b)=>b.term-a.term || b.tier-a.tier).map(h=>({...h})),
      tiers:tiers.map(t=>({...t})),grant:grantAt(s,s.term),nextTerm:s.term%2?s.term+1:s.term};
  }

  root.Scholars={ensure,view,external,honours,finishMove,transferBetweenRivals,nominate,sign,place,depart,hireAtRival,alumniReturn,expireRivalHire,settle,grantAt};
})(typeof globalThis!=="undefined"?globalThis:window);

;/* chair module */
/* Academic employment market. Job files and negotiations are fixed for the year. */
(function (root) {
  "use strict";
  const fields = ["劳动经济学","国际经济学","金融经济学","发展经济学","计量经济学","经济史","产业组织","公共经济学"];
  const surnames = ["方","吴","陈","王","韦","傅","宋","高","蔡","任","秦","段","余","尹","石","杨","吕","裴","庄","俞","欧阳","施","马","易"];
  const names = ["沐清","文澜","和光","嘉树","时安","景初","禾音","明谦","映雪","昭宁","星言","思源","舒扬","明川","一然","知遥","庭越","婉仪","修远","予禾","澜心","成蹊","楚宁","立言","启明","昭文","晋安","知予","怀真"];
  const measures = ["课堂教学","独立研究","博士指导"];
  const work = ["teach","research","mentor"];
  const limit = (value, low, high) => Math.min(high,Math.max(low,value));
  const round = value => Math.round(value*10)/10;

  function sample(s,id,key,low,high) {
    let hash = 2166136261;
    for (const ch of JSON.stringify([String(s.seed),id,key])) hash = Math.imul(hash ^ ch.charCodeAt(0),16777619);
    hash ^= hash >>> 16;
    hash = Math.imul(hash,0x85ebca6b);
    return low + ((hash ^ (hash >>> 13)) >>> 0) % (high-low+1);
  }

  function bestEmployer(s,c,schools){
    let score=-Infinity, winner;
    for(const r of schools){
      const p=root.Game.initiative(s,r);
      const fit=c.skill[p.axis]*.55+(c.ceilings?.[p.axis]??c.skill[p.axis])*.45;
      const utility=fit+Math.min(4,r.cash/8)+(p.priority?2:0)+
        sample(s,c.id,"search-"+r.id+"-"+Math.ceil(s.term/2),0,11);
      if(utility>score){score=utility;winner=r;}
    }
    return winner;
  }
  function bidAt(s,c){
    if(c.alumId)return null;
    const premium=Math.max(...c.skill)>=80||Math.max(...c.ceilings)>=95?1:0;
    const fee=c.fee+premium;
    const schools=s.rivals.filter(r=>r.staff<12&&r.cash>=fee+2*c.salary&&r.name!==c.school);
    const bidder=bestEmployer(s,c,schools);
    if(!bidder)return null;
    const axis=root.Game.initiative(s,bidder).axis;
    const add=premium&&s.v6Difficulty==="pressure"&&c.ceilings[axis]>=95&&bidder.cash>=fee+2*c.salary+1?1:0;
    return {id:bidder.id,premium:premium+add};
  }
  function competition(s,c,isFresh,external,legacy){
    if(legacy||c.alumId&&isFresh)return {bidder:"",premium:0};
    const bid=isFresh?(c.rivalBid===undefined?bidAt(s,c):c.rivalBid):null;
    const r=s.rivals.find(r=>r.id===(external?c.schoolId:isFresh?bid?.id:c.opponentId));
    let premium=0;
    if(r&&external&&c.retentionStatus!=="思迁"&&r.cash>=7){
      const axis=root.Game.initiative(s,r).axis;
      if(c.skill[axis]>=84&&c.retentionStatus!=="观望")premium=1;
    }else if(r&&!external&&r.staff<12&&r.cash>=((c.fee||1)+2*c.salary+(bid?.premium||1))){
      premium=isFresh?bid.premium:1;
    }
    const bidder=premium?r.name:"";
    return {bidder,premium};
  }
  function hireNote(r,c){
    if(r.lastCampaign)r.lastCampaign.move+=" · 签下"+c.name;
  }
  function newCohort(s, year) {
    const used = new Set([...s.faculty,...s.students,...s.candidates,...s.alumni,...root.Scholars.external(s)].map(p=>p.name));
    const population = s.rivals;
    const firstSchool = sample(s,year,"schools",0,population.length-1);
    const firstField = sample(s,year,"fields",0,fields.length-1);
    const rotation = sample(s,year,"focus",0,2);
    const files = Array.from({length:6},(_,i)=>{
      const id = "fresh-"+year+"-"+i;
      let name, attempt=0;
      do {
        name=surnames[sample(s,id,"surname"+attempt,0,surnames.length-1)] + names[sample(s,id,"name"+attempt,0,names.length-1)];
        attempt++;
      } while (attempt<50 && used.has(name));
      used.add(name);
      const focus = (rotation+i)%3;
      const skill = measures.map((axis,j)=>sample(s,id,axis,55,74)+(focus===j?9:0));
      const ceilings = skill.map((v,j)=>Math.min(100,v+sample(s,id,"ceiling"+j,6,19)+(focus===j?5:1)));
      const salary = sample(s,id,"salary",1,2);
      return {id,name,field:fields[(firstField+3*i)%fields.length],school:population[(firstSchool+i*7)%population.length].name,
        role:"助理教授",focus,skill,ceilings,salary,fee:sample(s,id,"startup",1,3),scouted:false,finished:false};
    });
    // A home candidate shares the original student identity and must hold the degree before signing.
    const eligible = [...s.alumni.filter(a=>a.awaitingMarket), ...s.students.filter(d=>d.progress>=85 && !d.placement)]
      .filter(d=>d.goal==="学术研究" && !d.hired && !d.placement).slice(0,2);
    eligible.forEach((d,i)=>{
      const c=files[5-i], traits=d.graduateTraits||d.traits||d.initialTraits||{};
      c.id="alum-"+d.id;c.alumId=d.id;c.name=d.name;c.field=d.field;c.school="东岭大学";
      c.skill=[traits.feedback||64,traits.originality||67,traits.methods||65].map(n=>Math.round(limit(n,45,90)));
      c.ceilings=c.skill.map((n,j)=>Math.min(100,n+sample(s,c.id,"homegrowth"+j,7,18)));
    });
    for(const c of files){root.People.profile(s,c,"candidate");c.rivalBid=bidAt(s,c);}
    return files;
  }

  function office(s) {
    const year=Math.ceil(s.term/2);
    if (!s.mobilityOffice || s.mobilityOffice.year!==year)
      s.mobilityOffice={year,fresh:newCohort(s,year),bids:{},settled:false};
    return s.mobilityOffice;
  }

  function resources(s) {
    const openSeats=Math.max(0,12-s.faculty.length-s.pendingHires.length);
    const availableCash=round(s.cash-s.reserved-(s.lecturer?(s.discount?4:6):0));
    let reason="";
    if (s.ended || s.term>=50) reason="本届任期内已无后续到岗学期。";
    else if (s.frozenSince) reason="财务整改中，新聘岗位冻结。";
    else if (!openSeats) reason="12 个教职岗位已满（含已签约待到岗人员）。";
    return {openSeats,availableCash,reason};
  }

  function assessment(s, c) {
    const current=["试讲中对概念误解的回应","求职论文与独立识别设计","模拟指导中给学生的反馈"];
    return [...c.skill,Math.max(...c.ceilings)].map((actual,j)=>{
      const axis=j===3?"发展潜质":measures[j];
      const broad=actual+sample(s,c.id,"broad"+j,-7,7);
      const close=actual+sample(s,c.id,"visit"+j,-3,3);
      let low=limit(broad-12,0,100),high=limit(broad+12,0,100);
      if (c.scouted) { low=Math.max(low,close-6); high=Math.min(high,close+6); }
      const level=(c.scouted?close:broad);
      const evidence=j===3
        ? (level>=88?"从两版求职稿可见，能独立吸收反馈并开辟新问题。":level>=76?"修改稿解决了核心质疑，独立开拓的能力还有待观察。":"修改主要集中于局部论证，长期成长仍待观察。")
        : current[j]+(level>=79?"有明确优势。":level>=67?"达到入职预期。":"仍需在岗练习。");
      return {label:axis,low,high,evidence};
    });
  }

  function externalTerms(s,c,honors) {
    const best=Math.max(...c.skill), grade=c.role==="教授"?2:c.role==="副教授"?1:0;
    const fee=limit(5+Math.round((best-75)/3)+grade*2+Math.min(3,honors.length*2),5,23);
    const salary=limit(Math.round(c.salary||3),2,7);
    return {suggestedFee:fee,suggestedSalary:salary,minFee:Math.max(3,fee-4),maxFee:fee+7,
      minSalary:Math.max(1,salary-1),maxSalary:salary+2,termsLeft:c.retire-s.term};
  }

  function parallelBids(s,c) {
    const alumId=c.alumId||(c.id.startsWith("alum-")?c.id.slice(5):null);
    return alumId ? s.candidates.filter(b=>b.alumId===alumId && (b.status==="open"||b.status==="counter")) : [];
  }

  function reservedFor(bids) {
    return bids.reduce((sum,b)=>sum+(b.status==="counter"?(b.offer?.startup||0):0),0);
  }

  function compensation(c,term) {
    const remaining=Math.max(0,Math.min(c.protectedUntil||0,c.retire||Infinity)-term+1);
    return Math.min(3,Math.ceil(remaining/2));
  }

  function contact(s,c) {
    const base={...c,kind:"applicant",school:c.competitor?"主动应聘 · "+c.competitor+"亦在洽谈":"主动应聘",
      skill:root.Talent.facultySkills(s,c),scouted:!!c.interviewed,fee:1,
      retire:root.People.profile(s,c,"candidate").retireTerm};
    return base;
  }

  function marketRow(s,c,isFresh,budget) {
    const book=office(s), bid=book.bids[c.id]||{};
    const active=c.kind==="applicant", external=!active&&!isFresh;
    const year=Math.ceil(s.term/2), spring=s.term%2===0;
    const honors=external?root.Scholars.honours(s,c.id):[];
    const retire=c.retire ?? root.People.profile(s,c,"candidate").retireTerm;
    const terms=external?externalTerms(s,c,honors):{
      suggestedFee:c.fee,suggestedSalary:c.salary,minFee:0,maxFee:active?8:c.fee+5,minSalary:1,maxSalary:active?6:c.salary+2,
      termsLeft:Math.min(50-s.term,retire-s.term)};
    const compensationDue=external?compensation(c,s.term):0;
    const arrival=s.term+(isFresh&&!spring?2:1);
    const payTerms=limit(Math.min(terms.termsLeft,51-arrival),0,4);
    let scholarGrantDue=0;
    for(let t=arrival;t<arrival+payTerms;t++){
      scholarGrantDue+=Math.max(0,...honors.filter(h=>h.from<=t&&t<=h.until).map(h=>h.grant));
    }
    const legacy=active&&c.status==="counter"&&c.offer&&!bid.status;
    const releasedReservation=active?(legacy?c.offer.startup:0):reservedFor(parallelBids(s,c));
    const status=bid.status||(active?({hired:"signed",lost:"closed"}[c.status]||c.status):"open");
    const open=status==="open"||status==="counter";
    const needsVisit=external&&!bid.visited;
    let blocked="";
    if(!open) blocked=status==="signed"?"已签约，不能重复聘用。":"本年度谈判已结束。";
    else if(arrival>50) blocked="本届任期内已无可到岗学期。";
    else if(retire<arrival) blocked="到岗前已达本职级退休年龄。";
    else if(isFresh&&!spring) blocked="春季开放正式报价，秋季可先考察。";
    else if(isFresh&&c.alumId&&!s.alumni.some(d=>d.id===c.alumId&&d.awaitingMarket&&!d.placement)) blocked="本人须正式毕业且仍在学术求职季，才能接受本系教职。";
    else if(external&&terms.termsLeft<=2) blocked="可在岗学期不足三期，本次不接受调任。";
    else if(budget.reason) blocked=budget.reason;
    else if(needsVisit&&s.interventions<=0) blocked="首次邀谈在职学者需要 1 次主任介入。";
    else if(budget.availableCash+releasedReservation<terms.minFee+compensationDue) blocked="可用经费不足以支付签约补助及原校补偿。";
    const strength=limit((s.reputation-44)/18,-1.5,2.5);
    const willingness=external&&c.retentionStatus==="思迁"?1:external&&c.retentionStatus==="观望"?.5:0;
    const {bidder,premium}=competition(s,c,isFresh,external,legacy);
    const bidNote=premium?bidder+(external?"有意挽留":"参与竞聘")+"，签约门槛提高 "+premium+" 点，已计入报价预估。":"";
    const base=terms.suggestedFee+2*terms.suggestedSalary-willingness+premium;
    const low=base-1-strength,high=base+2-strength;
    const inspected=!!c.scouted;
    const threshold=low+sample(s,c.id,"priorities"+year,0,30)/10;
    const lower=bid.floor??(inspected&&threshold>=(low+high)/2?(low+high)/2:low);
    const upper=bid.floor??(inspected&&threshold<(low+high)/2?(low+high)/2:high);
    const canScout=!external&&!s.ended&&!inspected&&open&&arrival<=50&&s.interventions>0;
    const dossier=active?root.Talent.dossier(s,c,"faculty"):null;
    const wantsResearch=c.preference==="研究时间"||(!active&&c.skill.indexOf(Math.max(...c.skill))===1);
    const maxRelief=legacy?Math.min(4,50-s.term):wantsResearch?Math.max(0,Math.min(2,51-arrival,terms.termsLeft)):0;
    return {id:c.id,kind:active?"applicant":isFresh?"fresh":"external",name:c.name,role:c.role,field:c.field,school:c.school,
      ...terms,bidder,premium,willingness,status,blocked,counter:bid.counter||c.counter||"",lastOffer:bid.last||(legacy?{salary:c.offer.salary,fee:c.offer.startup,relief:c.offer.relief}:null),
      scouted:inspected,canScout,needsVisit,legacy,compensation:compensationDue,maxRelief,arrival,
      scoutReason:inspected?"试讲与面谈已归档。":!open?"此次求职已经结束。":"考察消耗 1 次主任介入。",
      ...(external?{skill:[...c.skill],observations:[],notes:bidNote+"留任意愿 · "+(c.retentionStatus||"稳固")+"。"+(c.retentionReason||"暂无持续性薪资缺口记录。")+" 岗位保护"+(compensationDue?"到 "+root.Game.date(c.protectedUntil)+"，原校应收 "+compensationDue+" 单位。":"已结束，原校补偿为零。")}:
        {observations:active?(dossier?.observations||[]):assessment(s,c),notes:bidNote+(active?(dossier?.source||"本人直接投递材料。"):(c.alumId?"本系博士 · 学术志向。":"应届求职材料。")+"六个在岗学期内按实际分工成长。")}),
      responseLow:lower,responseHigh:upper,releasedReservation,payTerms,scholarGrantDue};
  }

  function previewRow(row,bid,mobility) {
    const fee=Number(bid.fee),salary=Number(bid.salary),relief=Number(bid.relief||0),comp=row.compensation||0;
    let blocked=row.blocked;
    if (![fee,salary,relief].every(Number.isInteger)||fee<row.minFee||fee>row.maxFee||salary<row.minSalary||salary>row.maxSalary||relief<0||relief>(row.maxRelief||0)) blocked="请在允许范围内拟定聘约。";
    else if (!blocked && mobility.availableCash+row.releasedReservation<fee+comp) blocked="可用经费不足以支付当日两项款项。";
    const total=fee+2*salary+relief;
    const twoYearCost=fee+comp+row.payTerms*salary;
    return {label:total>=row.responseHigh?"把握较高":total<row.responseLow?"把握较低":"仍有变数",
      today:fee+comp,termCost:salary,twoYearCost,payTerms:row.payTerms,scholarGrantDue:row.scholarGrantDue,netCost:twoYearCost-row.scholarGrantDue,blocked};
  }

  function view(s) {
    const book=office(s),budget=resources(s);
    const external=root.Scholars.external(s).map(c=>marketRow(s,c,false,budget));
    const fresh=book.fresh.map(c=>marketRow(s,c,true,budget));
    const trainees=s.faculty.filter(f=>f.developmentContract).map(f=>{
      const d=f.developmentContract;
      return {id:f.scholarId||f.id,name:f.name,remaining:Math.max(0,d.until-s.term+1),gains:[...d.gains],lastNote:d.note};
    });
    return {year:book.year,spring:s.term%2===0,...budget,external,fresh,trainees,applicants:s.candidates.filter(c=>!c.alumId||c.status==="counter"||!root.Scholars.external(s).some(x=>x.alumId===c.alumId)).map(c=>marketRow(s,contact(s,c),false,budget))};
  }

  function faculty(c,salary,s,isFresh) {
    const f={id:c.id,scholarId:c.id,name:c.name,field:c.field,role:c.role,salary,skill:[...c.skill],
      slots:["teach","research","mentor"],reliefUntil:0,alumId:c.alumId||null,lockedSlots:[],overload:0};
    root.People.link(s,c,f);
    if (isFresh) f.developmentContract={start:s.term+1,until:s.term+6,gains:[0,0,0],ceilings:[...c.ceilings],
      last:0,note:"到岗后按实际排班成长。指导训练需要名下有博士生。"};
    return f;
  }

  function act(s,type,a) {
    if(type==="marketNominate")return root.Scholars.nominate(s,a.id);
    if(type==="marketRetention")return root.ChairOffice.retain(s,a.id,a.choice);
    const book=office(s),bud=resources(s), applicant=s.candidates.find(c=>c.id===a.id);
    const c=book.fresh.find(x=>x.id===a.id)||root.Scholars.external(s).find(x=>x.id===a.id)||(applicant&&contact(s,applicant));
    if (!c||s.ended) return {ok:false,message:"这位学者已离开当前市场。"};
    const isFresh=book.fresh.includes(c),row=marketRow(s,c,isFresh,bud);
    if (type==="marketScout") {
      if (!row.canScout) return {ok:false,message:row.scoutReason};
      if(applicant)return root.Game.act(s,"interview",{id:c.id});
      c.scouted=true;s.interventions--;
      const message="听取"+c.name+"的求职报告，能力与发展潜质区间已缩小。";
      s.actionsLog.push(message);return {ok:true,message};
    }
    if (type!=="marketOffer") return {ok:false,message:"无法识别的市场操作。"};
    const quote=previewRow(row,a,bud);
    if (quote.blocked) return {ok:false,message:quote.blocked};
    const fee=Number(a.fee),salary=Number(a.salary),relief=Number(a.relief||0),total=fee+2*salary+relief;
    if(row.legacy)return root.Game.act(s,"offer",{id:c.id,salary,startup:fee,relief});
    const strength=limit((s.reputation-44)/18,-1.5,2.5);
    const prior=book.bids[c.id];
    const threshold=prior?.floor??(row.suggestedFee+2*row.suggestedSalary-row.willingness+row.premium-1-strength+sample(s,c.id,"priorities"+book.year,0,30)/10);
    const source=row.kind==="external"&&s.rivals.find(r=>r.id===c.schoolId);
    const receipt={kind:isFresh?"fresh":applicant?"applicant":"transfer",term:s.term,arrival:s.term+1,
      sourceSchoolId:source?.id||null,fee,compensation:row.compensation,salary,relief};
    let status,message,floor,counter="";
    if(total>=threshold){
      const f=faculty(c,salary,s,isFresh);
      if(isFresh)f.developmentContract.publicFile=row.observations.map(o=>o.label+" "+o.low+"–"+o.high).join("，");
      if(source){
        if(!root.Scholars.sign(s,c.id,f))return {ok:false,message:"原校名册已经改变，请重新查看。"};
        source.cash=round(source.cash+row.compensation);
        f.protectedUntil=Math.min(f.retire,s.term+6);
      }
      if(applicant){applicant.hireId=f.id;applicant.status="hired";f.dossier=root.Talent.dossier(s,applicant,"faculty");}
      if(isFresh&&c.alumId){
        const alum=s.alumni.find(d=>d.id===c.alumId);
        const placement={term:s.term,matched:true,academic:true,tour:false,destination:"东岭大学",reason:"正式毕业后接受本系应届教职。"};
        Object.assign(alum,{hired:true,awaitingMarket:false,matched:true,academic:true,destination:placement.destination,placement});
        const result=s.ledger.outcomes.find(d=>d.id===c.alumId);
        if(result)Object.assign(result,{academic:true,matched:true,destination:placement.destination,placement:{...placement}});
      }
      f.v6Deal=receipt;
      f.v6PublicFile=row.observations.map(o=>o.label+" "+o.low+"–"+o.high+"，"+o.evidence).join(" ")||c.school+" · "+c.role;
      if(relief){
        f.reliefUntil=s.term+relief;f.slots[1]="research";
        s.promises.push({id:"hire-relief-"+s.term+"-"+f.id,kind:"relief",person:f.id,name:f.name,text:"每学期保留一格研究时间",due:f.reliefUntil,status:"履行中"});
      }
      s.pendingHires.push(f);s.cash=round(s.cash-quote.today);status="signed";
      message=c.name+"已签约。付本人 "+fee+"、原校补偿 "+row.compensation+"，下学期到岗，期薪 "+salary+"。";
    }else if(!prior&&threshold-total<=3){
      status="counter";floor=Math.ceil(threshold);
      if(applicant)applicant.status="v6counter";
      counter="还差 "+(floor-total)+" 单位条件，可在本学期修改一次。每加 1 单位期薪抵 2 单位签约补助。";
      message=c.name+"提出还价。"+counter;
    }else{
      status="closed";message=c.name+"婉拒本次聘约，本年度谈判结束。";
      if(applicant)applicant.status="lost";
    }
    if(row.needsVisit)s.interventions--;
    book.bids[c.id]={status,floor,counter,last:{fee,salary,relief},visited:true,term:s.term};
    s.actionsLog.push(message);return {ok:true,message};
  }

  function train(s,events,beforeStudents=s.students) {
    for (const f of s.faculty) {
      const d=f.developmentContract;
      if (!d||s.term<d.start||s.term>d.until||d.last===s.term) continue;
      d.last=s.term;
      const notes=[];
      for (let axis=0;axis<3;axis++) {
        const slots=f.slots.filter(k=>k===work[axis]).length;
        if (!slots || (axis===2&&!beforeStudents.some(x=>(x.mentor||x.mentorId)===f.id))) continue;
        const room=d.ceilings[axis]-f.skill[axis];
        if (room<=0) continue;
        const delta=Math.min(room,slots+(room>=12?1:0));
        f.skill[axis]+=delta;d.gains[axis]+=delta;
        notes.push(measures[axis]+" +"+delta+"（"+slots+" 格"+(axis===2?"且有在读学生":"")+"）");
      }
      d.note=notes.length?notes.join("、"):"本学期的安排没有带来新的能力增长。";
      events.push(f.name+"的青年培养记录："+d.note+(s.term===d.until?"，六学期培养期结束。":""));
      if(s.term===d.until){
        const review=root.FacultyPromotion.view(s).cases.find(c=>c.id===f.id);
        if(review){
          const progress=review.routes.map(r=>r.label+"："+r.detail).join("；");
          f.probationReview={term:s.term,progress};
          events.push(f.name+"完成首聘复核，可以继续任教。"+progress+"。符合任一路径即可在下个开放春季申报。");
        }
      }
    }
  }

  function settleSpring(s,events) {
    root.Scholars.finishMove(s);
    const book=office(s);
    for(const [id,bid] of Object.entries(book.bids)){
      if(bid.status!=="counter"||bid.term>s.term||!bid.term)continue;
      bid.status="closed";bid.counter="本学期报价窗口已结束。";
      const candidate=s.candidates.find(c=>c.id===id&&c.status==="v6counter");
      if(candidate)candidate.status="lost";
    }
    if (s.term%2) return;
    if (book.settled) return;
    book.settled=true;
    if(s.term%4===0&&s.term<50){
      const candidates=root.Scholars.external(s).filter(p=>p.retire>s.term+6 && s.term-p.joined>=3 && !book.bids[p.id]?.status);
      candidates.sort((a,b)=>Number(b.retentionStatus==="思迁")-Number(a.retentionStatus==="思迁")||
        sample(s,a.id,"rival-market-"+s.term,0,65535)-sample(s,b.id,"rival-market-"+s.term,0,65535));
      for(const person of candidates){
        const terms=externalTerms(s,person,root.Scholars.honours(s,person.id));
        const fee=terms.suggestedFee,comp=compensation(person,s.term),salary=terms.suggestedSalary+1;
        const buyers=s.rivals.filter(r=>r.id!==person.schoolId&&r.staff<12&&r.cash>=fee+comp+2*salary);
        if(!buyers.length)continue;
        const buyer=bestEmployer(s,person,buyers);
        if(root.Scholars.transferBetweenRivals(s,person,buyer,fee,comp,salary)){
          hireNote(buyer,person);
          events.push(person.name+"将在下学期从"+person.school+"转任"+buyer.name+"。安家费 "+fee+"，原校补偿 "+comp+"。");
          break;
        }
      }
    }
    const files=book.fresh.filter(c=>!c.alumId && book.bids[c.id]?.status!=="signed")
      .sort((a,b)=>Math.max(...b.skill)-Math.max(...a.skill)||a.id.localeCompare(b.id));
    const placed=[];
    for (const c of files) {
      const schools=s.rivals.filter(r=>r.staff<12&&r.cash>=c.fee+2*c.salary&&r.name!==c.school);
      if (!schools.length) continue;
      const bid=c.rivalBid===undefined?bidAt(s,c):c.rivalBid;
      const first=schools.find(r=>r.id===bid?.id&&r.cash>=c.fee+2*c.salary+bid.premium);
      const dest=first||bestEmployer(s,c,schools);
      hireNote(dest,c);
      const f=faculty(c,c.salary,s,true);
      root.Scholars.place(s,dest,f);
      dest.staff++;dest.cash=round(dest.cash-c.fee-(first?bid.premium:0));
      dest.hirings.push({scholarId:c.id,name:c.name,field:c.field,salary:c.salary,left:f.retire-s.term});
      dest.anchor=Math.min(92,dest.anchor+.22);
      placed.push(c.name+" → "+dest.name);
    }
    if (placed.length) events.push("本届应届博士教职签约："+placed.join("、")+"。入职后可在学者榜查到。");
  }

  root.AcademicMarket={view,act,previewRow,train,settleSpring,compensation};
})(typeof globalThis!=="undefined"?globalThis:window);

;/* chair module */
/* Evidence-based career records. No awards alter the simulation or its random stream. */
(function(root){
  "use strict";
  const routes = [
  {
    "id": "keys",
    "title": "把钥匙交给下一任",
    "style": "平安交班",
    "condition": "完成五届正式评估，第五届过当局续任线，并通过所有已经到期的财务审查。",
    "choice": "适合初次上任。每届先保住一件眼前要紧的事，再给下一届留下一项能接着做的工作。"
  },
  {
    "id": "alumni",
    "title": "当年的学生，今天的同事",
    "style": "系友回流",
    "condition": "同一位本系博士毕业后实际赴外校任教，后来回聘到岗，并在本系晋升。",
    "choice": "帮学生找到合适的教职，留意毕业后的发展。等系里有空缺，再决定愿意拿出多少薪资与研究时间请这位校友回来。"
  },
  {
    "id": "teaching",
    "title": "黑板还热着",
    "style": "本科教学",
    "condition": "至少两届正式评估的本科教学分项在二十个系中进入前三。用封存成绩排名，同分并列。",
    "choice": "把能上好大课的老师留在课堂。研究有返修截止时，可以动用机动经费聘代课，把课位与授课质量一起保住。"
  },
  {
    "id": "journals",
    "title": "编辑部的老熟人",
    "style": "持续科研",
    "condition": "至少两个不同的五年周期，各有一篇不同的论文以本系教师为主笔，在其本系任内被综合顶刊正式录用。",
    "choice": "需要让第二批论文也有足够的主笔时间。第一篇好稿正在外审时，就要决定谁来写下一篇。"
  },
  {
    "id": "transfer",
    "title": "这笔安家费，值了",
    "style": "在职引才",
    "condition": "向一位外校在职学者支付安家费，同时向原校支付转任补偿。此人到岗后在本系主笔获综合顶刊录用，并以主导师身份带出至少一位毕业生。",
    "choice": "挑一位既能做研究又愿意带学生的人。签完合同，还要给这位新同事留出研究和指导时间。"
  },
  {
    "id": "rookies",
    "title": "春招留下的两把椅子",
    "style": "应届博士培养",
    "condition": "从应届博士市场签下两位不同的新人。两人在本系实际到岗，并分别凭不同路线完成首次校内晋升。可以分年招聘。",
    "choice": "同一轮面试里，试讲最清楚的人和论文最有意思的人各有可取之处。留下合适的教席，也给两人安排不同的第一学年。"
  },
  {
    "id": "placements",
    "title": "毕业照寄往三种地址",
    "style": "博士生职业发展",
    "condition": "至少六位不同的本系博士毕业生，首份工作各自符合入学志向。高校学术、公共政策和业界研究三类各至少两人。",
    "choice": "把同样宝贵的指导格分给三种准备。想做政策的学生需要把建议讲清楚，想进业界的学生需要拿得出手的复现工作。"
  },
  {
    "id": "budget",
    "title": "算盘旁边是奖学金",
    "style": "资助与财务",
    "condition": "最后两个五年周期的 20 个学期，期末账面余额均不低于零，期间无财务冻结。每个周期都有至少两名由你任内录取、实际领过本系博士资助的学生毕业。",
    "choice": "招生前把工资和资助一起列进未来预算。经费紧时，还能通过缓聘一人或调整排课兑现已有约定。"
  },
  {
    "id": "mentors",
    "title": "导师栏换了，答辩照常",
    "style": "博士导师接班",
    "condition": "至少两位在读博士经历原导师按计划退休。你在原导师退休前两个学期内亲自为他们更换主导师。两人随后均由各自当时选定的接任导师带到毕业，首份工作符合入学志向。同一次退休可涉及两位学生。",
    "choice": "一位导师退休腾出了教席，也留下了课题做到一半的学生。提前找能接着指导的人，要在对方课表上腾出真实的时间。"
  },
  {
    "id": "rebuild",
    "title": "这次从榜单上面找",
    "style": "弱系重建情景",
    "condition": "在公开标明的弱系重建开局中，你接手前最近一次正式评估已处在二十系的后五名。第四、第五届正式评估都进入前八。",
    "choice": "先拿到一张续聘书，再决定哪笔钱可以连续投十年。开局就能看见前任的成绩单。"
  },
  {
    "id": "honors",
    "title": "合影里有两位得主",
    "style": "年度学术荣誉",
    "condition": "两个不同年份，有两位不同的在岗学者以本系为获奖单位，分别新获不同档次的人才称号。两份颁奖记录均须来自本任期。",
    "choice": "一位青年人正需要教学与指导业绩，另一位学者有两篇稿子在冲刺。把研究时间和年度推举机会分开安排。"
  },
  {
    "id": "team",
    "title": "三张聘书，三种本事",
    "style": "组建互补师资",
    "condition": "任内三位不同的青年教师在本系晋升，封存的正式晋升依据分别为教学、研究和博士培养，每条路线各有一人。",
    "choice": "青年教师不必轮流照抄同一份履历。一位承担核心课，一位冲刺研究，还有一位需要连续带完一届学生。"
  }
];
  const badges = [
    ['qixia','学生超过了老师','在正式学科评估中，东岭大学首次超过栖霞大学。'],
    ['seats','候补群解散了','开学至少有 24 人候补，经扩充授课容量，期末需求持平或上升且候补清零。'],
    ['review','审稿人二号，已回复','在返修截止学期按时交回一篇论文，后来这篇论文被正式录用。'],
    ['interview','面谈那天，我记住了你','亲自面谈并录取一位博士生，见证其毕业并实现入学时的就业志向。'],
    ['letters','三封不同的报喜信','学术研究、公共政策、业界研究三个方向各有一位博士毕业生实现原志向。'],
    ['blackboard','黑板也能评职称','一位青年教师凭教学业绩第一次在本系晋升。'],
    ['firstFile','这份简历我留着呢','从应届市场签下的新人到岗后晋升，随后在本系首获全国人才称号。'],
    ['lineage','这回轮到你写推荐信','本系博士在外校实际任教、回聘到岗之后，又作为主导师带出一位毕业生。'],
    ['cutoff','压线也是线','在前四届正式评估中恰好位列当届续任线，并获校方续聘。']
  ].map(([id,title,condition])=>({id,title,condition}));
  const alternatives={keys:'rebuild',rebuild:'keys',alumni:'mentors',mentors:'alumni',teaching:'team',team:'teaching',journals:'placements',placements:'journals',transfer:'rookies',rookies:'transfer',budget:'honors',honors:'budget'};
  const goals=['学术研究','公共政策','业界研究'];
  const entry=(term,text)=>({term,text});
  const stamp = {serial:0};
  function newId(){
    if(root.crypto?.randomUUID)return root.crypto.randomUUID();
    return Date.now().toString(36)+'-'+(++stamp.serial).toString(36)+'-'+Math.random().toString(36).slice(2);
  }
  function initialBook(s,fresh){
    // Legacy imports lacked a career id. The original seed and setup survive an export/import round trip.
    const careerId=fresh?newId():'legacy-'+JSON.stringify([s.seed,s.mode]);
    return {version:1,careerId,firstTerm:s.term,pinned:'',cover:'',awards:{},qualified:{},arrivals:[],revisions:{},handovers:{},retired:{},fiscal:{},progress:{}};
  }
  function opening(s,initial){
    const base=s.baseline;
    if(!base?.slots)return;
    const demand=s.undergradCohorts.reduce((sum,n)=>sum+n,0);
    const slots=base.slots.reduce((n,[,list])=>n+list.filter(x=>x==='teach').length,0);
    s.honorBook.open={term:s.term,demand,waiting:Math.max(0,demand-24*slots)};
    for(const d of s.students){
      d.openingMentor=d.mentorId;
      if(!d.intakeGoal)d.intakeGoal=d.goal;
      if(initial && d.applicationId && d.dossier?.inspected)d.intakeSeen=true;
    }
  }
  function ensure(s,fresh=false){
    if(s.honorBook)return s.honorBook;
    const b=s.honorBook=initialBook(s,fresh);
    opening(s,true);
    // Accepted papers, sealed assessments, alumni placements and promotion records survive migration.
    // A pending offer, an unlogged intervention or a historical cash forecast cannot supply missing events.
    for(const f of s.faculty){
      const freshHire=f.developmentContract && !f.scholarOrigin && String(f.id).startsWith('fresh-');
      const term=f.scholarArrival || (freshHire && f.developmentContract.start);
      if(term && term<=s.term)arrival(s,f,term,freshHire);
    }
    evaluate(s,s.term);
    if(!fresh)Object.values(b.awards).forEach(a=>a.announced=true);
    return b;
  }
  function arrivedId(f){return f.scholarId || (f.alumId?'alum-'+f.alumId:f.id);}
  function arrival(s,f,term,legacyFresh=false){
    const b=s.honorBook;
    if(!b || b.arrivals.some(a=>a.id===f.id && a.term===term))return;
    const deal=f.v6Deal||{}, alum=f.alumId&&s.alumni.find(a=>a.id===f.alumId);
    const outside=s.scholarWorld?.placements?.[f.alumId];
    const school=s.rivals.find(r=>r.id===outside);
    const first=alum?.placement;
    b.arrivals.push({id:f.id,scholar:arrivedId(f),term,name:f.name,kind:deal.kind || (legacyFresh?'fresh':''),fee:deal.fee??0,compensation:deal.compensation??0,
      dossier:typeof f.v6PublicFile==='string'?f.v6PublicFile:'',alumId:f.alumId||'',externalSchool:school?.name||'',
      outsideTerm:alum&&outside?Math.max(alum.term,first?.term||alum.term):0});
  }
  function reassign(s,d,to){
    const b=ensure(s), from=s.faculty.find(f=>f.id===d.mentorId);
    delete b.handovers[d.id];
    if(!from || d.openingMentor!==from.id || from.id==='f2' || from.retire<s.term || from.retire>s.term+2)return;
    b.handovers[d.id]={term:s.term,from:from.id,to:to.id,name:d.name,oldName:from.name,newName:to.name,retirement:from.retire};
  }
  function revised(s,p){
    if(p.deadline===s.term)ensure(s).revisions[p.id] ||= entry(s.term,p.leadName+'在截止学期交回《'+p.title+'》的返修稿。');
  }
  function paid(s){
    const b=ensure(s);
    b.lastPayroll=entry(s.term,'本期结清 '+s.faculty.reduce((n,f)=>n+f.salary,0)+' 单位工资和 '+s.students.length+' 单位博士资助。');
    for(const d of s.students){
      if(d.applicationId && s.promises.some(p=>p.kind==='fund' && p.person===d.id && p.status==='履行中'))d.firstPaidTerm ||= s.term;
    }
  }
  function retire(s,f){
    if(f.retire<=s.term && !(f.departAfter<=s.term))ensure(s).retired[f.id]=s.term;
  }
  function settle(s,t,waiting,wasFrozen,events){
    const b=ensure(s),o=b.open;
    b.fiscal[t]={positive:s.cash>=0,frozen:wasFrozen||!!s.frozenSince};
    if(o?.term===t && o.waiting>=24 && waiting===0){
      const demand=s.undergradCohorts.reduce((sum,n)=>sum+n,0);
      if(demand>=o.demand){
        const shifted=s.faculty.filter(f=>{
          const slots=s.baseline.slots.find(row=>row[0]===f.id)?.[1]||[];
          return f.slots.filter(x=>x==='teach').length>slots.filter(x=>x==='teach').length;
        }).map(f=>f.name);
        if(s.lecturer)shifted.push('临聘讲师');
        if(shifted.length)b.seats ||= entry(t,shifted.join('、')+'接课。本科需求 '+o.demand+' → '+demand+' 人，候补 '+o.waiting+' → 0 人。');
      }
    }
    evaluate(s,t);
    const newAwards=badges.filter(badge=>b.awards[badge.id]?.announced===false);
    if(newAwards.length){
      events.unshift('本期新成就 · '+newAwards.map(x=>'「'+x.title+'」').join('、'));
      newAwards.forEach(badge=>b.awards[badge.id].announced=true);
    }
    if(t%10===0 && b.pinned && !s.ended){
      const route=routes.find(x=>x.id===b.pinned);
      if(route)events.unshift('办系志向「'+route.title+'」 · '+b.progress[route.id]);
    }
  }
  function evaluate(s,t){
    const b=s.honorBook, awards=b.awards, qualified=b.qualified;
    const promotions=s.promotionOffice?.history || [], hats=s.scholarWorld?.history || [];
    const localAwards=hats.filter(h=>h.schoolId==='player');
    const accepted=s.papers.filter(p=>p.stage==='录用' && p.accepted>0);
    const top=accepted.filter(p=>p.target==='top');
    const records=s.assessments || [], grads=s.alumni;
    const fulfilled=grads.filter(d=>d.placement?.matched && d.goal===(d.intakeGoal||d.goal));
    const byGoal=goals.map(g=>fulfilled.filter(d=>(d.intakeGoal||d.goal)===g));
    const job=d=>entry(Math.max(d.term,d.placement.term),d.name+'博士毕业，首份工作在'+d.placement.destination+'，符合'+(d.intakeGoal||d.goal)+'志向。');
    const promotion=p=>entry(p.term,p.name+'凭'+p.route+'业绩晋升'+p.to+'。');
    const paper=p=>entry(p.accepted,p.leadName+'主笔的《'+p.title+'》获'+(p.target==='top'?'综合顶刊':'期刊')+'录用。');
    const hat=h=>entry(h.term,h.name+'以'+h.school+'为获奖单位，获「'+h.label+'」。');
    const arrive=a=>entry(a.term,a.name+'正式到本系任教。'+(a.dossier?'签约材料记载“'+a.dossier+'”':''));
    const assessed=r=>entry(r.term,'第 '+r.cycle+' 届正式评估位列 '+r.rank+' / 20，获 '+r.grade+' 档。');
    const grant=(pool,id,facts)=>{
      if(!facts.length || pool[id])return;
      const evidence=[...facts].sort((a,b)=>a.term-b.term);
      pool[id]={term:evidence[evidence.length-1].term,evidence,announced:false};
    };
    if(s.chair8 && !s.prologue8){
      const win=records.find(r=>r.rank<r.table?.find(x=>x.id==='r18')?.rank);
      if(win)grant(awards,'qixia',[entry(win.term,'第 '+win.cycle+' 轮正式评估，东岭第 '+win.rank+' 名，栖霞第 '+win.table.find(x=>x.id==='r18').rank+' 名。章明远的贺信已存入系办信箱。')]);
    }
    if(b.seats)grant(awards,'seats',[b.seats]);
    const review=accepted.find(p=>b.revisions[p.id]);
    if(review)grant(awards,'review',[b.revisions[review.id],paper(review)]);
    const interviewed=fulfilled.find(d=>d.applicationId && (d.intakeSeen||d.dossier?.inspected));
    if(interviewed){
      const note=interviewed.dossier?.observations?.[0]?.evidence;
      const at=interviewed.intakeTerm||interviewed.courseTerm;
      if(at)grant(awards,'interview',[entry(at,'研究面谈后录取'+interviewed.name+'。'+(note||'')),job(interviewed)]);
    }
    if(byGoal.every(group=>group.length))grant(awards,'letters',byGoal.map(group=>job(group[0])));
    const chalk=promotions.find(p=>p.route==='教学');
    if(chalk)grant(awards,'blackboard',[entry(chalk.term, chalk.name+'已承担 '+chalk.evidence.teaching+' 格教学。'),promotion(chalk)]);
    const press=records.find(r=>r.cycle<5 && r.rank===(r.cutoff??15) && (s.term>r.term || !s.ended || records.some(next=>next.term>r.term)));
    if(press)grant(awards,'cutoff',[entry(press.term,'第 '+press.cycle+' 届排名 '+press.rank+' / 20，恰好位于续任线，校方批准续聘。')]);
    const rookies=[],returned=[],transfer=[];
    for(const a of b.arrivals){
      const promoted=promotions.find(p=>p.id===a.id && p.term>=a.term);
      const graduate=grads.find(d=>d.mentorId===a.id && d.term>=a.term);
      if(a.kind==='fresh' && promoted && !rookies.some(x=>x.a.scholar===a.scholar)){
        rookies.push({a,p:promoted});
        const first=hats.find(h=>h.scholarId===a.scholar);
        if(first?.schoolId==='player' && first.term>=promoted.term)grant(awards,'firstFile',[arrive(a),promotion(promoted),hat(first)]);
      }
      if(a.externalSchool && a.outsideTerm && a.outsideTerm<a.term){
        const facts=[entry(a.outsideTerm,a.name+'从本系毕业后，在'+a.externalSchool+'担任教职。'),arrive(a)];
        if(promoted){returned.push(a);grant(qualified,'alumni',[...facts,promotion(promoted)]);}
        if(graduate)grant(awards,'lineage',[...facts,entry(graduate.term,'回聘后，'+a.name+'作为主导师带出了'+graduate.name+'博士。')]);
      }
      if(a.kind==='transfer' && a.fee>0 && a.compensation>0){
        transfer.push(a);
        const article=top.find(p=>p.leadId===a.id && p.accepted>=a.term);
        if(article && graduate)grant(qualified,'transfer',[entry(a.term,a.name+'正式到岗。签约时支付安家费 '+a.fee+'、原校补偿 '+a.compensation+' 单位。'),paper(article),entry(graduate.term,a.name+'指导的'+graduate.name+'博士毕业。')]);
      }
    }
    for(const x of rookies){
      const other=rookies.find(y=>y.p.route!==x.p.route);
      if(other)grant(qualified,'rookies',[arrive(x.a),promotion(x.p),arrive(other.a),promotion(other.p)]);
    }
    const goodTeaching=[];
    for(const r of records){
      const self=r.table?.find(p=>p.self);
      if(!self || r.table.length!==20)continue;
      const rank=1+r.table.filter(p=>p.teaching>self.teaching).length;
      if(rank<=3)goodTeaching.push(entry(r.term,'第 '+r.cycle+' 届本科教学 '+self.teaching+' 分，分项排第 '+rank+'。'));
    }
    if(goodTeaching.length>=2)grant(qualified,'teaching',goodTeaching.slice(0,2));
    const windows=new Map();
    for(const p of [...top].sort((a,b)=>a.accepted-b.accepted)){
      const cycle=Math.ceil(p.accepted/10);
      if(!windows.has(cycle))windows.set(cycle,p);
    }
    if(windows.size>=2)grant(qualified,'journals',[...windows.values()].slice(0,2).map(paper));
    if(byGoal.every(group=>group.length>=2))grant(qualified,'placements',byGoal.flatMap(group=>group.slice(0,2).map(job)));
    const counts=[31,41].map(start=>{
      const alumni=grads.filter(d=>d.applicationId && d.firstPaidTerm && d.term>=start && d.term<start+10);
      const finance=Array.from({length:10},(_,i)=>b.fiscal[start+i]).filter(row=>row?.positive && !row.frozen);
      return {alumni,clear:finance.length};
    });
    if(counts.every(c=>c.alumni.length>=2 && c.clear===10))grant(qualified,'budget',counts.map((c,i)=>entry(40+i*10,'第 '+(4+i)+' 届十个学期收支结算后余额均非负，期间未被冻结。受资助的'+c.alumni.slice(0,2).map(d=>d.name).join('、')+'在本届毕业。')));
    const guided=fulfilled.filter(d=>{
      const hand=b.handovers[d.id];
      return hand && hand.to===d.mentorId && hand.retirement===b.retired[hand.from] && d.term>hand.retirement;
    });
    if(guided.length>=2)grant(qualified,'mentors',guided.slice(0,2).flatMap(d=>{
      const h=b.handovers[d.id];return [entry(h.term,'你在'+h.oldName+'退休前，安排'+h.newName+'接手指导'+d.name+'。'),job(d)];
    }));
    const upper=records.filter(r=>[4,5].includes(r.cycle) && r.rank<=8);
    if(s.v6Scenario==='rebuild' && s.inheritedRank>=16 && s.inheritedRank<=20 && upper.length===2)grant(qualified,'rebuild',[entry(0,'接任前封存排名 '+s.inheritedRank+' / 20。'),...upper.map(assessed)]);
    for(const h of localAwards){
      const other=localAwards.find(x=>x.scholarId!==h.scholarId && x.tier!==h.tier && x.year!==h.year);
      if(other)grant(qualified,'honors',[hat(h),hat(other)]);
    }
    const team=['研究','教学','培养'].map(route=>promotions.find(p=>p.route===route));
    if(team.every(Boolean) && new Set(team.map(p=>p.id)).size===3)grant(qualified,'team',team.map(promotion));
    if(s.won && s.ended && records.length===5)grant(qualified,'keys',[records[0],records[2],records[4]].map(assessed));
    const count=(n,max)=>Math.min(n,max)+' / '+max;
    const inHouse=b.arrivals.filter(a=>a.externalSchool);
    b.progress={
      keys:'正式评估 '+count(records.length,5)+' 届。',
      alumni:'已有 '+inHouse.length+' 位外校任教系友回聘，回聘后晋升 '+returned.length+' 位。',
      teaching:'教学进入前三 '+count(goodTeaching.length,2)+' 届。',
      journals:'不同周期的综合顶刊录用 '+count(windows.size,2)+' 届。',
      transfer:'已双向支付并到岗 '+transfer.length+' 位。给同一位引进学者同时安排研究与博士指导。',
      rookies:'应届新人已到岗 '+new Set(b.arrivals.filter(a=>a.kind==='fresh').map(a=>a.scholar)).size+' 位，已覆盖 '+count(new Set(rookies.map(x=>x.p.route)).size,2)+' 种晋升路线。',
      placements:goals.map((g,i)=>g+' '+count(byGoal[i].length,2)).join('，')+'。',
      budget:counts.map((c,i)=>'第'+(i+4)+'届健康结算 '+count(c.clear,10)+' 期、资助毕业 '+count(c.alumni.length,2)+' 人').join('。')+'。',
      mentors:'完成退休交接并实现原志向 '+count(guided.length,2)+' 人。',
      rebuild:s.v6Scenario==='rebuild'?'第四、五届进入前八 '+count(upper.length,2)+' 届。':'从弱系重建情景开始。',
      honors:'本任期有 '+new Set(localAwards.map(h=>h.scholarId)).size+' 位本系得主，已获 '+new Set(localAwards.map(h=>h.tier)).size+' 档荣誉。',
      team:'正式晋升依据已覆盖 '+count(team.filter(Boolean).length,3)+' 条路线。'
    };
    for(const id of Object.keys(qualified))b.progress[id]='本局已经满足特色条件。'+(!s.ended?'完成五届任期后归档。':'');
  }
  function ranked(s){
    const b=s.honorBook;
    return routes.filter(r=>r.id!=='keys' && b.qualified[r.id]).sort((a,c)=>b.qualified[c.id].term-b.qualified[a.id].term);
  }
  function currentOutcome(s){
    if(!s.ended)return null;
    const b=s.honorBook, last=s.assessments?.at(-1), row=s.history?.at(-1);
    if(s.won){
      const choice=[b.cover,b.pinned,...ranked(s).map(r=>r.id),'keys'].find(id=>b.qualified[id])||'keys';
      const info=routes.find(r=>r.id===choice);
      return {id:choice,title:info.title,term:s.term,reason:'完成五届共二十五年任期。'+(last?'末届正式评估排名第 '+last.rank+' / 20，获 '+last.grade+' 档。':''),evidence:b.qualified[choice]?.evidence||[]};
    }
    const finance=s.ending==='财务解聘', cutoff=last?.cutoff??15, near=!finance && last?.rank===cutoff+1;
    const id=finance?'finance':near?'near':'assessment';
    const title=finance?'账本先交班':near?'差一把椅子':'交接清单还有下一页';
    const reason=finance?'整改到期，结算后账面仍缺 '+Math.max(0,-(row?.cash??s.cash))+' 单位，校方终止本届任期。':'本届正式评估排名第 '+(last?.rank??'—')+'，当届续任线为第 '+cutoff+' 名。';
    const facts=Object.values(b.awards).sort((a,c)=>c.term-a.term)[0]?.evidence?.slice(-1)||[];
    if(finance && b.lastPayroll)facts.push(b.lastPayroll);
    if(last?.term===s.term && finance)facts.push(entry(s.term,'同学期评估排名第 '+last.rank+'，获 '+last.grade+' 档。'));
    facts.push(entry(s.term,reason));
    return {id,title,term:s.term,reason,evidence:facts};
  }
  function view(s){
    const b=ensure(s), outcome=currentOutcome(s);
    const result=(definition,record,earned)=>({...definition,earned,term:record?.term||0,evidence:record?.evidence||[]});
    const achievements=badges.filter(x=>x.id!=='qixia'||s.chair8).map(x=>result(
        x.id==='qixia'&&!b.awards.qixia?{...x,title:'一封未拆的信',condition:'隐藏成就。有人一直留意着东岭的正式评估结果。'}:x,
        b.awards[x.id],!!b.awards[x.id]));
    const endings=routes.map(x=>({...result(x,b.qualified[x.id],!!(s.won && s.ended && b.qualified[x.id])),eligible:!!b.qualified[x.id],progress:b.progress[x.id]||''}));
    const ref=outcome?.id||b.pinned||'keys';
    return {careerId:b.careerId,pinned:b.pinned,cover:b.cover,firstTerm:b.firstTerm,achievements,endings,outcome,final:outcome,
      next:routes.find(r=>r.id===(alternatives[ref]||'keys')),recent:achievements.filter(x=>x.earned && x.term===(s.ended?s.term:s.term-1))};
  }
  function act(s,type,id){
    const b=ensure(s);
    if(type==='honorPin' && !s.ended && (id==='' || routes.some(r=>r.id===id))){
      b.pinned=id;return {ok:true,message:id?'已置顶本局办系志向。':'已改为自由经营。'};
    }
    if(type==='honorCover' && s.ended && s.won && routes.some(r=>r.id===id) && b.qualified[id]){
      b.cover=id;return {ok:true,message:'已更换本局交接档案封面。'};
    }
    return {ok:false,message:'当前无法更改这项任期记录。'};
  }
  root.Honors={ensure,opening,settle,paid,revised,reassign,retire,arrival,evaluate,view,act};
})(typeof globalThis!=='undefined'?globalThis:window);

;/* chair module */
/* Deterministic, serializable department simulation. All changes enter through act(). */
(function (root) {
  "use strict";
  const fields = ["计量经济学","劳动经济学","发展经济学","公共经济学","产业组织","国际经济学","金融经济学","经济史"];
  const schoolNames = ["海川大学","明远大学","西桥大学","北辰大学","鹭洲大学","澄江大学","云麓大学","江城大学","启文大学","平湖大学","松岚大学","南浦大学","嘉禾大学","怀川大学","青岑大学","临原大学","光华经贸大学","钟山财经大学","栖霞大学"];
  const family = "沈陆顾程唐叶梁林罗苏江赵夏周陶许金温徐孙伍柳贺胡翁郑姜范何谭";
  const given = ["思宁","明舒","宇澄","知衡","秋扬","远航","南星","嘉意","以川","梓君","千寻","海晴","承熙","之淳","清和","宜真","嘉禾","静宜","景行","清言","昕然","澄心","思齐"];
  const paperFirst = ["数字平台与","技术扩散与","基础设施与","区域政策与","劳动力流动与","教育机会与","市场准入与","信息披露与","能源价格与","人口结构与","通勤成本与","绿色信贷与"];
  const paperLast = ["家庭收入","企业进入","劳动供给","地区差距","就业选择","代际流动","生产率增长","创新投资","消费决策","城市发展","公共服务供给"];
  const actions = ["teach","research","mentor"];
  const titles = ["工作论文","在审","返修","录用"];
  const journalNames = {top:"综合顶刊",field:"领域期刊",quick:"快速审理期刊"};
  const journalRules = {
    top:{review:2, reject:.34, accept:.70, write:17, revise:22, min:85, max:100, base:85},
    field:{review:1, reject:.16, accept:.83, write:22, revise:29, min:68, max:83, base:68},
    quick:{review:1, reject:.07, accept:.92, write:25, revise:29, min:48, max:64, base:54}
  };
  const fieldJournals = {
    "计量经济学":"计量方法与证据", "劳动经济学":"劳动与家庭经济评论", "发展经济学":"发展路径研究",
    "公共经济学":"财政与公共选择", "产业组织":"市场结构季刊", "国际经济学":"贸易与全球经济评论",
    "金融经济学":"金融市场研究季刊", "经济史":"经济变迁史刊"
  };
  const careerGoals = ["学术研究","公共政策","业界研究"];
  const bound=(n,min,max)=>Math.max(min,Math.min(max,n));
  const round=n=>Math.round(n*10)/10;
  const deep=o=>JSON.parse(JSON.stringify(o));
  function seedInt(seed) {
    const str=String(seed==null ? Date.now() : seed);
    let h=2166136261;
    for(const c of str) h=Math.imul(h^c.charCodeAt(0),16777619);
    return h>>>0;
  }
  function rand(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
  const pick=(s,a)=>a[Math.floor(rand(s)*a.length)];
  const nextId=(s,prefix)=>prefix+(++s.seq);
  function person(s){return pick(s,family)+pick(s,given);}
  function date(term){return "第 "+Math.ceil(term/2)+" 年"+(term%2?"秋":"春")+"季";}
  function cycle(term){return Math.ceil(term/10);}
  function grade(rank){return rank===1?"A+":rank<=3?"A":rank===4?"A−":rank<=6?"B+":rank<=8?"B":rank<=10?"B−":rank<=12?"C+":rank===13?"C":rank<=15?"C−":"D";}
  function stats(){return {n:0,teaching:0,phd:0,works:[],outcomes:[],milestones:0};}
  function teacher(id,name,field,role,slots,salary,retire,skill){
    return {id,name,field,role,slots:slots.slice(),salary,retire,skill,reliefUntil:0,alumId:null,lockedSlots:[],overload:0};
  }
  function newPaper(s,lead,title,stage=0,progress=0){
    return {id:nextId(s,"p"),title:title||pick(s,paperFirst)+pick(s,paperLast),leadId:lead.id,leadName:lead.name,topicField:lead.field,stage:titles[stage],progress,target:"field",quality:0,deadline:stage===2?s.term+1:0,submitted:0,assisted:0};
  }
  function student(s,name,mentor,progress,goal){
    return {id:nextId(s,"d"),name:name||person(s),mentorId:mentor.id,mentorName:mentor.name,field:mentor.field,progress,goal:goal||pick(s,careerGoals),coached:0,joined:s.term,prep:0,due:s.term+Math.ceil((100-progress)/9),stage:studentStage(progress),stipend:1};
  }
  function studentStage(n){return n<28?"选题":n<65?"工作论文":n<100?"求职":"毕业";}
  function rival(s,name,i){
    const anchor=45+2.18*i+rand(s)*2;
    const style=i%3;
    const scores=[anchor+(style===0?7:-2),anchor+(style===0?4:0),anchor+(style===2?8:-2),anchor+(style===1?8:-2)].map(n=>bound(n,22,99));
    return {name,id:"r"+i,self:false,chair:person(s),generation:1,style,anchor,scores,cash:12+i,staff:6+i%4,hirings:[],assessments:[]};
  }
  const chairPapers=[
    "短面板中的异质性处理效应","灵活就业与家庭劳动分工",
    "乡村道路与代际流动","公共交通与就业可达性",
    "平台抽成与商户定价","关税调整与出口市场选择",
    "银行网点撤并与小微企业融资","近代通商口岸与地方工业化"
  ];
  function normalizeChair(p) {
    p=p||{};
    const raw=typeof p.name==="string" ? p.name : "";
    const name=Array.from(raw.normalize("NFC")
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>&"`]/g,"")
      .replace(/\s+/g," ").trim()).slice(0,12).join("").trim();
    return {
      name:name||"林书衡",gender:p.gender==="女"?"女":"男",
      avatar:bound(Math.trunc(Number(p.avatar)||0),0,11),
      field:fields.includes(p.field)?p.field:fields[3]
    };
  }
  root.Profile8=Object.freeze({
    fields:Object.freeze(fields.slice()),normalize:normalizeChair,
    title:p=>chairPapers[fields.indexOf(normalizeChair(p).field)],
    avatar(p,age=40) {
      const f=normalizeChair(p);
      return root.FaceCard.portrait8({portraitSeed:f.avatar,age,gender:f.gender});
    }
  });
  function create(seed,mode="balanced",options={}){
    const s={version:8,v6Scenario:options.scenario==="rebuild"?"rebuild":"standard",v6Difficulty:options.difficulty==="pressure"?"pressure":"standard",jointTraining:options.jointTraining!==false,seed:seed==null?Date.now():seed,rng:0,seq:0,term:1,mode,cash:9,reputation:44,undergradCohorts:[75,70,68,67],faculty:[],students:[],papers:[],alumni:[],promises:[],applicants:[],candidates:[],pendingHires:[],rivals:[],history:[],reports:[],assessments:[],actionsLog:[],ledger:stats(),previous:[65,56,61,64],grant:0,grantUntil:0,interventions:2,lecturer:false,discount:false,assistSpent:0,frozenSince:0,reserved:0,ended:false,ending:"",won:false,baseline:null};
    s.rng=seedInt(s.seed);
    const F=teacher;
    const me=s.chair8=normalizeChair(options.profile);
    s.faculty=[
      F("f1","陈知远",fields[0],"教授",["teach","research","mentor"],4,33,[86,92,83]),
      F("f2",me.name,me.field,"系主任",["admin","research","teach"],4,50,[80,84,86]),
      F("f3","沈清禾",fields[1],"副教授",["mentor","research","teach"],3,49,[88,79,94]),
      F("f4","顾言秋",fields[4],"副教授",["research","teach","research"],3,43,[76,91,80]),
      F("f5","罗明舒",fields[7],"讲师",["teach","teach","mentor"],2,54,[96,66,81]),
      F("f6","周亦安",fields[2],"助理教授",["teach","mentor","teach"],2,58,[91,76,87]),
      F("f7","韩若水",fields[6],"教授",["research","mentor","mentor"],3,22,[71,91,92]),
      F("f8","许承平",fields[5],"教授",["teach","research","teach"],3,2,[90,80,77])
    ];
    const ns=["叶静宜","温时予","夏明朗","谭雨辰","陆昕然","姜云帆","胡清和","陶知微","柳嘉宁","梁松"];
    const progs=[84,77,65,57,49,42,33,25,16,7];
    ns.forEach((name,i)=>s.students.push(student(s,name,s.faculty[[0,2,6,3,4,5,6,0,2,1][i]],progs[i],careerGoals[i%3])));
    s.papers=[
      newPaper(s,s.faculty[0],"教育扩招与代际收入流动",2,72),
      newPaper(s,s.faculty[3],"数字平台与小微企业进入",1,56),
      newPaper(s,s.faculty[6],"信贷约束与地区生产率",0,40),
      newPaper(s,s.faculty[1],root.Profile8.title(me),0,28)
    ];
    s.papers[0].deadline=1;
    s.rivals=schoolNames.map((name,i)=>rival(s,name,i));
    s.rivals.find(r=>r.id==="r18").chair="章明远";
    if(mode==="teaching"){s.cash+=4;s.faculty[4].skill[0]=99;}
    if(mode==="research"){s.papers[2].progress+=25;s.faculty[3].skill[1]=99;}
    if(mode==="doctoral"||mode==="mentoring"){s.students[2].prep+=20;s.students[3].progress+=8;s.faculty[2].skill[2]=99;}
    if(s.v6Scenario==="rebuild"){
      const inherited=[...s.rivals].sort((a,b)=>total(b.scores)-total(a.scores));
      const score=(total(inherited[16].scores)+total(inherited[17].scores))/2;
      s.inheritedRank=18;s.previous=[score,score,score,score];s.cash=Math.max(5,s.cash-3);s.reputation-=8;
      s.inheritedAssessment={rank:18,score:round(score),schools:20};
    }
    root.People.ensure(s);market(s);remember(s);root.Scholars.ensure(s);root.Honors?.ensure(s,true);return s;
  }
  function remember(s){
    s.baseline={slots:s.faculty.map(f=>[f.id,[...f.slots]]),targets:s.papers.map(p=>[p.id,p.target])};
  }
  function availableRival(s){return s.rivals.filter(r=>r.staff<12&&r.cash>=6);}
  function market(s){
    s.candidates=[];
    const available=availableRival(s);
    const opponent=available.length?pick(s,available):null;
    const salary=2+(rand(s)>.7?1:0);
    s.candidates.push({id:nextId(s,"c"),name:person(s),field:pick(s,fields),role:"讲师",salary,preference:"薪资待遇",hint:"",attempts:0,status:"open",alumId:null,competitor:opponent?.name||"",opponentId:opponent?.id||null,threshold:salary*1.7+1.7+rand(s)*2.3,offer:null,counter:"",interviewed:false});
    s.applicants=Array.from({length:3},()=>({id:nextId(s,"a"),name:person(s),field:pick(s,fields),goal:pick(s,careerGoals),status:"open"}));
    for(const p of s.applicants) root.People.profile(s,p,"applicant");
    for(const c of s.candidates) root.People.profile(s,c,"candidate");
    root.ChairOffice.freezePool(s);
  }
  function slotSum(s,kind){return s.faculty.reduce((sum,f)=>sum+f.slots.filter(x=>x===kind).length,0);}
  function seats(s){return 24*(slotSum(s,"teach")+(s.lecturer?1:0));}
  function undergrads(s){return s.undergradCohorts.reduce((a,b)=>a+b,0);}
  function wait(s){return Math.max(0,undergrads(s)-seats(s));}
  function lecturerCost(s){return s.lecturer?(s.discount?4:6):0;}
  function freeCash(s){return s.cash-s.reserved-lecturerCost(s);}
  function grantAt(s,t){return t<=s.grantUntil?s.grant:0;}
  function finance(s){
    const n=undergrads(s),base=26,tuition=round(n*.082),wages=s.faculty.reduce((v,f)=>v+f.salary,0),stipends=s.students.length,operating=9,grant=grantAt(s,s.term);
    const scholarGrant=root.Scholars.grantAt(s,s.term);
    const net=round(base+tuition+grant+scholarGrant-wages-stipends-operating-lecturerCost(s));
    let balance=s.cash-s.reserved;
    const projected=[];
    for(let i=0;i<10;i++){
      const term=s.term+i;
      const payroll=i===0?s.faculty:[...s.faculty,...s.pendingHires];
      const pay=payroll.reduce((sum,f)=>{
        const retirement=f.retire;
        if(term>Math.min(retirement,f.departAfter??Infinity))return sum;
        return sum+(f.promotionPay && term>=f.promotionPay.from?f.promotionPay.amount:f.salary);
      },0);
      balance+=base+tuition+grantAt(s,term)+root.Scholars.grantAt(s,term)-pay-stipends-operating-(i===0?lecturerCost(s):0);
      if(i%2===1)projected.push(round(balance));
    }
    return {base,tuition,wages,stipends,operating,grant,scholarGrant,lecturer:lecturerCost(s),balance:round(s.cash),net,projected,frozen:!!s.frozenSince,reserved:s.reserved,available:round(freeCash(s)),annualReview:s.frozenSince?date(s.frozenSince):""};
  }
  function scores(s,final=false){
    const l=s.ledger,n=l.n;
    const best=[...l.works].map(x=>x.quality).sort((a,b)=>b-a).slice(0,3);
    const q=best.reduce((a,b)=>a+b,0)/3;
    const qty=Math.min(100,100*(1-Math.exp(-l.works.length/4)));
    const observed=[q,qty,n?l.phd/n:0,n?l.teaching/n:0];
    if(final||n===10)return observed;
    // During a window forecasts combine known results with the last closed window.
    const w=n/10;
    return observed.map((v,i)=>{
      if(!n)return s.previous[i];
      if(i===0)return Math.max(v,s.previous[0]*(1-w)+v*w);
      if(i===1)return Math.max(v,s.previous[1]*(1-w)+v*w);
      return v*(.45+.55*w)+s.previous[i]*(.55-.55*w);
    });
  }
  const total=v=>v[0]*.3+v[1]*.1+v[2]*.3+v[3]*.3;
  function ranks(s,final=false){
    const player={name:"东岭大学",id:"player",self:true,chair:s.chair8?.name||"你",scores:scores(s,final)};
    const xs=[player,...s.rivals].map(r=>({...(r.self?{}:intelligence(s,r)),id:r.id,name:r.name,chair:r.chair,self:r.self,quality:round(r.scores[0]),quantity:round(r.scores[1]),phd:round(r.scores[2]),teaching:round(r.scores[3]),score:round(total(r.scores)),raw:total(r.scores),floor:Math.min(r.scores[2],r.scores[3]),generation:r.generation||1,style:r.self?"综合发展":["研究见长","教学见长","培养见长"][r.style]})).sort((a,b)=>b.raw-a.raw||b.floor-a.floor);
    xs.forEach((r,i)=>{r.rank=i&&r.raw===xs[i-1].raw&&r.floor===xs[i-1].floor?xs[i-1].rank:i+1;r.grade=grade(r.rank);});
    return xs;
  }
  function cutoff(s,term=s.term){return s.v6Difficulty==="pressure"?[15,15,14,14,13][cycle(term)-1]:15;}
  function facultyView(s,f){return {...f,slots:[...f.slots],lockedSlots:f.slots.map((k,i)=>k==="admin"||(i===1&&s.term<=f.reliefUntil)||root.ChairOffice.dutyLocked(f,s.term,i)?i:-1).filter(i=>i>=0)};}
  function view(s){
    if((s.version||0)<6){
      s.version=6;s.v6Scenario="standard";s.v6Difficulty="standard";s.jointTraining=true;
    }
    if(s.version===6||s.version===7)s.version=8;
    root.Scholars.ensure(s);root.People.ensure(s);
    if(!s.ended)for(const d of s.students)root.Careers.prepare(s,d);
    const table=ranks(s,!!s.ended&&s.ledger.n===10);
    const self=table.find(r=>r.self);
    const ct=(s.term-1)%10+1;
    const spread=Math.max(1,Math.ceil((11-ct)/3));
    return {honors:root.Honors?.view(s),cutoff:cutoff(s),jointPairs:jointPairs(s),cohortForecast:cohortForecast(s,academicTeaching(s)),teachingScore:round(academicTeaching(s)),scholars:root.Scholars.view(s),mobility:root.AcademicMarket.view(s),office:root.ChairOffice.view(s),careers:root.Careers.view(s),promotions:root.FacultyPromotion.view(s),term:s.term,year:Math.ceil(s.term/2),season:s.term%2?"秋季":"春季",cycle:cycle(s.term),cycleTerm:ct,boardName:"东岭大学",cash:round(freeCash(s)),waitlist:wait(s),rank:self.rank,grade:self.grade,score:self.score,quality:self.quality,quantity:self.quantity,phd:self.phd,teaching:self.teaching,interventions:s.interventions,faculty:s.faculty.map(f=>facultyView(s,f)),rankings:table,papers:s.papers.map(p=>paperView(s,p)),students:s.students.map(d=>({...d})),candidates:s.candidates.map(c=>({...c,dossier:root.Talent.dossier(s,c,"faculty")})),applicants:s.applicants.map(a=>({...a,dossier:root.Talent.dossier(s,a,"student")})),admissionSeats:root.Talent.admissionSeats(s),alumni:s.alumni,promises:s.promises,reports:s.reports,assessments:s.assessments,history:s.history,finance:finance(s),lecturer:s.lecturer,discount:s.discount,ended:s.ended,won:s.won,ending:s.ending,reputation:Math.round(s.reputation),admissionOpen:s.term%2===1,marketOpen:true,forecast:s.ended?[self.rank,self.rank]:[Math.max(1,self.rank-spread),Math.min(20,self.rank+spread)],undergrads:undergrads(s),requiredSeats:undergrads(s),capacity:seats(s),teachingSlots:slotSum(s,"teach"),researchSlots:slotSum(s,"research"),mentorSlots:slotSum(s,"mentor"),pendingHires:s.pendingHires,termLabel:date(s.term)};
  }
  const result=(ok,message)=>({ok,message});
  function noted(s,text){s.actionsLog.push(text);return result(true,text);}
  function intervene(s){if(s.interventions<=0)return false;s.interventions--;return true;}
  function act(s,type,a={}){
    if(s && root.Honors && (type==="honorCover" || type==="honorPin"))return root.Honors.act(s,type,a.id);
    if(!s||s.ended)return result(false,"这段主任任期已经结束。");
    root.Honors?.ensure(s);
    root.Scholars.ensure(s);root.People.ensure(s);
    if(type==="advance")return advance(s);
    if(type==="challenge7")return invite(s,a.id,true);
    if(type==="marketScout"||type==="marketOffer"||type==="marketNominate"||type==="marketRetention")return root.AcademicMarket.act(s,type,a);
    if(type==="officeChoice")return root.ChairOffice.choose(s,a.id,a.choice);
    if(type==="course")return root.Careers.setCourse(s,a.track);
    if(type==="nominate"){
      const promotion=root.FacultyPromotion.nominate(s,a.id,a.route);
      if(promotion.ok)root.Honors?.evaluate(s,s.term);
      return promotion;
    }
    if(type==="successor"){
      const paper=s.papers.find(p=>p.id===a.id&&p.stage!=="录用");
      const lead=paper&&s.faculty.find(f=>f.id===paper.leadId);
      const departure=lead?Math.min(lead.retire,lead.departAfter??Infinity):Infinity;
      if(!lead||departure>s.term+3)return result(false,"只有已临近退休或确认离任的主笔可以预排交接。");
      if(a.successorId===""){delete paper.successorId;return result(true,"已恢复自动交接。");}
      const successor=s.faculty.find(f=>f.id===a.successorId);
      if(!successor||successor===lead||Math.min(successor.retire,successor.departAfter??Infinity)<=departure)return result(false,"接手人须在交接后仍在本系任职。");
      paper.successorId=successor.id;
      return result(true,"已安排"+lead.name+"离任时由"+successor.name+"接手《"+paper.title+"》。");
    }
    if(type==="slot"){
      const f=s.faculty.find(f=>f.id===a.id);
      if(!f||!Number.isInteger(a.index)||a.index<0||a.index>2||!actions.includes(a.kind))return result(false,"这项安排无效。");
      if(facultyView(s,f).lockedSlots.includes(a.index))return result(false,"这格时间已有不可变更的约定。");
      f.slots[a.index]=a.kind;return result(true,"已更新排布草稿。");
    }
    if(type==="resetPlan"){
      s.baseline.slots.forEach(([id,slots])=>{const f=s.faculty.find(f=>f.id===id);if(f)f.slots=[...slots];});
      s.baseline.targets.forEach(([id,target])=>{const p=s.papers.find(p=>p.id===id);if(p)p.target=target;});
      s.lecturer=false;return result(true,"本学期排布已还原。");
    }
    if(type==="lecturer"){
      const cost=s.discount?4:6;if(!s.lecturer&&freeCash(s)<cost)return result(false,"机动经费不足以聘请代课讲师。");
      s.lecturer=!s.lecturer;return result(true,s.lecturer?"已预约讲师，本学期增加 24 个课程席位。":"已撤回讲师预约。");
    }
    if(type==="coordinate"){
      if(s.discount)return result(false,"本学期已协调过教务处。");
      if(!intervene(s))return result(false,"本学期的介入机会已用完。");
      s.discount=true;return noted(s,"主任协调成功，本学期代课费用由 6 降为 4。");
    }
    if(type==="reassign"){
      const d=s.students.find(d=>d.id===a.id),f=s.faculty.find(f=>f.id===a.mentorId);
      if(!d||!f||d.mentorId===f.id)return result(false,"请指定另一位在系教师。");
      root.Honors?.reassign(s,d,f);
      d.mentorId=f.id;d.mentorName=f.name;
      return noted(s,d.name+"改由"+f.name+"指导，剩余研究进度继续保留。");
    }
    if(type==="coach"){
      const d=s.students.find(d=>d.id===a.id)||root.Careers.pending(s,a.id);
      if(!d||d.coached===s.term)return result(false,"这位学生本学期无法重复辅导。");
      if(!intervene(s))return result(false,"本学期的介入机会已用完。");
      const change=root.Careers.practice(s,d);
      const promised=s.promises.find(p=>p.kind==="meeting"&&p.person===d.id&&p.due===s.term&&p.status==="待兑现");
      if(promised){
        promised.status="已兑现";d.trust=(d.trust||0)+1;
        root.ChairOffice.adjustReputation(s,.3,"兑现对"+d.name+"的个人辅导约定");
      }
      return noted(s,d.name+"完成"+change);
    }
    if(type==="cancelAssist"){
      const p=s.papers.find(p=>p.id===a.id);
      if(!p||p.assisted!==s.term)return result(false,"本学期没有可以撤回的助理经费。");
      p.assisted=0;s.cash+=2;
      return noted(s,"撤回《"+p.title+"》的本期助理安排，退回 2 单位经费。");
    }
    if(type==="journal"||type==="assist"){
      const p=s.papers.find(p=>p.id===a.id);
      if(!p||p.stage==="录用")return result(false,"已录用的研究无法更改。");
      if(type==="journal"){
        if(p.stage==="在审"||p.stage==="返修")return result(false,"本轮投稿已经锁定，退稿后可改投。");
        if(!Object.hasOwn(journalNames,a.target))return result(false,"投稿方向无效。");
        p.target=a.target;return result(true,"投稿目标已设为"+journalNames[p.target]+"。");
      }
      if(p.stage==="在审")return result(false,"外审时间由编辑部决定，收到返修邀请后可以配备助理。");
      if(authorTime(s,p)<=0)return result(false,"请先为主笔安排研究时间，再给项目配备助理。");
      if(p.assisted===s.term||freeCash(s)<2)return result(false,"本期已配备助理或经费不足 2 单位。");
      p.assisted=s.term;s.cash-=2;return noted(s,"为《"+p.title+"》拨出 2 单位研究助理经费。");
    }
    if(type==="interview"||type==="offer"||type==="withdraw"){
      const c=s.candidates.find(c=>c.id===a.id);
      if(!c||!["open","counter"].includes(c.status))return result(false,"该候选人已结束本期求职。");
      if(type==="withdraw"){
        if(c.status!=="counter")return result(false,"目前没有需要撤回的报价。");
        s.reserved=Math.max(0,s.reserved-c.offer.startup);c.status="lost";rivalHire(s,c);
        return noted(s,"已退出对"+c.name+"的竞聘，预留启动经费已释放。");
      }
      if(type==="interview"){
        if(c.interviewed||!intervene(s))return result(false,"本期没有可用的访谈机会。");
        c.interviewed=true;
        c.hint=c.preference==="研究时间"?"愿意用两学期减课换取较低的薪酬。":c.preference==="薪资待遇"?"特别看重经常性薪资，参考期薪 "+c.salary+" 单位。":"看重同方向的合作者及研究启动经费。";
        return noted(s,c.name+"的试讲与学术访谈已归档。推荐人补充："+c.hint);
      }
      return offer(s,c,a);
    }
    if(type==="assessApplicant"||type==="admit"){
      if(s.term%2===0)return result(false,"博士招生窗口在每年秋季开放。");
      if(s.frozenSince)return result(false,"整改期间暂停新增长期资助承诺。");
      const p=s.applicants.find(p=>p.id===a.id);
      if(!p||p.status!=="open")return result(false,"这位申请人已完成录取。");
      if(!root.Talent.admissionSeats(s).remaining)return result(false,"本届两个博士资助名额已用完。");
      if(type==="assessApplicant"){
        if(p.assessed)return result(false,"这位申请人的研究面谈已归档。");
        if(!intervene(s))return result(false,"本学期的介入机会已用完。");
        p.assessed=true;
        return noted(s,"已完成"+p.name+"的研究面谈，三项材料已更新。");
      }
      if(s.students.length>=22||freeCash(s)<1)return result(false,"本期资助余量或培养容量不足。");
      const mentor=s.faculty.find(f=>f.id===a.mentorId)||s.faculty.find(f=>f.field===p.field)||s.faculty[0];
      const intake=root.Talent.studentTraits(s.seed,p.id,p.poolBonus||0);
      const methods=intake.methods;
      const d=student(s,p.name,mentor,Math.round(3+(methods-48)*.21),p.goal);
      d.intakeGoal=p.goal;d.intakeTerm=s.term;d.intakeSeen=!!p.assessed;
      d.field=p.field;d.applicationId=p.id;d.dossier=root.Talent.dossier(s,p,"student");
      root.People.link(s,p,d);
      root.Careers.prepare(s,d,intake);
      s.students.push(d);p.status="admitted";p.studentId=d.id;p.mentorId=mentor.id;
      s.promises.push({id:nextId(s,"m"),name:d.name,text:"按学期提供 1 单位博士资助",due:d.due,status:"履行中",kind:"fund",person:d.id});
      return noted(s,p.name+"接受资助，由"+mentor.name+"担任导师。");
    }
    return result(false,"未识别的操作。");
  }
  function offerAppeal(s,c,o){
    const rival=s.rivals.find(r=>r.id===c.opponentId&&r.cash>=6&&r.staff<12);
    const alumnus=c.alumId && s.alumni.find(a=>a.id===c.alumId);
    const aligned=s.faculty.some(f=>f.field===c.field);
    return o.salary*(c.preference==="薪资待遇"?2.35:1.7)+o.startup*.64+
      o.relief*(c.preference==="研究时间"?1.1:.65)+(s.reputation-45)*.033+
      (alumnus?1.2+bound((alumnus.trust||0)*.35,-1.5,1.5):0)+(aligned?.6:0)-(rival?.45:0);
  }
  function offerOutlook(s,c,o){
    const appeal=offerAppeal(s,c,o);
    let low=c.salary*1.7+1.7,high=low+2.3;
    if(c.interviewed){
      const midpoint=(low+high)/2;
      if(c.threshold<midpoint)high=midpoint;
      else low=midpoint;
    }
    const label=appeal>=high?"把握较高":appeal<low?"把握较低":"条件接近，仍有变数";
    return {label,appeal:round(appeal),low:Math.floor(low*10)/10,high:Math.ceil(high*10)/10};
  }
  function offer(s,c,a){
    if(s.frozenSince)return result(false,"财务整改中，长期岗位已冻结。");
    if(s.faculty.length+s.pendingHires.length>=12)return result(false,"目前 12 个教职岗位已满。");
    const retirement=root.People.profile(s,c,"candidate").retireTerm;
    if(retirement<=s.term)return result(false,"到岗前已达本职级退休年龄。");
    const sal=Number(a.salary),startup=Number(a.startup),relief=Number(a.relief);
    if(![sal,startup,relief].every(Number.isInteger)||sal<1||sal>6||startup<0||startup>8||relief<0||relief>4)return result(false,"请检查报价范围。");
    if(relief>retirement-s.term)return result(false,"减课承诺超出了预计在岗期限。");
    const old=c.status==="counter"?c.offer.startup:0;
    if(freeCash(s)+old<startup)return result(false,"可用经费不足以预留启动经费。");
    s.reserved-=old;c.offer={salary:sal,startup,relief};c.attempts++;
    if(offerAppeal(s,c,c.offer)>=c.threshold){
      c.status="hired";s.cash-=startup;
      const f=teacher(nextId(s,"f"),c.name,c.field,c.role,c.role==="讲师"?["teach","research","teach"]:["teach","research","mentor"],sal,s.term+27+Math.floor(rand(s)*26),root.Talent.facultySkills(s,c));
      c.hireId=f.id;f.dossier=root.Talent.dossier(s,c,"faculty");
      f.reliefUntil=s.term+relief;f.alumId=c.alumId;s.pendingHires.push(f);
      root.People.link(s,c,f);
      if(c.alumId)root.Scholars.alumniReturn(s,c,f);
      if(c.alumId){const z=s.alumni.find(d=>d.id===c.alumId);if(z){z.hired=true;z.destination="东岭大学";}}
      if(relief)s.promises.push({id:nextId(s,"m"),name:c.name,text:"每学期保留一格研究时间",due:f.reliefUntil,status:"履行中",kind:"relief",person:f.id});
      return noted(s,c.name+"签约，下学期到岗，期薪 "+sal+"，启动经费 "+startup+"。");
    }
    if(c.attempts===1){c.status="counter";s.reserved+=startup;c.counter=c.preference==="薪资待遇"?"希望提高经常性薪资。":c.preference==="研究时间"?"希望有更长的减课承诺。":"希望增加启动经费或薪资。";return noted(s,c.name+"提出还价："+c.counter);}
    c.status="lost";rivalHire(s,c);return noted(s,c.name+"婉拒了最终报价。");
  }
  function rivalHire(s,c){
    const r=s.rivals.find(r=>r.id===c.opponentId&&r.cash>=6&&r.staff<12);
    if(!r)return;
    r.staff++;r.cash-=3;r.hirings.push({name:c.name,field:c.field,salary:c.salary,left:12+Math.floor(rand(s)*12)});r.anchor=Math.min(92,r.anchor+.55);
    root.Scholars.hireAtRival(s,r,c);
    if(c.alumId){const a=s.alumni.find(x=>x.id===c.alumId);if(a)a.destination=r.name;}
  }
  function journalTitle(s,p){
    if(p.stage!=="工作论文" && p.submittedJournal)return p.submittedJournal;
    if(p.stage==="录用")return journalNames[p.target]||journalNames.field;
    if(p.target==="top")return "经济研究与论证季刊";
    if(p.target==="quick")return "经济学研究短笺";
    const field=p.topicField||s.faculty.find(f=>f.id===p.leadId)?.field;
    return fieldJournals[field]||"经济专题评论";
  }
  function authorTime(s,p){
    if(p.stage==="在审"||p.stage==="录用")return 0;
    const lead=s.faculty.find(f=>f.id===p.leadId);
    if(!lead)return 0;
    const shares=s.papers.filter(x=>x.leadId===lead.id&&(x.stage==="工作论文"||x.stage==="返修")).length;
    return lead.slots.filter(k=>k==="research").length/Math.max(1,shares);
  }
  function jointPairs(s){
    if(s.jointTraining===false)return [];
    const pairs=[];
    for(const f of s.faculty){
      if(!f.slots.includes("research")||!f.slots.includes("mentor"))continue;
      const drafts=s.papers.filter(p=>p.leadId===f.id&&["返修","工作论文"].includes(p.stage))
        .sort((a,b)=>(a.stage==="返修"?a.deadline:Infinity)-(b.stage==="返修"?b.deadline:Infinity)||a.id.localeCompare(b.id));
      const students=s.students.filter(d=>d.mentorId===f.id&&["工作论文","求职"].includes(d.stage))
        .sort((a,b)=>Number(b.field===f.field)-Number(a.field===f.field)||a.due-b.due||a.id.localeCompare(b.id));
      if(!drafts.length||!students.length)continue;
      const p=drafts[0],d=students[0];
      pairs.push({facultyId:f.id,teacher:f.name,studentId:d.id,student:d.name,paperId:p.id,title:p.title});
    }
    return pairs;
  }
  function paperGains(s,p,slots,pairs=jointPairs(s)){
    const lead=s.faculty.find(f=>f.id===p.leadId), rule=journalRules[p.target]||journalRules.field;
    const base=slots*(.56+(lead?.skill[1]||0)/160);
    const joint=pairs.some(pair=>pair.paperId===p.id)?1.12:1;
    const modifier=(p.assisted===s.term?1.5:1)*joint;
    return {write:Math.round(base*rule.write*modifier), revise:Math.round(base*rule.revise*modifier),
      nextWrite:Math.round(base*rule.write*joint),nextRevise:Math.round(base*rule.revise*joint)};
  }
  function paperView(s,p){
    const rule=journalRules[p.target]||journalRules.field;
    const authorSlots=authorTime(s,p);
    const gains=paperGains(s,p,authorSlots);
    const writing=p.stage==="工作论文", revising=p.stage==="返修";
    const plannedGain=writing?gains.write:revising?gains.revise:0;
    let earliestTerm=null;
    // Forecast with unchanged staffing, the current assistant contract and successful reviews.
    if(revising && gains.nextRevise>0){
      const extra=Math.ceil(Math.max(0,95-p.progress-gains.revise)/gains.nextRevise);
      if(s.term+extra<=p.deadline)earliestTerm=s.term+extra;
    }else if(writing && gains.nextWrite>0){
      const writes=Math.ceil(Math.max(0,48-p.progress-gains.write)/gains.nextWrite);
      const revisions=Math.ceil(25/gains.nextRevise);
      if(revisions<=rule.review)earliestTerm=s.term+writes+rule.review+revisions;
    }
    const journalInfo={name:journalTitle(s,p), review:rule.review, low:rule.min, high:rule.max};
    return {...p,authorSlots,plannedGain,earliestTerm,journalInfo};
  }
  function research(s,events,pairs){
    // Each active project draws exclusively on its named lead's research time.
    const active=s.papers.filter(p=>p.stage!=="录用");
    // Freeze shares for the whole term so an earlier submission cannot free up time retrospectively.
    const allocations=new Map(active.map(p=>[p.id,authorTime(s,p)]));
    for(const p of active){
      const f=s.faculty.find(f=>f.id===p.leadId);
      if(!f)continue;
      p.topicField ||= f.field;
      const rule=journalRules[p.target]||journalRules.field, journal=journalTitle(s,p);
      const slots=allocations.get(p.id), gain=paperGains(s,p,slots,pairs);
      if(p.stage!=="工作论文")p.submittedJournal ||= journal;
      if(p.stage==="工作论文"){
        p.progress=bound(p.progress+gain.write,0,100);
        if(slots>0 && p.progress>=48){
          p.stage="在审";p.submitted=s.term;p.progress=55;p.submittedJournal=journal;
          events.push("《"+p.title+"》完成投稿，进入《"+journal+"》外审。");
        }
      }else if(p.stage==="在审"){
        if(s.term-p.submitted<rule.review)continue;
        if(rand(s)<rule.reject){
          p.stage="工作论文";p.progress=30;events.push("《"+p.title+"》收到《"+journal+"》退稿，团队可选择新的投稿目标。");
        }else{
          p.stage="返修";p.progress=70;p.deadline=s.term+rule.review;
          events.push("《"+p.title+"》收到《"+journal+"》返修邀请，截止于"+date(p.deadline)+"。");
        }
      }else if(p.stage==="返修"){
        p.progress=Math.min(100,p.progress+gain.revise);
        if(slots>0 && p.progress>=95){
          root.Honors?.revised(s,p);
          if(rand(s)<rule.accept){
            p.stage="录用";p.progress=100;p.accepted=s.term;
            p.quality=Math.round(bound(rule.base+(f.skill[1]-70)*.30+rand(s)*9,rule.min,rule.max));
            s.ledger.works.push({id:p.id,title:p.title,quality:p.quality,journal});
            events.unshift("《"+p.title+"》获《"+journal+"》录用，代表作质量 "+p.quality+"。");
            if(p.target==="top"){
              const prior=f.skill[1];
              f.skill[1]=Math.min(100,prior+2);
              root.ChairOffice.adjustReputation(s,2,"《"+p.title+"》获综合顶刊录用");
              events.push(f.name+"完成综合顶刊发表，科研能力 "+prior+" → "+f.skill[1]+"。");
            }
          }else{
            p.stage="工作论文";p.progress=32;
            events.push("《"+p.title+"》按时交回，《"+journal+"》终审退稿，可改投。");
          }
        }else if(s.term>=p.deadline){
          p.stage="工作论文";p.progress=28;
          events.push("《"+p.title+"》返修逾期，稿件退回工作论文阶段。");
        }
      }
    }
    const candidates=s.faculty.filter(f=>f.slots.includes("research")&&!s.papers.some(p=>p.leadId===f.id&&p.stage!=="录用"));
    // Give new projects to the researchers who have waited longest for a paper.
    const latestProject=new Map();
    for(const [index,paper] of s.papers.entries())latestProject.set(paper.leadId,index);
    candidates.sort((a,b)=>(latestProject.get(a.id)??-1)-(latestProject.get(b.id)??-1));
    for(const f of candidates.slice(0,2)){const p=newPaper(s,f,null,0,7);s.papers.push(p);}
  }
  function training(s,events,pairs){
    const totals=s.students.length;
    const loads={};
    for(const d of s.students)loads[d.mentorId]=(loads[d.mentorId]||0)+1;
    let progressSum=0;
    for(const d of s.students){
      const f=s.faculty.find(x=>x.id===d.mentorId)||s.faculty[0];
      const attention=Math.min(1.8,f.slots.filter(x=>x==="mentor").length/(loads[f.id]||1));
      const delta=root.Careers.learn(s,d,f,attention);
      if(pairs.some(pair=>pair.studentId===d.id)){
        const before=d.traits.originality;
        d.traits.originality=Math.min(100,round(before+.5));
        d.development.push({term:s.term,text:"导学共研，研究构想 +"+round(d.traits.originality-before)+"。"});
      }
      progressSum+=bound(delta/9,0,1.12);
      const before=d.stage, prior=d.progress;
      d.progress=Math.min(100,round(d.progress+delta));
      d.lastLearning={gain:round(d.progress-prior),attention:round(attention),aligned:f.field===d.field};
      d.stage=studentStage(d.progress);
      if(before!==d.stage){
        s.ledger.milestones++;
        if(d.stage==="求职")events.push(d.name+"进入求职阶段，可安排一对一演练。");
      }
      root.Careers.autumnDraft(s,d,events);
      if(d.progress>=100){
        const graduate=root.Careers.graduate(s,d);
        events.unshift(d.name+"博士毕业，结束在读资助。"+(graduate.awaitingMarket && graduate.goal==="学术研究" && s.term%2 ? "学系将在春季继续支持求职。":""));
        if(d.goal!=="学术研究")root.Careers.professional(s,graduate,rand,events);
      }
    }
    s.students=s.students.filter(d=>d.progress<100);
    root.Careers.springMarket(s,rand,events,ranks(s));
    const coverage=Math.min(1,totals/7);
    const decided=s.ledger.outcomes.filter(a=>typeof a.matched==="boolean");
    const attainment=decided.length?decided.filter(a=>a.matched).length/decided.length:.58;
    return bound((totals?progressSum/totals:0)*62+attainment*23+15*coverage,0,100)*(0.37+.63*coverage);
  }
  function academicTeaching(s){
    const cap=seats(s),pop=undergrads(s),slots=slotSum(s,"teach"),usable=Math.min(1,cap/Math.max(1,pop));
    const skillSum=s.faculty.reduce((sum,f)=>sum+f.slots.filter(k=>k==="teach").length*f.skill[0],0)+(s.lecturer?87:0);
    const quality=skillSum/Math.max(1,slots+Number(s.lecturer));
    return bound(usable*52+(quality/100)*35+Math.min(1,usable*.9)*13,0,100);
  }
  function cohortForecast(s,teaching){
    const prior=s.autumnTeaching?.term===s.term-1?s.autumnTeaching:null;
    const previousQuality=prior?.quality??s.previous[3];
    const annualQuality=(previousQuality+teaching)/2;
    const annualSeats=((prior?.seats??undergrads(s))+seats(s))/2;
    const plan=72+(s.reputation-45)*.16;
    const demand=Math.round(bound(19+s.reputation*.41+annualQuality*.62,22,150));
    const capacity=Math.round(.7*plan+.3*annualSeats/4);
    return {newSize:Math.min(demand,capacity),annualQuality,demand,capacity};
  }
  function nextCohort(s,teaching,events){
    if(s.term%2===1){
      s.autumnTeaching={term:s.term, quality:teaching, seats:seats(s)};
      return;
    }
    const {newSize,annualQuality,demand,capacity}=cohortForecast(s,teaching);
    const old=s.undergradCohorts.pop();
    const retention=annualQuality<55?.92:annualQuality<72?.97:.995;
    s.undergradCohorts=s.undergradCohorts.map(n=>Math.max(1,Math.round(n*retention)));
    s.undergradCohorts.unshift(newSize);
    events.push("全年教学 "+Math.round(annualQuality)+" 分，新一届本科申请意愿 "+demand+" 人，校级计划与全年课位可承载 "+capacity+" 人，录取 "+newSize+" 人。"+old+" 人毕业，下学年按在籍人数结算学费。");
  }
  const departments=["代表作","发表数量","博士培养","本科教学"];
  const strategies=["代表作攻坚","集中投稿","导师组联培","核心课扩容"];
  const projects=["资助返修","增设写作营","资助联合指导","增开小班课"];
  function initiative(s,r){
    const signature=[0,3,2][r.style], target=cutoff(s);
    const score=total(r.scores);
    const pos=1+s.rivals.filter(q=>total(q.scores)>score).length+
      Number((s.history.at(-1)?.score??total(s.previous))>score);
    const priority=Math.abs(pos-target)<=2, late=(s.term-1)%10>=6;
    const weak=r.scores.map((n,i)=>(r.anchor+4-n)*(i===1 ? .42 : 1)+(signature===i?2.5:0));
    const focus=weak.indexOf(Math.max(...weak));
    const axis=[1,1,2,0][focus];
    const sprint=priority&&late;
    const cost=sprint?2.4:1.2;
    const funded=r.cash>=cost+(sprint?3:6);
    return {focus,axis,priority,sprint,cost,funded};
  }
  function intelligence(s,r){
    const plan=initiative(s,r), last=r.lastCampaign;
    return {strategy:strategies[plan.focus],focus:departments[plan.focus],priority:plan.priority,
      move:last?.move||(plan.funded?"拟"+projects[plan.focus]:"预留招聘经费"),delta:last?.delta??null};
  }
  function runRivals(s){
    const plans=s.rivals.map(r=>initiative(s,r));
    let index=0;
    for(const r of s.rivals){
      const plan=plans[index++], before=total(r.scores);
      for(const h of r.hirings)h.left--;
      const departing=r.hirings.filter(h=>h.left===0);
      for(const h of departing)root.Scholars.expireRivalHire(s,h,r);
      r.hirings=r.hirings.filter(h=>h.left>0);r.staff-=departing.length;
      if(r.staff>5&&s.term%6===0&&rand(s)<.44)r.staff--;
      r.cash=bound(r.cash+1.8+(r.style===1?.9:0)-r.hirings.reduce((v,h)=>v+h.salary*.33,0),0,60);
      const team=s.scholarWorld.external.filter(p=>p.schoolId===r.id&&p.retire>s.term);
      const best=Math.max(60,...team.map(p=>p.skill[plan.axis]));
      const funded=plan.funded&&r.cash>=plan.cost;
      if(funded)r.cash=round(r.cash-plan.cost);
      const experience=bound((best-65)/30,0,1);
      const boost=(funded ? .79 : .18)+.25*experience+(funded&&plan.sprint ? .46 : 0)+(s.v6Difficulty==="pressure" ? (funded ? .56 : .21) : 0);
      r.scores=r.scores.map((old,i)=>{
        const strength=(i===0&&r.style===0?6:i===3&&r.style===1?8:i===2&&r.style===2?8:0);
        const target=bound(r.anchor+strength+Math.min(3,r.hirings.length),28,97);
        // Projects decay with the usual 0.8 retention; a large faculty does not generate permanent bonuses.
        const gain=plan.focus===i?boost:(i===0&&plan.focus===1 ? .25*boost : 0);
        return bound((old*.80+target*.20)+(rand(s)-.5)*5+gain,20,98);
      });
      const move=funded?((plan.sprint?"冲刺 · ":"")+projects[plan.focus]+" −"+plan.cost):"暂缓投入，留款发薪";
      r.lastCampaign={term:s.term,move,delta:round(total(r.scores)-before)};
    }
  }
  function replaceChair(s,record){
    for(const row of record.table){
      if(row.self)continue;
      const r=s.rivals.find(x=>x.id===row.id);
      r.assessments.push({term:s.term,rank:row.rank,grade:row.grade,chair:r.chair});
      if(row.rank<=record.cutoff){if(row.rank<=10){r.cash+=4;r.anchor+=.3;}continue;}
      r.chair=person(s);r.generation++;r.style=(r.style+1+Math.floor(rand(s)*2))%3;
      r.anchor=bound(r.anchor+4+rand(s)*6,37,82);r.cash+=4;
    }
  }
  function transition(s,events){
    const leaving=s.faculty.filter(f=>f.retire<=s.term||f.departAfter<=s.term);
    const departingIds=new Set(leaving.map(f=>f.id));
    s.faculty=s.faculty.filter(f=>!departingIds.has(f.id));
    for(const f of leaving){
      root.Honors?.retire(s,f);
      const substitute=s.faculty.find(x=>x.field===f.field)||s.faculty.reduce((best,x)=>x.skill[2]>best.skill[2]?x:best,s.faculty[0]);
      const students=s.students.filter(d=>d.mentorId===f.id);
      for(const d of students){d.mentorId=substitute.id;d.mentorName=substitute.name;}
      const assignments=[];
      for(const p of s.papers.filter(p=>p.leadId===f.id&&p.stage!=="录用")){
        const lead=s.faculty.find(x=>x.id===p.successorId)||substitute;
        p.leadId=lead.id;p.leadName=lead.name;delete p.successorId;
        assignments.push("《"+p.title+"》由"+lead.name+"接手");
      }
      const rival=s.rivals.find(r=>r.id===f.departRivalId);
      if(rival){
        if(!f.moveSeatReserved)rival.staff++;
        if(!f.movePaid)rival.cash=Math.max(0,rival.cash-3);
        rival.hirings.push({name:f.name,field:f.field,salary:f.salary+1,left:Math.max(1,f.retire-s.term)});
        rival.anchor=Math.min(92,rival.anchor+.55);
      }
      root.Scholars.depart(s,f,rival);
      const outcome=f.departAfter<=s.term?"转任"+f.departTo:"按期退休";
      if(f.id==="f8" && outcome==="按期退休"){
        const reply=s.office?.history.find(x=>x.code==="xu8");
        const text=reply?.choice==="pick0"?"“刚才你在黑板上写错的那一行，我当年也写错过。还好，现在你会自己改了。”":
          reply?.choice==="pick1"?"“翻了翻你们重印的讲义。那页折角也印出来了。那是当年你问得我没答上来的地方。”":
          "“那天果然有个学生问了第二个问题。我没答上来。下次你在课上替我讲吧。”";
        oldMail8(s,"farewell8","许承平","钥匙还了，粉笔我带走了",text,"许承平教授退休，办公室的门牌换了。",events);
      }
      const handover=students.length?students.length+" 位博士生转由"+substitute.name+"指导。":"";
      events.push(f.name+outcome+(outcome==="按期退休"?"（"+root.People.profile(s,f,"faculty").retireAge+" 岁）":"")+"。"+handover+(assignments.length?assignments.join("，")+"。":""));
    }
    if(s.pendingHires.length){
      for(const f of s.pendingHires)root.Honors?.arrival(s,f,s.term+1);
      events.push(s.pendingHires.map(f=>f.name).join("、")+"将在新学期到岗。");s.faculty.push(...s.pendingHires);s.pendingHires=[];
    }
  }
  function oldMail8(s,code,person,title,body,summary,events){
    if(!s.chair8 || s.prologue8 || !s.office || s.office.history.some(x=>x.code===code))return;
    s.office.history.push({term:s.term,type:"story",story8:true,code,person,title,body,summary});
    events.unshift(person+"来信 · "+title+"　"+body);
  }
  function reviewMail8(s,r,events){
    if(!s.chair8 || s.prologue8)return;
    const other=r.table.find(x=>x.id==="r18");
    if(!other)return;
    const record="第 "+r.cycle+" 轮正式评估，东岭第 "+r.rank+" 名，栖霞第 "+other.rank+" 名。";
    if(r.rank<other.rank){
      oldMail8(s,"won8","章明远","这回得把榜单倒过来看了",
        "“排名看到了。干得不错。对了，听说你们在招一位很好的年轻人，栖霞也有兴趣。这个消息，请不要写在贺信里。”",record,events);
    }else if(!s.ended && (r.cycle===1 || r.challenge?.id==="r18")){
      const advice=[["代表作质量",r.quality,"最好的三篇，得给人留时间慢慢磨。"],
                    ["发表数量",r.quantity,"和大家一起翻翻那些写到一半、说好下周就改的稿子。"],
                    ["博士发展",r.phd,"带学生的人，课表上得留出指导时间。"],
                    ["本科教学",r.teaching,"先看看谁的课还排着长队。"]].sort((a,b)=>a[1]-b[1])[0];
      oldMail8(s,"advice8","章明远",r.challenge?.id==="r18"?"挑战书，我还留着":"第一份成绩单",
        "“看了你们的分项，"+advice[0]+"这回吃了亏。"+advice[2]+"至于那份五年规划，别全交给最会写规划的人。”",record,events);
    }else if(s.ended && !s.won){
      oldMail8(s,"leaving8","章明远","下周的午饭",
        "“有空回来一趟吧。老地方，食堂二楼。这回我们只吃饭，不谈排名。”",record,events);
    }
  }
  // One optional public target for each five-year review. No changes to the review weights.
  function invite(s, id, sign=false) {
    const period=cycle(s.term);
    if (s.ended || (s.term-1)%10>=2 || s.challenges?.some(c=>c.cycle===period))
      return result(false,"本轮承诺已封存。下轮前两学期可再报名。");
    const table=ranks(s), opp=table.find(r=>!r.self&&r.id===id), me=table.find(r=>r.self);
    if(!opp || opp.rank>Math.max(3,me.rank-1))return result(false,"请选择排名更靠前的院系，或挑战前三名。");
    const level=opp.rank<=3?3:opp.rank<=8?2:1;
    const plan={id,cycle:period,term:s.term,name:opp.name,start:opp.rank,bonus:2*level+1,prestige:level};
    if(!sign)return plan;
    (s.challenges||=[]).push(plan);
    return noted(s,"本轮立下目标，五年评估时超过"+plan.name+"。");
  }
  function settleChallenge(s,record,events){
    const c=s.challenges?.find(x=>x.cycle===record.cycle&&!x.closed);
    if(!c)return;
    const other=record.table.find(r=>r.id===c.id);
    if(!other)return;
    c.closed=true;c.won=record.rank<other.rank;c.theirs=other.rank;c.ours=record.rank;
    const note=c.won?"目标达成，获经费 +"+c.bonus+"、声望 +"+c.prestige+"。":"未能超越，声望 −1。";
    if(c.won)s.cash=round(s.cash+c.bonus);
    root.ChairOffice.adjustReputation(s,c.won?c.prestige:-1,"校际挑战 · "+c.name);
    c.outcome="校际挑战 · 东岭第 "+c.ours+" 名，"+c.name+"第 "+c.theirs+" 名。"+note;
    record.challenge={...c};events.unshift(c.outcome);
  }
  function advance(s){
    root.ChairOffice.settleDefault(s);
    const wasFrozen=!!s.frozenSince;
    const events=[],t=s.term,fin=finance(s),teaching=academicTeaching(s),waiting=wait(s);
    s.cash=round(s.cash+fin.net);
    root.Honors?.paid(s);
    for(const p of s.promises){
      if(p.kind!=="meeting"||p.status!=="待兑现")continue;
      const d=s.students.find(x=>x.id===p.person)||root.Careers.pending(s,p.person);
      if(!d){p.status="已毕业";continue;}
      if(p.due===s.term){p.status="失约";d.trust=(d.trust||0)-1;d.prep=Math.max(0,d.prep-4);root.ChairOffice.adjustReputation(s,-1.6,"未兑现对"+d.name+"的个人辅导承诺");events.push("没有兑现对"+p.name+"的个人辅导，其求职准备和对系里的信任受损。");}
    }
    const beforeTraining=root.FacultyPromotion.startTermReview(s);
    if(t%2){s.cohortCourses||={};s.cohortCourses[t]||=root.Careers.plan(s).course;}
    const pairs=jointPairs(s);
    const phd=training(s,events,pairs);research(s,events,pairs);
    if(pairs.length)events.push("导学共研："+pairs.map(x=>x.teacher+"与"+x.student+"合作《"+x.title+"》").join("、")+"。");
    root.FacultyPromotion.recordTerm(s,beforeTraining);
    root.AcademicMarket.train(s,events,beforeTraining.students);
    root.Scholars.settle(s,events,beforeTraining);
    s.ledger.n++;s.ledger.teaching+=teaching;s.ledger.phd+=phd;
    events.push("本学期提供 "+seats(s)+" 个本科席位，"+(waiting?waiting+" 人仍在候补":"选课需求全部满足")+"；经常性收支 "+(fin.net>=0?"+":"")+fin.net+"。");
    for(const p of s.promises){
      if((p.kind==="coach"||p.kind==="relief")&&p.due<=s.term&&p.status!=="已兑现"){p.status="已兑现";events.push("已兑现对"+p.name+"的承诺："+p.text+"。");}
    }
    if(t%2===0){
      for(const c of s.candidates){
        if(c.status==="counter"){s.reserved-=c.offer.startup;c.status="lost";rivalHire(s,c);}
        else if(c.status==="open"&&rand(s)<.55){c.status="lost";rivalHire(s,c);}
      }
      s.reserved=Math.max(0,s.reserved);
    }
    runRivals(s);root.AcademicMarket.settleSpring(s,events);
    const table=ranks(s,t%10===0),self=table.find(x=>x.self);
    s.history.push({term:t,cash:round(s.cash),rank:self.rank,score:self.score,teaching:self.teaching,phd:self.phd,quality:self.quality,quantity:self.quantity,waitlist:waiting});
    const report={term:t,title:date(t)+"系务纪要",events:[],assessment:null};
    if(s.cash<0&&!s.frozenSince){s.frozenSince=t%2===0?t+2:t+1;events.unshift("刚性支出出现缺口，学校垫付。招聘和新增博士资助冻结至"+date(s.frozenSince)+"审查。");}
    else if(s.frozenSince&&t>=s.frozenSince){
      if(s.cash<0){s.ended=true;s.ending="财务解聘";events.unshift("到期审查仍有 "+round(-s.cash)+" 单位缺口，校方终止本届主任任期。");}
      else{s.frozenSince=0;events.push("完成财务整改，招聘与资助权限恢复。");}
    }
    if(s.chair8&&!s.prologue8&&t>=4&&t<=12&&!s.office?.history.some(r=>r.code==="colleague8")){
      const colleague=s.scholarWorld.external.find(x=>x.id==="league-r18-1"&&x.schoolId==="r18"&&!x.signedAway&&x.retire>t+5);
      if(colleague&&s.faculty.length+s.pendingHires.length<12&&
        seedInt(String(s.seed)+"-qixia-"+t)%100<7&&root.AcademicMarket.view(s).external.find(x=>x.id===colleague.id&&x.status==="open")){
        oldMail8(s,"colleague8",colleague.name,"那篇返修稿的下文",
        "“还记得你帮忙找助理改的高铁论文吗？稿子上个月见刊了。我的晋升材料倒还在外审。听说东岭要招人，方便的话，哪天聊聊？”",
        "可到「师资与引才」的在职引才中联系"+colleague.name+"。是否签约取决于双方条件。",events);
      }
    }
    if(s.challenges?.some(c=>c.term===t && c.id==="r18")){
      oldMail8(s,"challenge8","章明远","挑战书收到",
        "“听说你要超过栖霞。我把这封信带去了系务会。这些年第一次，没人提议把讨论留到下次开会。”",
        "本轮评估封存时，东岭名次要排在栖霞之前。",events);
    }
    if(t%10===0){
      const done=cycle(t);
      const record={cycle:done,term:t,cutoff:cutoff(s),rank:self.rank,grade:self.grade,score:self.score,quality:self.quality,quantity:self.quantity,teaching:self.teaching,phd:self.phd,table:deep(table),bestWorks:[...s.ledger.works].sort((a,b)=>b.quality-a.quality).slice(0,3),graduates:s.ledger.outcomes.length};
      record.rivalsReplaced=table.filter(x=>!x.self&&x.rank>record.cutoff).map(x=>x.name);
      settleChallenge(s,record,events);
      s.history.at(-1).cash=round(s.cash);
      s.assessments.push(record);report.assessment=record;
      events.unshift("第 "+done+" 轮评估封存，全体 20 系中排名第 "+self.rank+"，评级 "+self.grade+"。");
      replaceChair(s,record);
      if(!s.ended){
        if(self.rank>record.cutoff){s.ended=true;s.ending="评估解聘";}
        else if(t===50){s.ended=true;s.won=true;s.ending="五届圆满卸任";}
        else{s.grant=self.rank<=4?4:self.rank<=10?2:0;s.grantUntil=t+10;root.ChairOffice.adjustReputation(s,self.rank<=4?8:self.rank<=10?4:1,"第"+done+"轮学科评估获"+self.grade+"档");events.push("成功续任。下一周期获每学期 "+s.grant+" 单位专项经费。");}
      }
      reviewMail8(s,record,events);
      if(!s.ended){s.previous=scores(s,true);s.ledger=stats();}
    }else if(t%2===0){
      const two=[["代表作",self.quality],["发表数量",self.quantity],["博士培养",self.phd],["本科教学",self.teaching]].sort((a,b)=>a[1]-b[1]).slice(0,2).map(x=>x[0]);
      events.push("年度通报：目前预计第 "+self.rank+" 名；相对薄弱的两项为"+two.join("、")+"。");
    }
    root.ChairOffice.completeTerms(s);
    root.Honors?.settle(s,t,waiting,wasFrozen,events);
    if(!s.ended){
      nextCohort(s,teaching,events);transition(s,events);
      s.term++;s.interventions=2;s.discount=false;s.lecturer=false;s.assistSpent=0;
      root.FacultyPromotion.applyRaises(s);
      root.ChairOffice.applyTerms(s,events);
      if(s.term%2===1)market(s);
      root.ChairOffice.openTerm(s);remember(s);root.Honors?.opening(s);
    }
    report.events=[...events,...s.actionsLog];s.actionsLog=[];s.reports.push(report);
    return {ok:true,message:s.ended?s.ending:date(t)+"已结算。",report};
  }
  root.Game={create,view,act,invite,grade,date,journalNames,offerOutlook,cutoff,initiative,VERSION:8};
})(typeof globalThis!=="undefined"?globalThis:window);

;/* chair module */
/* Yearbook portraits. Keep the same sitter through all four age plates. */
(function (root) {
  "use strict";
  const escapeName = name => String(name ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[c]);

  function face(bio) {
    const seed = bio.portraitSeed >>> 0;
    const column = seed % 12;
    const agePlate = bio.age < 32 ? 0 : bio.age < 46 ? 1 : bio.age < 59 ? 2 : 3;
    const row = agePlate + (bio.gender === "女" ? 0 : 4);
    const mirrored = (seed >>> 12) & 1;
    const ink = (seed >>> 16) % 5;
    const style = '--face-x:' + (100 * column / 11) + '%;--face-y:' + (100 * row / 7) +
      '%;--face-direction:' + (mirrored ? -1 : 1) + ';';
    return '<span aria-hidden="true" class="person-face face-ink-' + ink + '" data-portrait-id="' +
      seed + '" data-gender="' + bio.gender + '" style="' + style + '"></span>';
  }

  function label(bio, options) {
    const retirement = options?.retirement && bio.retireAge ? ' · ' + bio.retireAge + ' 岁退休' : '';
    return '<span class="facecard-caption">' + bio.gender + ' · ' + bio.age + ' 岁' + retirement + '</span>';
  }

  root.FaceCard = {
    portrait8:face,
    avatar(state, p, kind) { return face(root.People.profile(state, p, kind)); },
    caption(state, p, kind, options) { return label(root.People.profile(state, p, kind), options); },
    person(state, p, kind, options) {
      const bio = root.People.profile(state, p, kind);
      return '<span class="facecard-person' + (options?.compact ? ' facecard-compact' : '') + '">' +
        face(bio) + '<span class="facecard-copy"><span class="facecard-name">' + escapeName(p.name) +
        (state.chair8 && p.id==="f2" ? '<small class="self-mark8" style="display:inline-block;margin-inline-start:4px;padding:1px 5px;border-radius:5px;font-size:11px;line-height:1.4;font-weight:650;background:#e0e9ff;color:#2748ac">你</small>':'') +
        '</span>' + label(bio, options) + '</span></span>';
    }
  };
})(globalThis);

;/* chair module */
(function () {
  'use strict';

  const roleNames = { teach: '本科授课', research: '论文研究', mentor: '博士指导', admin: '主任行政', service: '讲席服务' };
  const journals = { top: '冲刺顶刊', field: '领域期刊', quick: '快速发表' };
  const weights = { quality: 30, quantity: 10, phd: 30, teaching: 30 };
  const measureNames = { quality: '代表作质量', quantity: '发表数量', phd: '博士发展', teaching: '本科教学' };
  const memory = { tab: {}, paperId: null, editor: null, offer: null, advisers: {}, mark: null };
  const html = v => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const num = (v, digits = 1) => Number.isFinite(Number(v)) && v != null ? String(Number(Number(v).toFixed(digits))) : '—';
  const percent = v => Math.max(0, Math.min(100, Number(v) || 0));
  const rows = (list, render) => (list || []).map(render).join('');
  const portrait = (state, person, kind, compact = false) => FaceCard.person(state, person, kind, {compact, retirement: kind === 'faculty' || kind === 'candidate'});
  const subtitle = text => '<p class="gp-help">' + html(text) + '</p>';
  const empty = text => '<p class="gp-empty">' + html(text) + '</p>';
  const pill = (s, cl = '') => '<span class="gp-pill ' + cl + '">' + html(s) + '</span>';
  const stamp = v => '第 ' + num(v.year) + ' 年 · ' + html(v.season) + '学期';
  const date = term => '第 ' + Math.ceil(term / 2) + ' 年' + (term % 2 ? '秋' : '春');
  const attr = obj => Object.entries(obj || {}).map(([k,val]) => ' data-' + k + '="' + html(val) + '"').join('');
  function btn(label, action, data = {}, cls = '', disabled = false) {
    return '<button type="button" class="gp-btn ' + cls + '"' + attr({op:action,...data}) + (disabled ? ' disabled' : '') + '>' + html(label) + '</button>';
  }
  function header(title, sub, v) {
    return '<header class="gp-header"><div><h1>' + html(title) + '</h1>' + subtitle(sub) + '</div><span class="gp-stamp">' + stamp(v) + '</span></header>';
  }
  const block = (title, desc, body, side = '') => '<section class="gp-block"><div class="gp-section-head"><div><h2>' + html(title) + '</h2>' + (desc ? subtitle(desc) : '') + '</div>' + side + '</div>' + body + '</section>';
  const stats = pairs => '<div class="gp-stat-grid">' + rows(pairs, ([k,v])=>'<div class="gp-stat"><small>' + html(k) + '</small><strong>' + html(v) + '</strong></div>') + '</div>';
  const facts = pairs => '<ul class="gp-fact">' + rows(pairs, ([k,v])=>'<li><span>' + html(k) + '</span><b>' + html(v) + '</b></li>') + '</ul>';
  const meter = val => '<div class="gp-meter" role="meter" aria-label="进度" aria-valuenow="' + percent(val) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + percent(val) + '%"></i></div>';
  const options = (entries, selected) => rows(entries, ([val,label])=>'<option value="' + html(val) + '"' + (String(val) === String(selected) ? ' selected' : '') + '>' + html(label) + '</option>');
  function tabBar(page, list, active) {
    return '<div class="gp-tabs gp-tabs-'+html(page)+'" aria-label="页面分区">' + rows(list,([id,label,short])=>'<button type="button" class="gp-tab' + (id===active?' on':'') + '" aria-pressed="' + (id===active) + '"' + attr({op:'tab',page,tab:id}) + '>' + (short?'<span class="gp-wide-label">'+html(label)+'</span><span class="gp-small-label">'+html(short)+'</span>':html(label)) + '</button>') + '</div>';
  }
  function mobilePicker(label, key, entries, selected) {
    if (!entries.length) return '';
    return '<label class="gp-mobile-picker"><span>'+html(label)+'</span><select data-pick="'+key+'">'+options(entries,selected)+'</select></label>';
  }
  function preview(s, action, payload) {
    const draft = JSON.parse(JSON.stringify(s));
    const result = Game.act(draft, action, payload);
    return { result, next: Game.view(draft) };
  }
  function marker(s,v) {
    return [s.seed || '',v.term,v.ended ? 1 : 0].join('/');
  }
  function workload(v,f){
    const projects=v.papers.filter(p=>p.leadId===f.id&&p.stage!=='录用');
    const students=v.students.filter(d=>d.mentorId===f.id).length;
    const warnings=[],idle=[];
    if(f.retire>=v.term && f.retire-v.term<=3 && f.retire<=(f.departAfter??Infinity)){
      warnings.push(date(f.retire)+'学期末退休，目前负责 '+projects.length+' 篇在研稿件、'+students+' 名博士生。');
    }
    if(f.slots.includes('mentor')&&!students){
      idle.push('mentor');warnings.push('指导时间已排入，名下暂无在读博士。');
    }
    if(f.slots.includes('research')&&projects.length&&projects.every(p=>p.stage==='在审')){
      idle.push('research');warnings.push('稿件正在外审，增加研究格无法提前收到回信。');
    }
    for(const p of projects){
      if(!p.authorSlots && p.assisted===v.term)warnings.push('《'+p.title+'》已配助理，主笔暂无研究时间。');
      if(p.stage==='返修'&&p.deadline<=v.term && p.progress+p.plannedGain<95){
        warnings.push('《'+p.title+'》本学期到期，按现排班预计进度 '+num(Math.min(100,p.progress+p.plannedGain))+' / 95。');
      }
    }
    return {students,projects,warnings,idle};
  }
  const own8=(s,id,name)=>s.chair8&&id==='f2'?name+'（你）':name;
  function schedule(s,v) {
    let body = header('排班与科研','调整教师时间，查看课位、博士指导与论文进度。',v);
    if(!v.ended)body=body.replace('</header>','<button class="btn btn-small" data-main="planner7">试排课表</button></header>');
    body += stats([['核心课候补',num(v.waitlist)+' 人'],['机动经费',num(v.cash)],['研究时间',num(v.researchSlots)+' 格'],['指导时间',num(v.mentorSlots)+' 格']]);
    const staff = v.faculty || [];
    const assigned=staff.find(f=>f.id===memory.staffId)||staff[0];
    const active=memory.tab.schedule||'staff';
    body+=tabBar('schedule',[['staff','教师排班'],['papers','论文项目'],['teaching','本科课务']],active);
    const picker=mobilePicker('选择教师','faculty',staff.map(f=>[f.id,own8(s,f.id,f.name)+' · '+f.field]),assigned?.id);
    const drop = '<div class="gp-dragbar" aria-label="时间格拖放目标">' + rows(Object.entries(roleNames).filter(([k])=>['teach','research','mentor'].includes(k)),([k,lab])=>'<div class="gp-dropzone" data-drop="' + k + '">投放至' + lab + '</div>') + '</div>';
    const ledger = '<div class="gp-ledger">' + rows(staff, f => {
      const edit = memory.editor && memory.editor.id === String(f.id) ? memory.editor : null;
      const load=workload(v,f);
      const chips = rows(f.slots,(kind,index)=>{
        const guard = (f.lockedSlots || []).includes(index);
        const fixed = kind==='admin' || guard, selected = edit && edit.index===index;
        return '<button type="button" draggable="' + (!fixed && !v.ended) + '" class="gp-slot ' + html(kind) + (load.idle.includes(kind)?' idle':'') + (selected?' selected':'') + '"' + attr({op:'edit-slot',id:f.id,index}) + ' aria-label="' + html(f.name+'，第'+(index+1)+'格，'+roleNames[kind]+(kind==='service'?'，讲席合同保护':guard && kind!=='admin'?'，减课承诺保护':'')) + '"' + ((fixed||v.ended)?' disabled':'') + '>' + (guard && kind!=='admin'?'◦ ':'') + html(roleNames[kind] || kind) + '</button>';
      });
      let editor = '';
      if(edit){
        const current=f.slots[edit.index], choice=edit.kind;
        let feedback='选择一项安排，先查看对本学期的影响。', allowed=false;
        if(choice && current!==choice){
          const out=preview(s,'slot',{id:f.id,index:edit.index,kind:choice});
          allowed=!!out.result.ok;
          if(allowed){
            const n=out.next;
            const after=n.faculty.find(p=>p.id===f.id);
            feedback='核心课候补 '+num(v.waitlist)+' → '+num(n.waitlist)+' 人。研究 '+num(v.researchSlots)+' → '+num(n.researchSlots)+' 格，指导 '+num(v.mentorSlots)+' → '+num(n.mentorSlots)+' 格。';
            const work=workload(n,after);
            feedback+=work.projects.slice(0,2).map(p=>'《'+p.title+'》本期进度 +'+num(p.plannedGain)+'。').join('')+work.warnings.join('');
            const pair=n.jointPairs.find(x=>x.facultyId===f.id);
            if(pair)feedback+=' 可与'+pair.student+'导学共研。';
          }else feedback=out.result.message || '这个时间格暂时不能调整。';
        }
        const choices='<div class="gp-actions gp-slot-choices">' + rows(Object.entries(roleNames).filter(([k])=>['teach','research','mentor'].includes(k)),([k,name])=>'<button type="button" class="gp-choice' + ((choice || current)===k?' on':'') + '" aria-pressed="'+((choice||current)===k)+'"' + attr({op:'choose-slot',kind:k}) + '>' + html(name) + '</button>')+'</div>';
        editor='<div class="gp-chooser"><h3>'+html(f.name)+' · 第 '+(edit.index+1)+' 格</h3>'+choices+'<p class="gp-note" aria-live="polite">'+html(feedback)+'</p><div class="gp-actions">'+btn('应用安排','apply-slot',{},'primary tight',!allowed || v.ended)+btn('取消','close-slot',{},'tight')+'</div></div>';
      }
      const current=load.projects.filter(p=>p.stage==='返修').length;
      const facts='教 '+num(f.skill[0])+' · 研 '+num(f.skill[1])+' · 导 '+num(f.skill[2]);
      const note=load.warnings.length?'<p class="gp-schedule-warn">'+html(load.warnings.join(' '))+'</p>':'';
      const pair=v.jointPairs.find(x=>x.facultyId===f.id);
      const match=assigned===f;
      const detail=match?'<div class="v6-facnotes">'+(load.projects.map(p=>'<button type="button" class="gp-project-link"'+attr({op:'jump-paper',id:p.id})+'>《'+html(p.title)+'》</button> · '+html(p.stage)+' · 本期 +'+num(p.plannedGain)).join('<br>')||'本学期暂无在研稿件。')+(pair?'<br>与'+html(pair.student)+'共研，稿件进度 ×1.12，学生构想 +0.5。':'')+'</div>':'';
      return '<div class="gp-facrow'+(match?' v6-selected':'')+'"><div class="gp-staff-info"><button type="button" class="v6-facpick" data-op="staff-papers" data-id="'+html(f.id)+'" aria-pressed="'+match+'">'+portrait(s,f,'faculty',true)+'</button><small>'+html(f.role+' · '+f.field)+'</small><small>'+html(facts)+'</small><small>'+load.students+' 位博士 · '+current+' 篇返修</small></div><div class="gp-slots">'+chips+'</div>'+editor+note+detail+(match?successionMenu(v,f):'')+'</div>';
    }) + '</div>';
    const summary=block('教学与本科招生','按当前排班估算，春季结算时封存全年结果。', facts([['本学期课位',v.capacity+' / '+v.requiredSeats],['预计教学质量',num(v.teachingScore)+' / 100'],['预计下届本科录取',v.cohortForecast.newSize+' 人'],['当前本科生学费',num(v.finance.tuition)+' 单位 / 学期']]));
    const roster=block('本学期时间表','点选一格预览调整效果，确认后生效。',picker+drop+ledger,btn('还原草稿','reset-plan',{},'tight',v.ended));
    let canHire = !v.ended, previewText='本学期临聘讲师加开一班。';
    if(!v.ended){
      const sim=preview(s,'lecturer',{});
      if(sim.result.ok)previewText='核心课候补 '+num(v.waitlist)+' → '+num(sim.next.waitlist)+' 人，机动经费 '+num(v.cash)+' → '+num(sim.next.cash)+'。';
      else {previewText=sim.result.message || previewText;canHire=false;}
    }
    const lecturer=block('临时代课',v.lecturer?'本学期已安排一位讲师。':'本学期可增开一个班。','<div class="gp-action-row"><span>'+html(previewText)+'</span>'+'<div class="gp-actions">'+btn(v.discount?'已协调教务处':'协调代课费 · 1 次介入','coordinate',{},'tight',v.ended||v.discount||v.interventions<=0)+btn(v.lecturer?'撤销临聘':'聘用讲师','lecturer',{},'primary',!canHire)+'</div>'+'</div>');
    return body+'<div class="v6-workgrid" data-schedule-view="'+html(active)+'"><div class="gp-schedule-left"><div class="gp-roster-pane">'+roster+'</div><div class="gp-teaching-pane">'+lecturer+summary+'</div></div><aside class="v6-research-side">'+research(s,v,true)+'</aside></div>';
  }

  function compareDossiers(s,people,kind) {
    const files=people.filter(p=>p.dossier?.observations?.length);
    if(!files.length)return '';
    const labels=[...new Set(files.flatMap(p=>p.dossier.observations.map(o=>o.label)))];
    const head=rows(files,p=>'<th scope="col">'+portrait(s,p,kind,true)+'</th>');
    const body=rows(labels,label=>'<tr><th scope="row">'+html(label)+'</th>'+rows(files,p=>{
      const o=p.dossier.observations.find(item=>item.label===label);
      return '<td>'+(o?num(o.low,0)+'–'+num(o.high,0):'—')+'</td>';
    })+'</tr>');
    return block('候选人对照','每项能力以 100 分为满分。区间越宽，现有材料留下的疑问越多。','<div class="gp-table-wrap"><table class="gp-table gp-compare" aria-label="候选人能力估计区间"><thead><tr><th scope="col">能力估计</th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>');
  }
  function dossierNotes(dossier, archivedLabel='') {
    if(!dossier?.observations?.length)return '';
    const notes=rows(dossier.observations,o=>'<div><dt>'+html(o.label)+(archivedLabel?' <span>'+num(o.low,0)+'–'+num(o.high,0)+'</span>':'')+'</dt><dd>'+html(o.evidence)+'</dd></div>');
    const file='<div class="gp-file">'+(dossier.source?'<div class="gp-file-source">'+html(dossier.source)+'</div>':'')+'<dl>'+notes+'</dl>'+(dossier.inspected&&dossier.followUp?'<p class="gp-note">'+html(dossier.followUp)+'</p>':'')+'</div>';
    return archivedLabel?'<details class="gp-report"><summary>'+html(archivedLabel)+'</summary>'+file+'</details>':file;
  }
  function promotions(s,v) {
    const p=v.promotions;
    if(!p)return block('青年教师晋升','',empty('当前没有评审材料。'));
    const cards=rows(p.cases,f=>{
      const tenure=f.terms>=f.requiredTerms;
      const routes=rows(f.routes,r=>'<div class="gp-route'+(r.met?' met':'')+'"><strong>'+html(r.label)+'</strong><span>'+html(r.detail)+'</span><small>'+html(r.met?'已达标':'积累中')+'</small></div>');
      const benefit=f.route&&Number.isFinite(f.skillAfter)?f.route+'能力 '+num(f.skillBefore)+' → '+num(f.skillAfter)+'。':'';
      return '<article class="gp-subcard"><div class="gp-row"><h3>'+portrait(s,v.faculty.find(teacher=>teacher.id===f.id)||f,'faculty')+'</h3>'+pill(f.eligible?'已具备资格':'积累中',f.eligible?'ink':'neutral')+'</div>'+subtitle(f.role+' → '+f.target)+'<div class="gp-route-list"><div class="gp-route'+(tenure?' met':'')+'"><strong>任职学期</strong><span>'+num(f.terms)+' / '+num(f.requiredTerms)+' 学期</span><small>'+html(tenure?'已达标':'积累中')+'</small></div>'+routes+'</div>'+subtitle(benefit+'晋升后期薪从 '+num(f.salary)+' 调至 '+num(f.nextSalary)+'，下学期生效。')+'<p class="gp-note">'+html(f.reason)+'</p><div class="gp-action-row">'+btn('提名晋升','nominate',{id:f.id},'primary tight',v.ended||!f.canNominate)+'</div></article>';
    });
    const legacy=p.cases.some(f=>f.legacy)?'<p class="gp-note">此任期从旧存档接续。档案已补入可查的录用论文，教学与指导业绩从更新后的首个结算学期起累计。</p>':'';
    const roster=block('副教授晋升评审','讲师和助理教授任职满三个学期后，教学、研究、培养三条路径中有一条达标即可参评。每个春季可提名一人。',cards?'<div class="gp-grid gp-promotion-grid">'+cards+'</div>'+legacy:empty('目前没有待晋升的青年教师。'),pill(p.isSpring?(p.used?'本春名额已用':'春季评审开放'):'下次评审在春季',p.isSpring&&!p.used?'gold':'neutral'));
    const history=rows([...(p.history||[])].sort((a,b)=>b.term-a.term),r=>'<li><div class="gp-row"><h3 class="gp-archived-person">'+FaceCard.avatar({...s,term:r.term},r,'faculty')+html(r.name)+'</h3>'+pill(date(r.term),'neutral')+'</div>'+subtitle(r.from+' → '+r.to+' · '+r.route+' · 期薪 '+num(r.salary)+' → '+num(r.nextSalary))+'</li>');
    return roster+block('晋升记录','',history?'<ul class="gp-list">'+history+'</ul>':empty('首位教师晋升后，这里将记录评审路径和薪资变化。'));
  }
  function successionMenu(v,f){
    const departure=Math.min(f.retire,f.departAfter??Infinity);
    if(v.ended||departure>v.term+3)return '';
    const projects=v.papers.filter(p=>p.leadId===f.id&&p.stage!=='录用');
    if(!projects.length)return '';
    const available=v.faculty.filter(x=>x.id!==f.id&&Math.min(x.retire,x.departAfter??Infinity)>departure);
    const choices=[['','自动安排'],...available.map(x=>[x.id,x.name+' · '+x.field])];
    return '<details class="gp-report"><summary>离任交接 · '+projects.length+' 篇在研稿件</summary>'+rows(projects,p=>
      '<label class="gp-label">《'+html(p.title)+'》接手人<select data-successor="'+html(p.id)+'">'+options(choices,p.successorId||'')+'</select></label>'
    )+'</details>';
  }
  function people(s,v) {
    const active=memory.tab.people || 'market', cands=v.candidates||[];
    let content=header('师资与招聘','比较应聘材料、组合报价，也可以为在系青年教师提名晋升。',v);
    const ready=(v.promotions?.cases||[]).filter(f=>f.canNominate).length;
    content+=tabBar('people',[['market','人才市场'],['promotions','青年教师晋升'+(ready?' · 可提名 '+ready:'')],['faculty','在系教师 · '+(v.faculty||[]).length]],active);
    if(active==='promotions')return content+promotions(s,v);
    if(active==='faculty'){
      const grid='<div class="gp-grid">'+rows(v.faculty, f=>'<article class="gp-subcard"><div class="gp-row"><h3>'+portrait(s,f,'faculty')+'</h3>'+pill(f.role||'教师')+'</div>'+subtitle((f.field||'经济学')+(f.salary?' · 期薪 '+num(f.salary):''))+(f.skill?subtitle('教学 '+f.skill[0]+' · 科研 '+f.skill[1]+' · 指导 '+f.skill[2]):'')+(f.retire&&f.retire-v.term<=3?'<p class="gp-note warn">'+html(date(f.retire))+' 预计退休</p>':'')+'<div class="gp-tags">'+rows(f.slots, kind=>pill(roleNames[kind]||kind,kind==='research'?'ink':(kind==='mentor'?'gold':'')))+'</div>'+dossierNotes(f.dossier,'查看应聘时的材料')+successionMenu(v,f)+'</article>')+'</div>';
      return content+block('在系教师','排班页面可安排每位教师的三格时间。',grid,btn('查看排班','nav',{page:'schedule'},'tight'));
    }
    content+=block('跨校引才与应届教职','外校在职学者可洽谈安家费，应届博士每年春季接受教职报价。','<div class="gp-actions"><button class="btn btn-small" data-route="league" data-focus="transfers">查看在职学者</button><button class="btn btn-small" data-route="league" data-focus="rookies">查看应届博士</button></div>');
    const canRecruit=v.marketOpen&&!v.finance?.frozen&&!v.ended;
    const notices=[];
    if(!v.marketOpen)notices.push('本期招聘窗口关闭。');
    if(v.finance?.frozen)notices.push('系里正在财务整改，新增长期招聘已冻结。');
    if(notices.length)content+='<div class="gp-block gp-note warn">'+html(notices.join(''))+'</div>';
    if(!cands.length)return content+block('招聘候选人','',empty('下一次招聘窗口开放时，在这里查看候选人和条件。'));
    const list='<ul class="gp-list">'+rows(cands,c=>{
      const id=String(c.id), o=memory.offer && memory.offer.id===id ? memory.offer : null;
      const available=canRecruit&&['open','counter'].includes(c.status);
      const label=({open:'开放报价',counter:'已还价',hired:'已签约',lost:'已退出'})[c.status]||c.status;
      const meta=[c.field,c.role,'期望薪资 '+num(c.salary),c.attempts?'已报价 '+c.attempts+' 次':'最多两轮报价'].filter(Boolean).join(' · ');
      const inspected=c.dossier?.inspected||c.interviewed||!!c.hint;
      const buttons='<div class="gp-actions">'+btn(inspected?'已访谈推荐人':'访谈推荐人 · 1 次介入','interview',{id},'tight',!available || v.interventions<=0 || inspected)+btn(o?'收起报价':(c.status==='counter'?'调整报价':'组合报价'),'open-offer',{id},'tight primary',!available)+(c.status==='counter'?btn('撤回报价','withdraw',{id},'tight',v.ended):'')+'</div>';
      return '<li><div class="gp-row"><div><h3>'+portrait(s,c,'candidate')+'</h3>'+subtitle(meta)+'</div>'+pill(label,c.status==='counter'?'gold':'')+'</div>'+subtitle([c.preference?'更看重'+c.preference:'',c.competitor?'竞聘方 '+c.competitor:'',c.alumId?'本系校友':''].filter(Boolean).join(' · '))+dossierNotes(c.dossier)+(c.counter?'<p class="gp-note warn">'+html(c.counter)+'</p>':'')+(c.hint?'<p class="gp-note">'+html(c.hint)+'</p>':'')+'<div class="gp-action-row">'+buttons+'</div>'+(o&&available?offerForm(s,c,o,v):'')+'</li>';
    })+'</ul>';
    return content+compareDossiers(s,cands,'candidate')+block('招聘候选人','访谈可了解对方在教学、科研和指导上的表现，以及影响签约的条件。',list,pill('剩余介入 '+num(v.interventions)+' 次'));
  }
  function offerForm(s,c,o,v) {
    const range=(min,max)=>Array.from({length:max-min+1},(_,i)=>[i+min,String(i+min)]);
    const field=(name,label,items)=>'<label>'+label+'<select data-offer-field="'+name+'">'+options(items,o[name])+'</select></label>';
    const cost=Number(o.startup)+10*Number(o.salary);
    const outlook=Game.offerOutlook(s,c,o);
    const startupBudget=v.cash+(c.status==='counter'?(c.offer?.startup||0):0);
    const noFunds=o.startup>startupBudget;
    const noSeat=v.faculty.length+v.pendingHires.length>=12;
    const serviceTerms=People.profile(s,c,'candidate').retireTerm-v.term;
    const beyondService=serviceTerms<1 || Number(o.relief)>serviceTerms;
    const unavailable=beyondService?(serviceTerms<1?'到岗前已达退休年龄。':'减课承诺超出预计在岗期限。'):noFunds?'启动经费超出可预留余额。':noSeat?'教职岗位已满。':'';
    const note=outlook.label+'。本报价吸引力 '+num(outlook.appeal)+'，估计签约门槛 '+num(outlook.low)+'–'+num(outlook.high)+'。'+(c.interviewed?'门槛范围已纳入访谈信息。':'访谈推荐人可缩小门槛范围。');
    return '<div class="gp-offer"><div class="gp-fields">'+field('salary','每学期薪资',range(1,6))+field('startup','启动经费',range(0,8))+field('relief','减课学期数',range(0,4))+'</div><div class="gp-note">'+html(note)+' 五年薪资及启动经费 '+num(cost)+' 单位，未来 '+num(o.relief)+' 个学期各预留一格研究时间。'+html(unavailable)+'</div><div class="gp-action-row">'+btn(c.attempts?'发出最终报价':'发出首轮报价','send-offer',{id:c.id},'primary',v.ended||beyondService||noFunds||noSeat)+'</div></div>';
  }
  function mentorPreview(v,a,f) {
    if(!f)return '请先选择在系导师。';
    const load=(v.students||[]).filter(d=>d.mentorId===f.id).length;
    const slots=(f.slots||[]).filter(k=>k==='mentor').length;
    const match=f.field===a.field?'研究方向相同，便于指导选题。':'研究方向不同，需更多磨合。';
    return match+(slots?'按本期排班，'+slots+' 格指导时间将由 '+(load+1)+' 名博士生共享。':'按本期排班，这位导师没有指导时间格。');
  }
  function admissions(s,v,apps) {
    const seats=v.admissionSeats, staff=v.faculty||[];
    const open=v.admissionOpen&&!v.ended&&!v.finance?.frozen;
    const seatsLeft=!seats||seats.remaining>0;
    const available=open&&seatsLeft&&v.cash>=1&&(v.students||[]).length<22;
    let timing='秋季录取，每名新生每学期获得 1 单位资助，直至毕业。';
    if(!v.admissionOpen)timing='本年度录取已结束，下一个秋季将收到新一批申请。';
    else if(v.finance?.frozen)timing='财务整改期间暂停新增资助承诺。';
    else if(!seatsLeft)timing='本年度资助席位已满，可到「在读」追踪新生发展。';
    else if(v.cash<1||(v.students||[]).length>=22)timing='本期资助余量或在读培养容量已满。';
    const seatLabel=seats?'资助席位 '+num(seats.used)+' / '+num(seats.limit)+' 已用':(v.admissionOpen?'招生季':'春季关闭');
    const current=apps.find(a=>a.id===memory.applicantId)||apps.find(a=>a.status==='open')||apps[0];
    const picker=mobilePicker('审阅申请','applicant',apps.map(a=>[a.id,a.name+' · '+a.field+(a.status==='admitted'?' · 已录取':'')]),current?.id);
    const cards=rows(apps,a=>{
      const offered=a.status==='admitted';
      const selected=staff.find(f=>f.id===(offered?a.mentorId:memory.advisers[a.id]))||staff.find(f=>f.field===a.field)||staff[0];
      const adviserField=offered?(a.mentorId&&selected?subtitle('录取时导师 · '+selected.name):''):'<label class="gp-label">拟任导师<select data-mentor="'+html(a.id)+'" '+(available?'':'disabled')+'>'+options(staff.map(f=>[f.id,own8(s,f.id,f.name)+' · '+f.field]),selected?.id)+'</select></label><p class="gp-mentor-hint" aria-live="polite">'+html(mentorPreview(v,a,selected))+'</p>';
      const inspected=a.dossier?.inspected;
      const inspect=a.dossier?btn(inspected?'已完成面谈':'面谈申请人 · 1 次介入','assessApplicant',{id:a.id},'tight',!open||!seatsLeft||offered||inspected||v.interventions<=0):'';
      const offer=btn(offered?'已录取':'发出资助录取','admit',{id:a.id},'primary tight',!available||offered||!selected);
      return '<article class="gp-subcard gp-person-card'+(a===current?' gp-person-selected':'')+'"><div class="gp-row"><h3>'+portrait(s,a,'applicant')+'</h3>'+pill(offered?'已录取':(!open?'窗口关闭':(!seatsLeft?'名额已满':'待审')),offered?'ink':'neutral')+'</div>'+subtitle([a.field,a.goal].filter(Boolean).join(' · '))+dossierNotes(a.dossier)+adviserField+'<div class="gp-actions gp-action-row">'+inspect+offer+'</div></article>';
    });
    const body=(cards?'<p class="gp-read-file">方法基础影响开题进度，研究构想影响独立推进和求职。吸收反馈强的学生更能利用导师的指导时间。</p>'+picker+'<div class="gp-grid gp-applicants">'+cards+'</div>':empty('下一批申请将在秋季送达。'));
    return compareDossiers(s,apps,'applicant')+block('博士招生',timing,body,'<div class="gp-tags">'+pill(seatLabel,v.admissionOpen?'gold':'neutral')+pill('剩余介入 '+num(v.interventions)+' 次')+'</div>');
  }
  function developmentRecord(d, archived=false) {
    if(!d.traits||!d.initialTraits)return '';
    const notes=d.development||[];
    if(!notes.length && d.profileOrigin==='入学基线')return subtitle('首次结算后可对照入学材料查看成长。');
    const keys=[['methods','方法基础'],['originality','研究构想'],['feedback','吸收反馈']];
    const ability=facts(keys.map(([k,label])=>[label,num(d.initialTraits[k])+' → '+num(d.traits[k])]));
    const entries=rows([...notes].reverse(),n=>'<li>'+html(date(n.term)+' · '+n.text)+'</li>');
    const samples=d.workSample?.latest?'<p class="gp-note">'+html('首份研究稿 · '+d.workSample.initial)+'</p><p class="gp-note">'+html(date(d.workSample.latest.term)+' · '+d.workSample.latest.source+'后，'+d.workSample.latest.text)+'</p>':'';
    return '<details class="gp-report"><summary>'+html(archived?'毕业画像与成长记录':'在读能力与成长记录')+'</summary>'+
      subtitle((d.profileOrigin||'阶段评估')+' → '+(archived?'毕业':'当前')+'，每项上限 100。')+ability+samples+
      (entries?'<ul>'+entries+'</ul>':empty('下次结算时记录课程、指导与演练的变化。'))+'</details>';
  }
  function coursePage(v) {
    const c=v.careers, term=v.term%2?v.term:v.term-1;
    const learners=v.students.filter(d=>d.courseTerm===term);
    const controls=rows(Object.entries(c.tracks),([id,t])=>'<article class="gp-subcard"><h3>'+html(t.name)+'</h3>'+
      subtitle(t.text)+(c.canChoose?btn('本届采用'+t.name,'course',{track:id},'tight'):(c.course===id?pill('本届采用','ink'):''))+'</article>');
    const timing=c.canChoose?'本届沿用上届方针。秋季结算前可调整，本学年春季继续生效。':
      (v.ended?'任期已结算。':'本届方案持续至第一学年结束。下一个秋季可为下一届选课。');
    const calendar='<p class="gp-note">'+html(learners.length?'本届在读 · '+learners.map(d=>d.name).join('、'):'本届尚无在读新生，秋季录取后按此方案上课。')+'</p>';
    return block('一年级博士基础课',timing,'<div class="gp-grid">'+controls+'</div>'+calendar,pill(c.courseName,'gold'));
  }
  function marketPage(s,v) {
    const c=v.careers, spring=v.term%2===0;
    const list=rows(c.market,d=>{
      const person=(d.graduated?v.alumni:v.students).find(x=>x.id===d.id)||d;
      const draft=d.paper===null?'尚未定稿':num(d.paper)+' 分 · '+date(d.draftTerm)+'定稿';
      const action=spring?btn(d.coached?'本期已演练':'模拟报告 · 1 次介入','coach',{id:d.id},'tight',v.ended||d.coached||v.interventions<=0):'';
      return '<article class="gp-subcard"><div class="gp-row"><h3>'+portrait(s,person,d.graduated?'alumni':'student')+'</h3>'+pill(d.status,'ink')+'</div>'+subtitle(d.field)+
        facts([['求职论文',draft],['演练准备度',num(d.prep)+' / 100']])+'<div class="gp-action-row">'+action+'</div></article>';
    });
    const guide=spring?'学期末匹配教职。演练可提高报告表现，重复演练的收益递减。秋季完成定稿者有机会受邀巡讲。':
      '秋季末学术志向学生进度达到 90% 即可定稿。春季可安排模拟报告，春季末公布面试及签约去向。';
    return block('春季求职季',guide,list?'<div class="gp-grid">'+list+'</div>':empty('本系本季暂无临近学术市场的学生。'),
      pill(date(c.nextMarketTerm)+'签约','gold'))+block('本学年日历','',facts([['秋季末','进度达 90% 的学术求职者定稿'],['春季学期','主任可介入一次模拟报告，论文分数保留'],['春季末','常规岗位匹配与新星巡讲揭晓']])+
      subtitle('达到毕业条件即结束在读资助。秋季毕业的学术求职者可参加下一春的市场，春季毕业者可直接参加常规匹配。政策与业界去向随毕业确认。'));
  }
  function students(s,v){
    const list=v.students||[], apps=v.applicants||[], alumni=v.alumni||[];
    const active=memory.tab.students || 'current';
    let content=header('博士培养','审阅博士申请，安排导师，跟踪培养进度与毕业去向。',v);
    content+=tabBar('students',[['current','在读 · '+list.length,'在读'],['applicants','招生申请','招生'],['courses','一年级课程','课程'],['market','春季求职季','求职'],['alumni','系友 · '+alumni.length,'系友']],active);
    if(active==='courses')return content+coursePage(v);
    if(active==='market')return content+marketPage(s,v);
    if(active==='alumni'){
      if(!alumni.length)return content+block('毕业去向','',empty('博士生毕业后，这里会记录去向和学术岗位。'));
      const cards=rows([...alumni].reverse(),a=>{
        const badge=a.awaitingMarket?'待春季签约':a.placement?.tour?'入选新星巡讲':a.academic?'学术岗位':'专业岗位';
        return '<article class="gp-subcard"><div class="gp-row"><h3>'+portrait(s,a,'alumni')+'</h3>'+pill(badge,a.placement?.tour?'gold':'ink')+'</div>'+
          subtitle([a.field,a.goal,date(a.term)+' 毕业'].filter(Boolean).join(' · '))+'<b>'+html(a.destination||'去向待定')+'</b>'+
          (a.placement?subtitle(date(a.placement.term)+'签约 · '+a.placement.reason):'')+developmentRecord(a,true)+dossierNotes(a.dossier,'回看入学申请')+'</article>';
      });
      return content+block('毕业去向','学术系友后续可作为教师应聘，毕业时的学术积累会计入其科研能力。','<div class="gp-grid">'+cards+'</div>');
    }
    if(active==='applicants')return content+admissions(s,v,apps);
    const ordered=[...list].sort((a,b)=>b.progress-a.progress);
    const selected=ordered.find(d=>d.id===memory.studentId)||ordered[0];
    const picker=mobilePicker('选择博士生','student',ordered.map(d=>[d.id,d.name+' · '+d.stage+' · '+num(d.progress,0)+'%']),selected?.id);
    const grid=picker+'<div class="gp-grid">'+rows(ordered,d=>{
      const coached=d.coached===v.term;
      const meeting=(v.promises||[]).find(p=>p.kind==='meeting' && p.person===d.id && p.status==='待兑现');
      const hint=meeting?'此前约定于 '+date(meeting.due)+' 进行个人汇报，到期可亲自辅导。':'改派导师后，这名学生将分享新导师的指导时间。';
      const advisers=options((v.faculty||[]).map(f=>[f.id,own8(s,f.id,f.name)+' · '+f.field]),d.mentorId);
      const reassign='<details class="gp-report"><summary>指导安排</summary>'+subtitle(hint)+'<label class="gp-label">改派导师<select data-new-mentor="'+html(d.id)+'"'+(v.ended?' disabled':'')+'>'+advisers+'</select></label></details>';
      const last=d.lastLearning;
      const growth=last?subtitle('最近一次结算 · 进度 +'+num(last.gain)+' 个百分点，分得导师时间 '+num(last.attention)+' 格。'):'';
      return '<article class="gp-subcard gp-person-card'+(d===selected?' gp-person-selected':'')+'"><div class="gp-row"><h3>'+portrait(s,d,'student')+'</h3>'+pill(d.stage,d.stage==='求职'?'gold':d.stage==='工作论文'?'ink':'')+'</div>'+subtitle('导师 '+own8(s,d.mentorId,d.mentorName)+' · '+d.goal)+'<div class="gp-row"><span class="gp-help">培养进度</span><b>'+num(d.progress,0)+'%</b></div>'+meter(d.progress)+subtitle(d.due?'预计 '+date(d.due)+' 完成本轮培养':'')+growth+(d.placement?subtitle('已取得去向 · '+d.placement.destination):'')+developmentRecord(d)+'<div class="gp-action-row">'+btn(coached?'本期已安排':(meeting&&meeting.due===v.term?'兑现辅导约定':'亲自辅导'),'coach',{id:d.id},'tight',coached||v.interventions<=0||v.ended)+'</div>'+dossierNotes(d.dossier,'回看入学申请')+reassign+'</article>';
    })+'</div>';
    return content+block('在读博士生','按进度排列。主任亲自辅导消耗 1 次介入机会。',list.length?grid:empty('当前没有在读博士生。秋季可通过招生申请录取。'),pill('剩余介入 '+num(v.interventions)+' 次'));
  }
  function research(s,v,embedded=false){
    const projects=v.papers||[], selected=projects.find(p=>String(p.id)===memory.paperId);
    const priority=[...projects].filter(p=>p.stage==='返修').sort((a,b)=>a.deadline-b.deadline)[0];
    let content=header('研究项目','按进展追踪论文，调整投稿目标或为重点项目配备助理。',v);
    content+=stats([['工作论文',projects.filter(p=>p.stage==='工作论文').length+' 篇'],['在审与返修',projects.filter(p=>['在审','返修'].includes(p.stage)).length+' 篇'],['项目库已录用',projects.filter(p=>p.stage==='录用').length+' 篇'],['代表作质量',num(v.quality)]]);
    const teacherId=(v.faculty.find(f=>f.id===memory.staffId)||v.faculty[0])?.id;
    const card=embedded?(selected?.leadId===teacherId?selected:projects.find(p=>p.leadId===teacherId&&p.stage==='返修')||projects.find(p=>p.leadId===teacherId&&p.stage!=='录用')):selected||priority||projects[0];
    if(embedded) {
      const byStage=['返修','在审','工作论文','录用'].map(stage=>{
        const group=projects.filter(p=>p.stage===stage).map(p=>[p.id,p.title+' · '+own8(s,p.leadId,p.leadName)]);
        return group.length?'<optgroup label="'+html(stage)+'">'+options(group,card?.id)+'</optgroup>':'';
      }).join('');
      content=projects.length?'<label class="gp-mobile-picker gp-manuscript-picker"><span>选择稿件</span><select data-pick="paper">'+(!card?'<option value="" selected>选择一篇论文</option>':'')+byStage+'</select></label>':'';
    }
    if(card){
      const editable=card.stage==='工作论文'&&!v.ended;
      const info=card.journalInfo;
      const active=editable||card.stage==='返修';
      const assisted=card.assisted===v.term;
      const note=[];
      if(card.stage==='录用'){
        note.push('已录用，代表作质量 '+num(card.quality)+' 分。');
      }else{
        note.push('通常外审 '+info.review+' 学期，录用质量 '+info.low+'–'+info.high+' 分。');
        if(active){
          note.push('本期主笔投入 '+num(card.authorSlots,2)+' 格，按现排班预计推进 '+num(card.plannedGain)+' 点。');
          if(card.stage==='返修')note.push('返修截止 '+date(card.deadline)+'，进度达到 95 进入终审。');
          if(card.earliestTerm!==null){
            note.push('维持这份分工、各轮审稿顺利，最快'+date(card.earliestTerm)+'录用。'+(card.earliestTerm>50?'将超过本届任期。':'可计入第 '+Math.ceil(card.earliestTerm/10)+' 轮评估。'));
          }else note.push(card.stage==='返修'?'按当前排班难以在截止前交回。':'要按此路线投稿，需给作者留出足够的研究时间。');
        }else{
          const reply=Math.max(v.term,(card.submitted||0)+info.review);
          note.push('预计'+date(reply)+'收到外审意见。如顺利返修，最快'+date(reply+1)+'录用。');
        }
      }
      const fields='<div class="gp-row"><div><h3>《'+html(card.title)+'》</h3>'+subtitle(own8(s,card.leadId,card.leadName)+' · '+card.stage+' · '+(journals[card.target]||'领域期刊')+' · '+info.name)+'</div>'+pill(num(card.progress,0)+'%','ink')+'</div>'+meter(card.progress)+'<p class="gp-note">'+html(note.join(' '))+'</p>';
      const choices=editable?'<label class="gp-label">投稿目标<select data-journal="'+html(card.id)+'">'+options(Object.entries(journals),card.target)+'</select></label>':'';
      let assistant='';
      if(assisted)assistant=btn('撤回助理 · 退回 2 经费','cancelAssist',{id:card.id},'tight',v.ended);
      else if(active)assistant=btn('配研究助理 · 2 经费','assist',{id:card.id},'tight primary',v.ended||v.cash<2||!card.authorSlots);
      const assistNote=active?subtitle('助理使主笔本期有效研究投入增至 1.5 倍。'):'';
      content+=block('当前项目','',fields+'<div class="gp-action-row">'+choices+'<div class="gp-actions"><button type="button" class="gp-btn tight" data-route="schedule" data-focus="faculty:'+html(card.leadId)+'">查看作者排班</button>'+assistant+'</div></div>'+assistNote);
    }
    if(embedded&&!card)content+=block('当前项目','',empty('选中教师目前没有在研稿件。'));
    const board='<div class="gp-board">'+rows(['工作论文','在审','返修','录用'],stage=>{
      const cards=projects.filter(p=>p.stage===stage);
      return '<section class="gp-lane"><h3>'+stage+'<span>'+cards.length+'</span></h3>'+rows(cards,p=>'<button type="button" class="gp-paper'+(card?.id===p.id?' on':'')+'"'+attr({op:'paper',id:p.id})+'><b>'+html(p.title)+'</b><small>'+html(own8(s,p.leadId,p.leadName))+'</small></button>')+(!cards.length?empty('暂无项目'):'')+'</section>';
    })+'</div>';
    return content+'<div class="gp-project-board">'+block('论文看板','选择项目可查看作者、进展和投入选项。',board)+'</div>';
  }
  function finance(s,v){
    const f=v.finance||{}, promises=v.promises||[];
    const active=memory.tab.finance||'ledger';
    let content=header('财务与声望','查阅合同、未来收支与学系声望的变动。',v);
    content+=tabBar('finance',[['ledger','收支与承诺'],['reputation','声望账']],active);
    if(active==='reputation'){
      const entries=[...v.office.reputationLog].reverse();
      const ledger=entries.length?'<div class="gp-table-wrap"><table class="gp-table"><thead><tr><th>学期</th><th>来源</th><th>变化</th><th>变动后</th></tr></thead><tbody>'+rows(entries,e=>'<tr><td>'+html(date(e.term))+'</td><td>'+html(e.source)+'</td><td>'+(e.change>0?'+':'')+num(e.change,2)+'</td><td>'+num(e.balance,2)+'</td></tr>')+'</tbody></table></div>':empty('有新的声望变动后，会在这里记下来源和分值。');
      const current=v.office.poolInfo?.reputation;
      return content+stats([['当前学系声望',num(v.reputation)+' / 100'],['本届市场生成时',current==null?'沿用旧名单':num(current)+' / 100']])+block('人才市场','声望影响教师签约意愿，以及本科和博士的发展机会。','<p class="gp-note">每届三位博士申请人和三位教师候选人中，各有一个席位的招募范围受当时声望影响。材料到达后，候选人的能力固定。</p>')+block('声望流水','按变动发生的学期记录。',ledger);
    }
    content+=stats([['可用机动经费',num(v.cash)],['本期预计结余',num(f.net)],['已预留启动款',num(f.reserved)],['预算状态',f.frozen?'整改中':'正常']]);
    if(f.frozen)content+='<div class="gp-block gp-note warn">学校已暂停新增长期合同。恢复刚性支付能力，可在年度审查时解冻。</div>';
    const ledger=facts([['学校基础拨款','+'+num(f.base)],['本科留系学费','+'+num(f.tuition)],['评级专项拨款','+'+num(f.grant)],['人才荣誉专项','+'+num(f.scholarGrant)],['教师薪资','−'+num(f.wages)],['博士资助','−'+num(f.stipends)],['系务运行','−'+num(f.operating)],['临聘讲师','−'+num(f.lecturer)]]);
    const projection=f.projected||[], max=Math.max(1,...projection.map(x=>Math.abs(x)));
    const bars='<div class="gp-finbars">'+rows(projection,(x,i)=>'<div class="gp-finbar"><span>未来第 '+(i+1)+' 年</span><div><i style="width:'+Math.min(100,Math.abs(x)/max*100)+'%;'+(x<0?'background:#b67854':'')+'"></i></div><b>'+num(x)+'</b></div>')+'</div>';
    content+='<div class="gp-pair">'+block('本期经营收支','金额单位与系务首页一致。',ledger)+block('五年现金预测','计入已签岗位到岗、调薪、离任和已获人才专项的有效期。按当前本科生与在读博士人数估算学费及资助，后续新合同另计。',bars)+'</div>';
    const book='<div class="gp-table-wrap"><table class="gp-table"><thead><tr><th>对象</th><th>约定</th><th>到期</th><th>状态</th></tr></thead><tbody>'+rows([...promises].reverse(),p=>'<tr><td><b>'+html(p.name)+'</b></td><td>'+html(p.text)+'</td><td>'+html(date(p.due))+'</td><td>'+pill(p.status,p.status==='失约'?'rose':'')+'</td></tr>')+'</tbody></table></div>';
    return content+block('承诺账','书面合同及个人指导约定会保留到后续学期。',promises.length?book:empty('目前没有额外约定。签约减课、提供博士资助或安排亲自辅导后会在这里留档。'));
  }
  function ranking(s,v){
    const items=v.rankings||[], cutoff=items[v.cutoff-1], weak=Object.keys(weights).sort((a,b)=>v[a]-v[b]).slice(0,2), margin=cutoff?v.score-cutoff.score:0;
    let content=header('学科评估','20 个经济系每五年评估一次。点击校名可比较强弱和签订挑战目标。',v);
    content+=stats([['本系预计名次','第 '+num(v.rank)+' 名'],['当前分档',v.grade],['保级线分差',(margin>0?'+':'')+num(margin)],['本轮进度',v.cycleTerm+' / 10 学期']]);
    const forecast=v.forecast||[v.rank,v.rank];
    content+=block('本轮评估预测','按代表作质量 30%、发表数量 10%、博士发展 30%、本科教学 30% 计分。','<div class="gp-grid">'+rows(Object.keys(weights),k=>'<div class="gp-subcard"><div class="gp-row"><h3>'+measureNames[k]+'</h3>'+pill(num(v[k]))+'</div>'+meter(v[k])+'</div>')+'</div><p class="gp-note">名次区间第 '+num(forecast[0])+'–'+num(forecast[1])+' 名。当前较弱的两项为'+html(weak.map(k=>measureNames[k]).join('、'))+'。</p>');
    if(!v.ended){
      const accepted=v.papers.filter(p=>p.stage==='录用'&&p.accepted>=v.term-v.cycleTerm+1).length;
      const pending=v.papers.filter(p=>p.stage!=='录用'&&Number.isFinite(p.earliestTerm)&&p.earliestTerm<=v.term+10-v.cycleTerm).length;
      const jobSeekers=v.students.filter(d=>d.stage==='求职').length;
      const freshmen=v.students.filter(d=>d.applicationId&&d.joined>=v.term-v.cycleTerm+1).length;
      content+=block('封存前的系务','可以用剩余学期安排投稿，或为即将毕业的一届补充生源。',facts([
        ['距本轮封存（含本期）',num(11-v.cycleTerm)+' 学期'],
        ['本轮已录用代表作',num(accepted)+' 篇 · 取前 3 篇'],
        ['沿用现有排班最快能赶上的在研稿',num(pending)+' 篇'],
        ['在读梯队',num(v.students.length)+' 人 · 求职阶段 '+num(jobSeekers)+' 人 · 本轮录取仍在读 '+num(freshmen)+' 人']
      ]));
    }
    const table='<div class="gp-table-wrap"><table class="gp-table"><thead><tr><th>排名</th><th>学系</th><th>本期计划与上期动向</th><th>分档</th><th class="gp-num">总分</th><th class="gp-num">代表作</th><th class="gp-num">数量</th><th class="gp-num">培养</th><th class="gp-num">教学</th></tr></thead><tbody>'+rows(items,r=>'<tr class="'+(r.self?'self ':'')+(r.rank===v.cutoff+1?'cut':'')+'"><td>'+num(r.rank)+'</td><td>'+(r.self?html(r.name)+'（本系）':'<button class="link7" data-main="race7" data-id="'+html(r.id)+'">'+html(r.name)+'</button>')+'</td><td class="play7">'+(r.self?'自主安排':html(r.strategy)+'<small>'+html(r.move)+(r.delta!=null?' · '+(r.delta>0?'+':'')+num(r.delta):'')+'</small>')+'</td><td>'+pill(r.grade,r.grade==='D'?'rose':'')+'</td>'+['score','quality','quantity','phd','teaching'].map(k=>'<td class="gp-num">'+num(r[k])+'</td>').join('')+'</tr>')+'</tbody></table></div>';
    content+='<p><button class="btn btn-small" data-route="league" data-focus="ranking">查看学者个人排名</button></p>';
    return content+block('全体排名','本届续任线为第 '+v.cutoff+' 名。保级线上完全同分者共同续任。',table);
  }
  function history(s,v){
    const reports=[...(v.reports||[])].reverse(), exams=[...(v.assessments||[])].reverse();
    let content=header('主任履历','重看学期结算和每五年的正式评估。',v);
    content+=stats([['任内已结算',reports.length+' 学期'],['完成评估',exams.length+' / 5'],['已毕业博士',(v.alumni||[]).length+' 人'],['当前声望',num(v.reputation)]]);
    const archive=rows(exams,(a,i)=>{
      const works=(a.bestWorks||[]).map(w=>'《'+w.title+'》 '+num(w.quality)+' 分');
      const replace=(a.rivalsReplaced||[]).join('、');
      return '<details class="gp-report"'+(i===0?' open':'')+'><summary>'+html(date(a.term))+' · 第 '+num(a.rank)+' 名　'+html(a.grade)+'　'+num(a.score)+' 分</summary><div class="gp-assessment">'+facts([['本轮毕业博士',num(a.graduates)+' 人'],['代表作',works.join('；')||'本轮暂无'],['更换主任的对手',replace||'无'],...(a.challenge?[['校际挑战',a.challenge.outcome]]:[])])+'</div></details>';
    });
    content+=block('五年评估记录','',exams.length?archive:empty('首次正式评估在第 5 年春季封存。'));
    if(v.office.history.length)content+=block('案头决定','回看当时作出的选择和已生效的条件。','<ul class="gp-list">'+rows([...v.office.history].reverse(),x=>'<li><b>'+html(date(x.term))+' · '+html(x.title)+'</b>'+subtitle(x.summary)+'</li>')+'</ul>');
    const tours=(v.alumni||[]).filter(a=>a.placement?.tour);
    if(tours.length)content+=block('历届巡讲入选者','','<ul class="gp-list">'+rows(tours,a=>'<li><b>'+portrait(s,a,'alumni',true)+'</b>'+subtitle([a.field,a.destination].filter(Boolean).join(' · '))+'</li>')+'</ul>');
    const reportCards=rows(reports,(r,i)=>'<details class="gp-report"'+(!i?' open':'')+'><summary>'+html(date(r.term))+' · '+html(r.title||'学期结算')+'</summary><ul>'+rows(r.events,e=>'<li>'+html(e)+'</li>')+'</ul></details>');
    return content+block('学期档案','',reports.length?reportCards:empty('推进本学期后可查看具体结果。'));
  }
  const pages={schedule,people,students,research,finance,ranking,history};
  function focus(page,section,id){
    if(['people','students','finance'].includes(page))memory.tab[page]=section;
    if(page==='schedule'&&['faculty','staff','teaching'].includes(section)){
      memory.tab.schedule=section==='teaching'?'teaching':'staff';
      memory.editor=null;
      if(id){memory.staffId=id;memory.paperId=null;}
    }
    if(page==='research'||section==='paper'){
      memory.tab.schedule='papers';memory.editor=null;
      memory.paperId=id==null?null:String(id);memory.staffId=null;
    }
  }
  function mount(root,page,s,v,h){
    if(!root||!pages[page])return;
    if(page==='schedule'&&memory.paperId&&!memory.staffId)memory.staffId=v.papers.find(p=>p.id===memory.paperId)?.leadId;
    const m=marker(s,v);
    if(memory.mark!==m){
      memory.editor=null;memory.offer=null;memory.advisers={};memory.mark=m;
    }
    root.innerHTML='<div class="gp">'+pages[page](s,v)+'</div>';
    const sub=root.firstElementChild;
    function redraw(){mount(root,page,h.state?h.state():s,h.view?h.view():Game.view(s),h);}
    function fire(type,payload={}){
      const before=root.firstElementChild;
      const response=h.act(type,payload);
      if(root.isConnected && before===root.firstElementChild)redraw();
      return response;
    }
    function openSlot(id,index,kind=null){
      const f=(v.faculty||[]).find(f=>String(f.id)===String(id));
      if(!f||v.ended||(f.lockedSlots||[]).includes(index))return;
      memory.staffId=f.id;memory.editor={id:String(f.id),index,kind};redraw();
      if(matchMedia('(max-width: 720px)').matches)root.querySelector('.gp-chooser')?.scrollIntoView({block:'center',behavior:'instant'});
    }
    function focusSlot(ed){
      const trigger=[...root.querySelectorAll('[data-op="edit-slot"]')].find(b=>b.dataset.id===ed.id&&Number(b.dataset.index)===ed.index);
      trigger?.focus({preventScroll:true});
    }
    function selectPaper(id){
      const paper=v.papers.find(p=>p.id===id);
      if(!paper)return;
      memory.paperId=id; memory.staffId=paper.leadId; memory.tab.schedule='papers';memory.editor=null;
      redraw();
    }
    sub.addEventListener('click',ev=>{
      const el=ev.target.closest('button[data-op]');if(!el||el.disabled)return;
      const d=el.dataset,id=d.id;
      switch(d.op){
        case 'tab':memory.tab[d.page]=d.tab;memory.editor=null;redraw();
          root.querySelector('[data-op="tab"][data-page="'+d.page+'"][data-tab="'+d.tab+'"]')?.focus({preventScroll:true});return;
        case 'nav':h.navigate(d.page);return;
        case 'edit-slot':openSlot(id,Number(d.index));return;
        case 'choose-slot':if(memory.editor)memory.editor.kind=d.kind;redraw();
          root.querySelector('[data-op="choose-slot"][data-kind="'+d.kind+'"]')?.focus({preventScroll:true});return;
        case 'close-slot':{
          const ed=memory.editor;memory.editor=null;redraw();
          if(ed)focusSlot(ed);
          return;
        }
        case 'apply-slot':{
          const ed=memory.editor;if(!ed||!ed.kind)return;memory.editor=null;
          const update=fire('slot',{id:ed.id,index:ed.index,kind:ed.kind});
          if(update?.ok){
            const owner=v.faculty.find(f=>String(f.id)===ed.id);
            const next=h.view();
            h.toast(owner.name+' · 第 '+(ed.index+1)+' 格已改为'+roleNames[ed.kind]+'。核心课候补 '+num(v.waitlist)+' → '+num(next.waitlist)+' 人。');
            focusSlot(ed);
          }
          return;
        }
        case 'reset-plan':
          if(!el.hasAttribute('data-confirm')){
            el.setAttribute('data-confirm','');el.textContent='确认还原排班、讲师和投稿草稿';return;
          }
          memory.editor=null;fire('resetPlan');return;
        case 'lecturer':case 'coordinate':fire(d.op);return;
        case 'withdraw':case 'interview':case 'assessApplicant':case 'nominate':case 'assist':case 'cancelAssist':case 'coach':fire(d.op,{id});return;
        case 'staff-papers':memory.staffId=id;memory.paperId=null;redraw();return;
        case 'paper':selectPaper(id);return;
        case 'jump-paper':selectPaper(id);
          root.querySelector('.v6-research-side')?.scrollIntoView({block:'start'});return;
        case 'open-offer':{
          if(memory.offer?.id===id)memory.offer=null;
          else {
            const c=v.candidates.find(x=>String(x.id)===id);
            if(!c)return;
            memory.offer={id,salary:c.offer?.salary||c.salary,startup:c.offer?.startup??1,relief:c.offer?.relief??0};
          }
          redraw();return;
        }
        case 'send-offer':{
          const o=memory.offer;if(!o||o.id!==id)return;
          memory.offer=null;fire('offer',{id,salary:o.salary,startup:o.startup,relief:o.relief});return;
        }
        case 'course':fire('course',{track:d.track});return;
        case 'admit':{
          const selector=[...sub.querySelectorAll('select[data-mentor]')].find(select=>select.dataset.mentor===id);
          memory.applicantId=id;
          fire('admit',{id,mentorId:selector?.value});return;
        }
      }
    });
    sub.addEventListener('change',ev=>{
      const sel=ev.target;
      if(sel.dataset.pick){
        const key=sel.dataset.pick;
        if(key==='paper')selectPaper(sel.value);
        else{
          if(key==='faculty'){memory.staffId=sel.value;memory.paperId=null;memory.editor=null;}
          if(key==='student')memory.studentId=sel.value;
          if(key==='applicant')memory.applicantId=sel.value;
          redraw();
        }
        root.querySelector('[data-pick="'+key+'"]')?.focus({preventScroll:true});
      }else if(sel.dataset.offerField&&memory.offer){
        memory.offer[sel.dataset.offerField]=Number(sel.value);
        const field=sel.dataset.offerField;redraw();
        root.querySelector('[data-offer-field="'+field+'"]')?.focus();
      }else if(sel.dataset.mentor){
        const a=(v.applicants||[]).find(item=>item.id===sel.dataset.mentor);
        const f=(v.faculty||[]).find(item=>item.id===sel.value);
        if(a&&f){
          memory.advisers[a.id]=f.id;
          const hint=sel.closest('article')?.querySelector('.gp-mentor-hint');
          if(hint)hint.textContent=mentorPreview(v,a,f);
        }
      }else if(sel.dataset.successor){fire('successor',{id:sel.dataset.successor,successorId:sel.value});}
      else if(sel.dataset.journal){fire('journal',{id:sel.dataset.journal,target:sel.value});}
      else if(sel.dataset.newMentor){fire('reassign',{id:sel.dataset.newMentor,mentorId:sel.value});}
    });
    sub.addEventListener('dragstart',ev=>{
      const slot=ev.target.closest('[data-op="edit-slot"]');
      if(!slot||slot.disabled||!ev.dataTransfer)return;
      ev.dataTransfer.effectAllowed='move';
      ev.dataTransfer.setData('text/plain',JSON.stringify({id:slot.dataset.id,index:Number(slot.dataset.index)}));
    });
    sub.addEventListener('dragover',ev=>{const z=ev.target.closest('[data-drop]');if(!z)return;ev.preventDefault();z.classList.add('over');});
    sub.addEventListener('dragleave',ev=>{ev.target.closest('[data-drop]')?.classList.remove('over');});
    sub.addEventListener('drop',ev=>{
      const z=ev.target.closest('[data-drop]');if(!z)return;ev.preventDefault();z.classList.remove('over');
      try {
        const p=JSON.parse(ev.dataTransfer.getData('text/plain'));
        openSlot(p.id,Number(p.index),z.dataset.drop);
        root.querySelector('.gp-chooser')?.scrollIntoView({block:'nearest'});
      }catch{ /* Ignore text or files dragged from outside the workbench. */ }
    });
  }
  globalThis.Panels={mount,focus};
})();
