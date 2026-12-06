// Generated from the game’s own catalog and save format.
/* The learning rules are shared by the game, the album and backup validation. */
function createLesson(catalog) {
  'use strict';
  const words = new Map(catalog.words.map(word => [word.id, word]));
  const japaneseCourses = ['h','k'];
  const lessons = [...japaneseCourses,'e'];
  const englishWords = new Map(catalog.english.map(word => [word.id, word]));
  const courseList = {h:catalog.words, k:catalog.words, e:catalog.english};
  const courseMap = {h:words, k:words, e:englishWords};
  const sides = [true, false, false, true, false];
  const version = 4;
  const legacyDataVersion = '2026-12-06.1';
  const japaneseDataVersion = '2026-12-06.2';
  const dataVersion = '2026-12-06.3';
  const legacyMedals = Array.from({length:12}, (_,i) => 'M'+String(i+1).padStart(2,'0'));
  const medalIndices = new Map(catalog.medals.map((medal,i) => [medal.id,i]));
  const legacyWords = new Set(Array.from({length:30}, (_,i) => 'W'+String(i+1).padStart(2,'0')));
  const keyOk = id => typeof id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(id);
  const int = n => Number.isSafeInteger(n) && n >= 0;
  const outcomes = ['first','retry','hint'];
  const bool = v => typeof v === 'boolean';
  const fresh = () => ({
    version, dataVersion, revision:0, tick:0, settings:{sound:true, model:false, calm:false},
    history:{h:{}, k:{}, e:{}}, recent:{h:[],k:[],e:[]}, awards:[], round:null, parked:{}, pending:null, exported:0
  });
  function shuffled(items, random) {
    const out = [...items];
    for (let i=out.length-1;i>0;i--) {
      const j = Math.floor(random()*(i+1));
      [out[i],out[j]] = [out[j],out[i]];
    }
    return out;
  }
  function newSides(random) {
    const choices=[];
    for(let n=0;n<32;n++) {
      const mask=n.toString(2).padStart(5,'0');
      const count=[...mask].filter(c=>c==='1').length;
      if((count===2||count===3)&&!/(000|111)/.test(mask)) choices.push(mask);
    }
    return [...choices[Math.floor(random()*choices.length)]].map(v=>v==='1');
  }
  function choose(s,course,random) {
    const hist=s.history[course];
    const pool=courseList[course];
    const familiar=pool.filter(w=>hist[w.id]?.seen).sort((a,b)=>hist[a.id].last-hist[b.id].last||a.id.localeCompare(b.id));
    const unseen=pool.filter(w=>!hist[w.id]?.seen);
    const priority=familiar.filter(w=>['hint','retry'].includes(hist[w.id].result)).slice(0,2);
    const picked=[...priority,...unseen.slice(0,3)];
    for(const w of [...familiar,...unseen]) {
      if(picked.length===5) break;
      if(!picked.includes(w)) picked.push(w);
    }
    return shuffled(picked,random);
  }
  function presented(s) {
    const round=s.round, word=round.cards[round.at].word;
    const hist=s.history[round.course];
    hist[word] ??= {seen:0,last:0,result:null};
    hist[word].seen++; hist[word].last=++s.tick;
  }
  function roundFor(s,course) {
    if (s.round?.course===course) return s.round;
    return s.parked[course]?.course===course ? s.parked[course] : null;
  }
  function abandon(s,course,id) {
    const round=roundFor(s,course);
    if (!round || round.id!==id) return false;
    if (round===s.round) s.round=null;
    else delete s.parked[course];
    return true;
  }
  function start(s,course,id,random=Math.random) {
    if(!lessons.includes(course)||s.pending||s.round?.course===course)return false;
    const saved=roundFor(s,course);
    if(!saved && (!keyOk(id)||id===s.round?.id||Object.values(s.parked).some(r=>r.id===id)||s.awards.some(a=>a.id===id)))return false;
    if (s.round) s.parked[s.round.course]=s.round;
    if (saved) {
      delete s.parked[course];
      s.round=saved;
      return true;
    }
    const initial=!s.awards.some(a=>a.course===course);
    const chosen=initial?courseList[course].slice(0,5):choose(s,course,random);
    const positions=initial?sides.map(v=>course==='h'?v:!v):newSides(random);
    s.round={id,course,model:s.settings.model,dataVersion,at:0,phase:'pick',wrong:0,hint:false,
      cards:chosen.map((w,i)=>({word:w.id,foil:initial||((s.history[course][w.id]?.seen||0)%2===0)?w.a:w.b,left:positions[i]}))};
    presented(s); return true;
  }
  function isCurrent(s,id,at,phase) {
    return s.round?.id===id&&s.round.at===at&&s.round.phase===phase;
  }
  function hint(s,id,at) {
    if(!isCurrent(s,id,at,'pick')||s.round.hint)return false;
    s.round.hint=true;return true;
  }
  function answer(s,id,at,choice,random=Math.random) {
    if(!isCurrent(s,id,at,'pick'))return false;
    const r=s.round, c=r.cards[at];
    if(choice!==c.word&&choice!==c.foil)return false;
    if(choice===c.foil){r.wrong++; if(r.wrong>=2)r.hint=true;return true;}
    const result=r.hint?'hint':r.wrong?'retry':'first';
    s.history[r.course][c.word].result=result;
    s.recent[r.course].unshift({word:c.word,result,wrong:r.wrong>0,model:r.model});
    s.recent[r.course].length=Math.min(5,s.recent[r.course].length);
    if(at===4){
      s.awards.push({id:r.id,course:r.course,medal:nextMedal(s,random)});
      s.pending=r.id; s.round=null;
    } else r.phase='right';
    return true;
  }
  function next(s,id,at) {
    if(!isCurrent(s,id,at,'right')||at>=4)return false;
    Object.assign(s.round,{at:at+1,phase:'pick',wrong:0,hint:false});
    presented(s);return true;
  }
  function nextMedal(s,random) {
    const counts = catalog.medals.map(() => 0);
    for (const award of s.awards) counts[medalIndices.get(award.medal)]++;
    const least=Math.min(...counts);
    const candidates=catalog.medals.filter((medal,index)=>counts[index]===least);
    return candidates[Math.floor(random()*candidates.length)].id;
  }
  function medalIndexForAward(s,awardIndex) {
    return medalIndices.get(s.awards[awardIndex]?.medal) ?? -1;
  }
  function countMedal(s,index) {
    const medal = catalog.medals[index]?.id;
    return s.awards.reduce((count,award) => count + Number(award.medal===medal),0);
  }
  function uniqueMedals(s) {
    return new Set(s.awards.map(award => award.medal)).size;
  }
  function completedSetAt(s,awardIndex) {
    if (awardIndex < catalog.medals.length-1 || awardIndex >= s.awards.length) return false;
    const previous = new Set(s.awards.slice(0,awardIndex).map(award => award.medal));
    return previous.size===catalog.medals.length-1 && !previous.has(s.awards[awardIndex].medal);
  }
  function valid(s) {
    const editions=[legacyDataVersion,japaneseDataVersion,japaneseDataVersion,dataVersion];
    if(!s||!Number.isInteger(s.version)||s.version<1||s.version>version||s.dataVersion!==editions[s.version-1])return false;
    const legacy=s.version===1;
    const courses=s.version===version?lessons:japaneseCourses;
    if(!int(s.revision)||!int(s.tick)||!int(s.exported))return false;
    if(!s.settings||!['model','sound','calm'].every(k=>bool(s.settings[k])))return false;
    if(!s.history||!s.recent||!Array.isArray(s.awards))return false;
    if(!s.awards.every(a=>a&&keyOk(a.id)&&courses.includes(a.course)&&(legacy ? a.medal===undefined : medalIndices.has(a.medal))))return false;
    if(new Set(s.awards.map(a=>a.id)).size!==s.awards.length)return false;
    if(s.pending!==null&&(!s.awards.length||s.pending!==s.awards[s.awards.length-1].id))return false;
    let totalSeen=0, recentlyAnswered=0;
    for(const course of courses) {
      const knownWords=legacy?legacyWords:courseMap[course];
      const hist=s.history[course], recent=s.recent[course];
      if(!hist||Array.isArray(hist)||typeof hist!=='object'||!Object.keys(hist).every(k=>knownWords.has(k)))return false;
      for(const e of Object.values(hist)){
        if(!e||!int(e.seen)||e.seen===0||!int(e.last)||e.last<1||e.last>s.tick||(e.result!==null&&!outcomes.includes(e.result)))return false;
        totalSeen+=e.seen;
      }
      if(!Array.isArray(recent)||recent.length>5||!recent.every(e=>e&&knownWords.has(e.word)&&hist[e.word]&&outcomes.includes(e.result)&&bool(e.wrong)&&bool(e.model)))return false;
      recentlyAnswered+=recent.length;
      if(s.awards.some(a=>a.course===course)&&recent.length!==5)return false;
    }
    if(totalSeen!==s.tick||s.tick<5*s.awards.length||recentlyAnswered>s.tick)return false;
    if(s.pending!==null&&s.round!==null)return false;
    if(s.version!==3 && s.paused!==undefined)return false;
    if(s.version!==version && s.parked!==undefined)return false;
    let parked=[];
    if(s.version===3 && s.paused!==null)parked=[s.paused];
    if(s.version===version){
      if(!s.parked||Array.isArray(s.parked)||typeof s.parked!=='object')return false;
      const entries=Object.entries(s.parked);
      if(entries.length>=lessons.length||entries.some(([key,r])=>!courses.includes(key)||key!==r?.course))return false;
      parked=entries.map(([,r])=>r);
    }
    const rounds=s.round===null?parked:[s.round,...parked];
    if(!rounds.every(r=>validRound(r,s,courses)))return false;
    if(new Set(rounds.map(r=>r.course)).size!==rounds.length || new Set(rounds.map(r=>r.id)).size!==rounds.length)return false;
    return !s.pending||!parked.some(r=>r.course===s.awards[s.awards.length-1].course);
  }
  function validRound(r,s,courses) {
    if(!r||!keyOk(r.id)||s.awards.some(a=>a.id===r.id)||!courses.includes(r.course)||!bool(r.model))return false;
    const legacyRound = r.dataVersion===legacyDataVersion;
    const compatible=r.dataVersion===s.dataVersion || (r.course!=='e' && (legacyRound || (s.version>=2 && r.dataVersion===japaneseDataVersion)));
    if(!compatible)return false;
    if(!int(r.at)||r.at>4||!['pick','right'].includes(r.phase)||(r.phase==='right'&&r.at===4)||!bool(r.hint)||!int(r.wrong)||(r.wrong>=2&&!r.hint))return false;
    const pool=courseMap[r.course];
    if(!Array.isArray(r.cards)||r.cards.length!==5||!r.cards.every(c=>{
      const word=pool.get(c?.word);
      return word && (!legacyRound||legacyWords.has(word.id)) && [word.a,word.b].includes(c.foil) && bool(c.left);
    }))return false;
    if(new Set(r.cards.map(c=>c.word)).size!==5||r.cards.slice(0,r.at+1).some(c=>!s.history[r.course][c.word]))return false;
    if(r.phase==='right'&&s.history[r.course][r.cards[r.at].word].result===null)return false;
    return true;
  }
  function upgrade(s) {
    if (!valid(s)) return null;
    if (s.version===version) return s;
    // The old album assigned its 12 pictures in strict repeating order.
    // Keep each earned picture, even after several complete old albums.
    const awards = s.version===1
      ? s.awards.map((award,i) => ({...award,medal:legacyMedals[i%legacyMedals.length]}))
      : s.awards;
    const {paused,...previous}=s;
    const parked=paused?{[paused.course]:paused}:{};
    return {...previous,version,dataVersion,awards,parked,history:{...s.history,e:{}},recent:{...s.recent,e:[]}};
  }
  return {words, dataVersion, fresh, start, roundFor, abandon, hint, answer, next, countMedal,
    uniqueMedals, medalIndexForAward, completedSetAt, isCurrent, valid, upgrade};
}

export const lesson = createLesson({"words":[{"id":"W01","a":"W06","b":"W10"},{"id":"W02","a":"W07","b":"W13"},{"id":"W03","a":"W08","b":"W15"},{"id":"W04","a":"W09","b":"W10"},{"id":"W05","a":"W10","b":"W11"},{"id":"W31","a":"W287","b":"W125"},{"id":"W121","a":"W261","b":"W01"},{"id":"W257","a":"W134","b":"W95"},{"id":"W06","a":"W04","b":"W17"},{"id":"W34","a":"W03","b":"W162"},{"id":"W122","a":"W258","b":"W05"},{"id":"W261","a":"W122","b":"W01"},{"id":"W07","a":"W02","b":"W16"},{"id":"W108","a":"W287","b":"W137"},{"id":"W135","a":"W277","b":"W05"},{"id":"W287","a":"W31","b":"W201"},{"id":"W08","a":"W03","b":"W22"},{"id":"W81","a":"W213","b":"W128"},{"id":"W151","a":"W261","b":"W11"},{"id":"W258","a":"W135","b":"W01"},{"id":"W09","a":"W18","b":"W06"},{"id":"W40","a":"W213","b":"W125"},{"id":"W199","a":"W101","b":"W258"},{"id":"W277","a":"W121","b":"W101"},{"id":"W10","a":"W01","b":"W26"},{"id":"W78","a":"W287","b":"W125"},{"id":"W149","a":"W239","b":"W101"},{"id":"W213","a":"W108","b":"W125"},{"id":"W11","a":"W05","b":"W25"},{"id":"W55","a":"W287","b":"W133"},{"id":"W125","a":"W34","b":"W213"},{"id":"W264","a":"W67","b":"W150"},{"id":"W12","a":"W13","b":"W19"},{"id":"W101","a":"W151","b":"W214"},{"id":"W178","a":"W281","b":"W101"},{"id":"W239","a":"W178","b":"W11"},{"id":"W13","a":"W12","b":"W07"},{"id":"W35","a":"W03","b":"W162"},{"id":"W134","a":"W257","b":"W97"},{"id":"W214","a":"W149","b":"W58"},{"id":"W14","a":"W20","b":"W30"},{"id":"W109","a":"W16","b":"W137"},{"id":"W124","a":"W238","b":"W57"},{"id":"W281","a":"W124","b":"W98"},{"id":"W15","a":"W08","b":"W19"},{"id":"W80","a":"W08","b":"W201"},{"id":"W154","a":"W276","b":"W106"},{"id":"W238","a":"W154","b":"W75"},{"id":"W16","a":"W15","b":"W22"},{"id":"W41","a":"W19","b":"W133"},{"id":"W198","a":"W239","b":"W58"},{"id":"W244","a":"W67","b":"W159"},{"id":"W17","a":"W09","b":"W06"},{"id":"W67","a":"W244","b":"W166"},{"id":"W123","a":"W238","b":"W58"},{"id":"W276","a":"W199","b":"W58"},{"id":"W18","a":"W17","b":"W21"},{"id":"W110","a":"W03","b":"W128"},{"id":"W177","a":"W215","b":"W57"},{"id":"W263","a":"W179","b":"W99"},{"id":"W19","a":"W15","b":"W16"},{"id":"W58","a":"W198","b":"W280"},{"id":"W179","a":"W263","b":"W95"},{"id":"W232","a":"W195","b":"W95"},{"id":"W20","a":"W14","b":"W29"},{"id":"W77","a":"W22","b":"W19"},{"id":"W195","a":"W232","b":"W95"},{"id":"W215","a":"W123","b":"W23"},{"id":"W21","a":"W04","b":"W26"},{"id":"W57","a":"W177","b":"W218"},{"id":"W184","a":"W24","b":"W57"},{"id":"W280","a":"W184","b":"W23"},{"id":"W22","a":"W13","b":"W08"},{"id":"W95","a":"W134","b":"W257"},{"id":"W152","a":"W288","b":"W25"},{"id":"W218","a":"W152","b":"W25"},{"id":"W23","a":"W05","b":"W10"},{"id":"W33","a":"W211","b":"W162"},{"id":"W162","a":"W80","b":"W211"},{"id":"W211","a":"W55","b":"W137"},{"id":"W24","a":"W18","b":"W06"},{"id":"W79","a":"W283","b":"W201"},{"id":"W137","a":"W78","b":"W283"},{"id":"W288","a":"W190","b":"W26"},{"id":"W25","a":"W11","b":"W17"},{"id":"W107","a":"W259","b":"W22"},{"id":"W190","a":"W252","b":"W57"},{"id":"W252","a":"W27","b":"W25"},{"id":"W26","a":"W23","b":"W10"},{"id":"W111","a":"W259","b":"W137"},{"id":"W201","a":"W40","b":"W211"},{"id":"W283","a":"W81","b":"W128"},{"id":"W27","a":"W04","b":"W17"},{"id":"W38","a":"W212","b":"W162"},{"id":"W157","a":"W28","b":"W23"},{"id":"W259","a":"W109","b":"W201"},{"id":"W28","a":"W18","b":"W06"},{"id":"W68","a":"W212","b":"W128"},{"id":"W128","a":"W35","b":"W259"},{"id":"W235","a":"W157","b":"W98"},{"id":"W29","a":"W20","b":"W14"},{"id":"W39","a":"W286","b":"W133"},{"id":"W167","a":"W235","b":"W98"},{"id":"W212","a":"W39","b":"W133"},{"id":"W30","a":"W14","b":"W20"},{"id":"W83","a":"W286","b":"W22"},{"id":"W147","a":"W289","b":"W98"},{"id":"W289","a":"W167","b":"W26"},{"id":"W42","a":"W212","b":"W137"},{"id":"W182","a":"W254","b":"W71"},{"id":"W254","a":"W182","b":"W104"},{"id":"W98","a":"W147","b":"W219"},{"id":"W197","a":"W265","b":"W36"},{"id":"W286","a":"W77","b":"W201"},{"id":"W112","a":"W283","b":"W162"},{"id":"W175","a":"W236","b":"W43"},{"id":"W219","a":"W197","b":"W45"},{"id":"W44","a":"W286","b":"W128"},{"id":"W193","a":"W291","b":"W48"},{"id":"W265","a":"W175","b":"W106"},{"id":"W84","a":"W211","b":"W125"},{"id":"W133","a":"W68","b":"W212"},{"id":"W236","a":"W193","b":"W106"},{"id":"W69","a":"W283","b":"W133"},{"id":"W156","a":"W255","b":"W105"},{"id":"W291","a":"W203","b":"W106"},{"id":"W47","a":"W286","b":"W133"},{"id":"W139","a":"W263","b":"W74"},{"id":"W222","a":"W122","b":"W92"},{"id":"W106","a":"W275","b":"W124"},{"id":"W185","a":"W232","b":"W76"},{"id":"W255","a":"W185","b":"W32"},{"id":"W85","a":"W16","b":"W137"},{"id":"W168","a":"W254","b":"W82"},{"id":"W275","a":"W27","b":"W114"},{"id":"W54","a":"W259","b":"W162"},{"id":"W203","a":"W222","b":"W53"},{"id":"W269","a":"W126","b":"W59"},{"id":"W113","a":"W15","b":"W125"},{"id":"W144","a":"W233","b":"W37"},{"id":"W224","a":"W121","b":"W63"},{"id":"W56","a":"W213","b":"W22"},{"id":"W170","a":"W247","b":"W97"},{"id":"W293","a":"W205","b":"W115"},{"id":"W72","a":"W283","b":"W128"},{"id":"W186","a":"W29","b":"W50"},{"id":"W233","a":"W170","b":"W97"},{"id":"W86","a":"W259","b":"W201"},{"id":"W126","a":"W293","b":"W118"},{"id":"W247","a":"W168","b":"W97"},{"id":"W60","a":"W213","b":"W133"},{"id":"W171","a":"W262","b":"W51"},{"id":"W278","a":"W184","b":"W120"},{"id":"W97","a":"W171","b":"W248"},{"id":"W205","a":"W278","b":"W119"},{"id":"W225","a":"W199","b":"W75"},{"id":"W116","a":"W15","b":"W128"},{"id":"W148","a":"W247","b":"W89"},{"id":"W294","a":"W203","b":"W75"},{"id":"W61","a":"W212","b":"W201"},{"id":"W210","a":"W241","b":"W99"},{"id":"W262","a":"W148","b":"W99"},{"id":"W87","a":"W286","b":"W125"},{"id":"W153","a":"W262","b":"W99"},{"id":"W248","a":"W156","b":"W52"},{"id":"W62","a":"W16","b":"W22"},{"id":"W155","a":"W255","b":"W94"},{"id":"W227","a":"W157","b":"W36"},{"id":"W75","a":"W225","b":"W123"},{"id":"W204","a":"W30","b":"W64"},{"id":"W241","a":"W144","b":"W65"},{"id":"W99","a":"W210","b":"W268"},{"id":"W136","a":"W248","b":"W71"},{"id":"W282","a":"W129","b":"W43"},{"id":"W36","a":"W282","b":"W149"},{"id":"W188","a":"W249","b":"W71"},{"id":"W297","a":"W154","b":"W36"},{"id":"W88","a":"W03","b":"W162"},{"id":"W158","a":"W242","b":"W71"},{"id":"W230","a":"W152","b":"W45"},{"id":"W117","a":"W19","b":"W137"},{"id":"W129","a":"W224","b":"W43"},{"id":"W268","a":"W153","b":"W104"},{"id":"W43","a":"W294","b":"W198"},{"id":"W194","a":"W292","b":"W104"},{"id":"W249","a":"W158","b":"W104"},{"id":"W71","a":"W194","b":"W272"},{"id":"W150","a":"W264","b":"W67"},{"id":"W242","a":"W136","b":"W105"},{"id":"W45","a":"W269","b":"W190"},{"id":"W142","a":"W249","b":"W74"},{"id":"W217","a":"W131","b":"W48"},{"id":"W93","a":"W287","b":"W22"},{"id":"W209","a":"W270","b":"W76"},{"id":"W292","a":"W188","b":"W32"},{"id":"W104","a":"W209","b":"W216"},{"id":"W206","a":"W268","b":"W82"},{"id":"W272","a":"W206","b":"W37"},{"id":"W48","a":"W217","b":"W205"},{"id":"W159","a":"W253","b":"W67"},{"id":"W253","a":"W159","b":"W102"},{"id":"W114","a":"W297","b":"W21"},{"id":"W131","a":"W230","b":"W114"},{"id":"W270","a":"W139","b":"W105"},{"id":"W92","a":"W227","b":"W126"},{"id":"W166","a":"W253","b":"W70"},{"id":"W216","a":"W186","b":"W74"},{"id":"W53","a":"W236","b":"W129"},{"id":"W145","a":"W295","b":"W76"},{"id":"W295","a":"W155","b":"W105"},{"id":"W105","a":"W145","b":"W273"},{"id":"W180","a":"W234","b":"W76"},{"id":"W273","a":"W180","b":"W74"},{"id":"W59","a":"W289","b":"W178"},{"id":"W207","a":"W221","b":"W50"},{"id":"W234","a":"W207","b":"W89"},{"id":"W74","a":"W142","b":"W271"},{"id":"W169","a":"W244","b":"W102"},{"id":"W221","a":"W204","b":"W51"},{"id":"W76","a":"W146","b":"W299"},{"id":"W172","a":"W264","b":"W102"},{"id":"W250","a":"W174","b":"W100"},{"id":"W63","a":"W151","b":"W281"},{"id":"W146","a":"W229","b":"W32"},{"id":"W271","a":"W208","b":"W82"},{"id":"W115","a":"W269","b":"W131"},{"id":"W187","a":"W244","b":"W102"},{"id":"W299","a":"W194","b":"W37"},{"id":"W102","a":"W187","b":"W253"},{"id":"W208","a":"W274","b":"W32"},{"id":"W229","a":"W209","b":"W82"},{"id":"W32","a":"W237","b":"W144"},{"id":"W176","a":"W298","b":"W70"},{"id":"W274","a":"W153","b":"W37"},{"id":"W82","a":"W220","b":"W139"},{"id":"W127","a":"W298","b":"W70"},{"id":"W251","a":"W192","b":"W66"},{"id":"W37","a":"W196","b":"W241"},{"id":"W143","a":"W266","b":"W70"},{"id":"W237","a":"W180","b":"W50"},{"id":"W70","a":"W176","b":"W266"},{"id":"W161","a":"W245","b":"W191"},{"id":"W298","a":"W143","b":"W73"},{"id":"W118","a":"W277","b":"W135"},{"id":"W189","a":"W298","b":"W90"},{"id":"W220","a":"W148","b":"W89"},{"id":"W50","a":"W279","b":"W142"},{"id":"W196","a":"W223","b":"W50"},{"id":"W266","a":"W169","b":"W73"},{"id":"W89","a":"W220","b":"W182"},{"id":"W174","a":"W251","b":"W100"},{"id":"W279","a":"W185","b":"W52"},{"id":"W100","a":"W250","b":"W164"},{"id":"W192","a":"W256","b":"W100"},{"id":"W256","a":"W130","b":"W100"},{"id":"W51","a":"W243","b":"W146"},{"id":"W138","a":"W296","b":"W73"},{"id":"W223","a":"W136","b":"W94"},{"id":"W73","a":"W127","b":"W267"},{"id":"W164","a":"W251","b":"W96"},{"id":"W296","a":"W138","b":"W73"},{"id":"W52","a":"W234","b":"W179"},{"id":"W191","a":"W245","b":"W161"},{"id":"W243","a":"W171","b":"W64"},{"id":"W94","a":"W271","b":"W186"},{"id":"W130","a":"W256","b":"W66"},{"id":"W267","a":"W172","b":"W90"},{"id":"W120","a":"W24","b":"W147"},{"id":"W160","a":"W290","b":"W96"},{"id":"W226","a":"W189","b":"W90"},{"id":"W64","a":"W206","b":"W274"},{"id":"W202","a":"W226","b":"W90"},{"id":"W284","a":"W202","b":"W49"},{"id":"W103","a":"W246","b":"W300"},{"id":"W140","a":"W250","b":"W66"},{"id":"W245","a":"W161","b":"W191"},{"id":"W90","a":"W284","b":"W143"},{"id":"W181","a":"W260","b":"W66"},{"id":"W290","a":"W140","b":"W96"},{"id":"W65","a":"W240","b":"W170"},{"id":"W163","a":"W285","b":"W96"},{"id":"W231","a":"W200","b":"W49"},{"id":"W66","a":"W160","b":"W290"},{"id":"W132","a":"W260","b":"W66"},{"id":"W240","a":"W145","b":"W65"},{"id":"W49","a":"W231","b":"W189"},{"id":"W165","a":"W285","b":"W100"},{"id":"W260","a":"W165","b":"W96"},{"id":"W119","a":"W197","b":"W28"},{"id":"W200","a":"W91","b":"W228"},{"id":"W285","a":"W181","b":"W66"},{"id":"W96","a":"W132","b":"W251"},{"id":"W141","a":"W285","b":"W100"},{"id":"W246","a":"W103","b":"W300"},{"id":"W91","a":"W138","b":"W231"},{"id":"W183","a":"W260","b":"W96"},{"id":"W300","a":"W103","b":"W246"},{"id":"W46","a":"W202","b":"W284"},{"id":"W173","a":"W256","b":"W66"},{"id":"W228","a":"W46","b":"W187"}],"english":[{"id":"W07","a":"W06","b":"W02"},{"id":"W02","a":"W09","b":"W07"},{"id":"W06","a":"W07","b":"W04"},{"id":"W09","a":"W02","b":"W19"},{"id":"W261","a":"W06","b":"W78"},{"id":"W04","a":"W261","b":"W06"},{"id":"W05","a":"W04","b":"W02"},{"id":"W19","a":"W07","b":"W29"},{"id":"W76","a":"W19","b":"W77"},{"id":"W192","a":"W09","b":"W194"},{"id":"W34","a":"W199","b":"W40"},{"id":"W257","a":"W34","b":"W261"},{"id":"W15","a":"W257","b":"W217"},{"id":"W22","a":"W29","b":"W177"},{"id":"W29","a":"W22","b":"W09"},{"id":"W10","a":"W15","b":"W11"},{"id":"W78","a":"W02","b":"W76"},{"id":"W17","a":"W10","b":"W08"},{"id":"W134","a":"W17","b":"W140"},{"id":"W41","a":"W17","b":"W42"},{"id":"W27","a":"W07","b":"W162"},{"id":"W108","a":"W261","b":"W109"},{"id":"W277","a":"W41","b":"W273"},{"id":"W11","a":"W217","b":"W05"},{"id":"W20","a":"W06","b":"W30"},{"id":"W121","a":"W18","b":"W129"},{"id":"W213","a":"W27","b":"W03"},{"id":"W31","a":"W19","b":"W26"},{"id":"W149","a":"W213","b":"W177"},{"id":"W77","a":"W05","b":"W78"},{"id":"W195","a":"W34","b":"W196"},{"id":"W40","a":"W195","b":"W02"},{"id":"W124","a":"W217","b":"W123"},{"id":"W217","a":"W19","b":"W15"},{"id":"W81","a":"W27","b":"W77"},{"id":"W26","a":"W134","b":"W37"},{"id":"W180","a":"W78","b":"W22"},{"id":"W16","a":"W192","b":"W248"},{"id":"W109","a":"W273","b":"W108"},{"id":"W264","a":"W11","b":"W263"},{"id":"W57","a":"W29","b":"W55"},{"id":"W135","a":"W280","b":"W128"},{"id":"W18","a":"W57","b":"W213"},{"id":"W83","a":"W07","b":"W78"},{"id":"W123","a":"W264","b":"W125"},{"id":"W244","a":"W04","b":"W20"},{"id":"W68","a":"W199","b":"W67"},{"id":"W196","a":"W77","b":"W195"},{"id":"W194","a":"W83","b":"W192"},{"id":"W35","a":"W277","b":"W34"},{"id":"W03","a":"W11","b":"W18"},{"id":"W67","a":"W09","b":"W68"},{"id":"W162","a":"W08","b":"W27"},{"id":"W110","a":"W09","b":"W111"},{"id":"W280","a":"W21","b":"W282"},{"id":"W23","a":"W17","b":"W31"},{"id":"W125","a":"W281","b":"W121"},{"id":"W198","a":"W26","b":"W196"},{"id":"W79","a":"W199","b":"W76"},{"id":"W45","a":"W217","b":"W40"},{"id":"W21","a":"W30","b":"W27"},{"id":"W248","a":"W40","b":"W19"},{"id":"W232","a":"W83","b":"W17"},{"id":"W58","a":"W257","b":"W10"},{"id":"W140","a":"W34","b":"W134"},{"id":"W273","a":"W08","b":"W272"},{"id":"W80","a":"W261","b":"W79"},{"id":"W42","a":"W192","b":"W43"},{"id":"W128","a":"W34","b":"W06"},{"id":"W199","a":"W02","b":"W198"},{"id":"W91","a":"W17","b":"W81"},{"id":"W55","a":"W213","b":"W57"},{"id":"W138","a":"W03","b":"W135"},{"id":"W287","a":"W02","b":"W16"},{"id":"W263","a":"W164","b":"W264"},{"id":"W33","a":"W244","b":"W32"},{"id":"W164","a":"W261","b":"W124"},{"id":"W101","a":"W244","b":"W77"},{"id":"W281","a":"W40","b":"W280"},{"id":"W43","a":"W199","b":"W41"},{"id":"W177","a":"W18","b":"W149"},{"id":"W211","a":"W42","b":"W217"},{"id":"W112","a":"W77","b":"W108"},{"id":"W50","a":"W213","b":"W59"},{"id":"W129","a":"W83","b":"W04"},{"id":"W282","a":"W55","b":"W281"},{"id":"W85","a":"W195","b":"W81"},{"id":"W32","a":"W22","b":"W33"},{"id":"W151","a":"W11","b":"W140"},{"id":"W221","a":"W02","b":"W195"},{"id":"W111","a":"W34","b":"W110"},{"id":"W59","a":"W272","b":"W58"},{"id":"W127","a":"W280","b":"W123"},{"id":"W220","a":"W68","b":"W196"},{"id":"W30","a":"W149","b":"W16"},{"id":"W37","a":"W282","b":"W42"},{"id":"W122","a":"W15","b":"W125"},{"id":"W218","a":"W57","b":"W198"},{"id":"W08","a":"W45","b":"W232"},{"id":"W272","a":"W43","b":"W273"}],"medals":[{"id":"M01"},{"id":"M02"},{"id":"M03"},{"id":"M04"},{"id":"M05"},{"id":"M06"},{"id":"M07"},{"id":"M08"},{"id":"M09"},{"id":"M10"},{"id":"M11"},{"id":"M12"},{"id":"M13"},{"id":"M14"},{"id":"M15"},{"id":"M16"},{"id":"M17"},{"id":"M18"},{"id":"M19"},{"id":"M20"},{"id":"M21"},{"id":"M22"},{"id":"M23"},{"id":"M24"},{"id":"M25"},{"id":"M26"},{"id":"M27"},{"id":"M28"},{"id":"M29"},{"id":"M30"},{"id":"M31"},{"id":"M32"},{"id":"M33"},{"id":"M34"},{"id":"M35"},{"id":"M36"},{"id":"M37"},{"id":"M38"},{"id":"M39"},{"id":"M40"},{"id":"M41"},{"id":"M42"},{"id":"M43"},{"id":"M44"},{"id":"M45"},{"id":"M46"},{"id":"M47"},{"id":"M48"},{"id":"M49"},{"id":"M50"},{"id":"M51"},{"id":"M52"},{"id":"M53"},{"id":"M54"},{"id":"M55"},{"id":"M56"},{"id":"M57"},{"id":"M58"},{"id":"M59"},{"id":"M60"}]});
