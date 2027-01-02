"use strict";
const $=id=>document.getElementById(id);
const show=(id,yes=true)=>$(id).classList.toggle("hidden",!yes);
const el=(tag,text,cls)=>{let n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const customIcons=new Set(["cars","houses","sets","weapons","cases","users","audit","empty","player","group","factions","edit","trash"]);
const icon=name=>{if(customIcons.has(name)){const img=document.createElement("img");img.className="icon custom-icon";img.src="assets-121/custom-"+name+".webp";img.width=30;img.height=30;img.alt="";img.setAttribute("aria-hidden","true");img.draggable=false;return img}const s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("class","icon");s.setAttribute("width","18");s.setAttribute("height","18");s.setAttribute("fill","none");s.setAttribute("stroke","currentColor");s.setAttribute("stroke-width","1.7");s.setAttribute("aria-hidden","true");const u=document.createElementNS("http://www.w3.org/2000/svg","use");u.setAttribute("href","assets-121/icons.svg#"+name);s.append(u);return s};
const msg=(id,text="",ok=false)=>{$(id).textContent=text;$(id).classList.toggle("success",ok)};
const statusNames={active:"Активен",pending:"Ожидает",disabled:"Отключён"};
const actionNames={login:"Вход в систему",password_change:"Смена пароля",record_create:"Добавление записи",record_update:"Редактирование",record_delete:"Удаление записи",receipt_download:"Скачивание чека",access_update:"Изменение доступа",role_create:"Создание роли"};
let state={me:null,financial:false,senior:false,manage:false,manageRoles:false,categories:[],roles:[],category:"cars",subject:"all",house:"all",caseType:"all",sub:"",expanded:null,alerts:{},today:null,tomorrow:null,recordSchema:false,page:1,total:0,per:10,view:"records",reg:false,edit:null,userEdit:null,delete:null,request:0};
let searchTimer,usersAvatarWork=null;
function roleChip(role,name,color){
  const chip=el("span",undefined,"role-chip role-"+role),dot=el("span",undefined,"role-dot");
  if(/^#[0-9a-f]{6}$/i.test(color||""))chip.style.setProperty("--role-color",color);dot.setAttribute("aria-hidden","true");chip.append(dot,el("span",name,"role-label"));return chip;
}
function userRoles(u){return Array.isArray(u.roles)&&u.roles.length?u.roles:[{id:u.role+1,name:u.role_name,access_level:u.role,builtin:true}]}
function chips(roles){return roles.map(r=>roleChip(r.builtin?r.access_level:"custom",r.name,r.color))}
function renderUserRoles(u){const c=el("div",undefined,"role-list");c.append(...chips(userRoles(u)));return c}
function connected(ok,text=ok?"Подключено":"Ошибка связи"){$("serverState").textContent=text;const c=document.querySelector(".connection");c.title=text;c.classList.toggle("offline",!ok)}
function apiUrl(path){const pos=path.indexOf("?"),route=pos===-1?path:path.slice(0,pos),query=pos===-1?"":path.slice(pos+1);return "api.php?route="+encodeURIComponent(route)+(query?"&"+query:"")}
const nativeBridge=window.chrome&&window.chrome.webview?window.chrome.webview:null;
const RELEASE="1.3.0";
const HOUSE_TYPES={deribas:"Комнаты на деребасе",rublevka:"Дома на рублёвке",camp:"Сталкерские лагери"};
const CASE_TYPES={osa:"Оса",kiparis:"Кипарис",split:"Сплит",topaz:"Топаз",adamant:"Адамант"};
const FACTIONS={"military":"Военные","military_stalkers":"Военсталы","village_guard":"Охрана Деревни","neutral":"Нейтралы","clear_sky":"Чистое Небо","renegades":"Ренегаты","duty":"Долг","freedom":"Свобода","bar":"Люди Бара","scientists":"Учёные","mercenaries":"Наёмники","alpha":"Альфа наёмники","sin":"Грех","monolith":"Монолит"};
const factionRegistry=()=>state.category==="factions";
const factionIcon=id=>{if(!Object.hasOwn(FACTIONS,id))return icon("group");const img=el("img",undefined,"icon faction-icon");img.src="assets-121/faction-"+id+".webp";img.width=32;img.height=32;img.alt="";img.draggable=false;return img};
const SUBJECT_TYPES={player:"Игроки",group:"Группировки"};
const playerOnly=cat=>cat==="houses"||cat==="cases";
const temporaryView=()=>state.category==="cars"&&state.sub==="temporary";
const financialView=()=>state.financial&&!temporaryView();
const UPDATE_NOTICE="Обновите серверную часть WANT до 1.3.0, чтобы добавлять и редактировать записи с новыми полями.";
let nativeSeq=0;const nativePending=new Map();
if(nativeBridge)nativeBridge.addEventListener("message",event=>{const d=event.data;if(!d||typeof d.id!=="number")return;const p=nativePending.get(d.id);if(!p)return;nativePending.delete(d.id);clearTimeout(p.timer);if(d.error){const e=Error(d.error);e.status=d.status||0;p.reject(e)}else p.resolve(d)});
function nativeCall(message){return new Promise((resolve,reject)=>{let id=++nativeSeq,timer=setTimeout(()=>{nativePending.delete(id);reject(Error("Сервер не ответил вовремя."))},70000);nativePending.set(id,{resolve,reject,timer});nativeBridge.postMessage({...message,id})})}
async function api(path,method="GET",body){let resStatus,d;try{if(nativeBridge){let r=await nativeCall({type:"api",path,method,body:body===undefined?null:body});resStatus=r.status;d=r.data}else{let opt={method,credentials:"same-origin",headers:{"X-WANT-Request":"1","X-WANT-Client":RELEASE}};if(body!==undefined){opt.headers["Content-Type"]="application/json";opt.body=JSON.stringify(body)}let res=await fetch(apiUrl(path),opt);resStatus=res.status;try{d=await res.json()}catch{throw Error("Сервер вернул некорректный ответ.")}}}catch(e){if(e.status===401&&state.me){goAuth();msg("authMsg","Сессия истекла. Войдите снова.")}throw e instanceof Error?e:Error("Нет связи с сервером.")}if(resStatus<200||resStatus>=300){if(resStatus===401&&state.me){goAuth();msg("authMsg","Сессия истекла. Войдите снова.")}const e=Error(d?.error||"Ошибка сервера.");e.status=resStatus;throw e}return d}
async function checkServer(){const d=await api("/api/health");if(d.status!=="ok"||d.version!==RELEASE)throw Error("Версия сервера "+(d.version||"неизвестна")+". Требуется полный комплект WANT "+RELEASE+".");return d}
$("checkConnection").addEventListener("click",async()=>{const b=$("checkConnection");b.disabled=true;msg("authMsg","Проверка HTTPS, API и MySQL…",true);try{const d=await checkServer();msg("authMsg","HTTPS, API и MySQL доступны. Сервер "+d.version+".",true)}catch(e){msg("authMsg",e.message)}finally{b.disabled=false}});
function values(form){return Object.fromEntries(new FormData(form).entries())}
function setMode(reg){state.reg=reg;show("loginTab",reg);show("registerTab",!reg);$("authTitle").textContent=reg?"Создать аккаунт":"Войти в аккаунт";$("authSubmit").textContent=reg?"Регистрация":"Вход";$("authForm").elements.password.autocomplete=reg?"new-password":"current-password";msg("authMsg");show("checkConnection",false)}
function goAuth(){clearUserAvatarWork();dismissOverdue(true);state.me=null;resetAvatar();state.financial=false;state.senior=false;state.manage=false;state.manageRoles=false;state.roles=[];state.categories=[];state.alerts={};state.expanded=null;state.edit=null;state.userEdit=null;state.delete=null;state.request++;show("workspace",false);show("auth");document.querySelectorAll("dialog[open]").forEach(d=>d.close());["recordBody","recordHead","usersBody","auditBody"].forEach(id=>$(id).replaceChildren());$("recordForm").reset();$("receiptHint").textContent="PDF, PNG, JPG, JPEG — до 10 МБ.";$("deleteText").textContent="";show("financeFields",false);$("authForm").reset();setMode(false)}
async function enter(){const d=await api("/api/me");state.me=d.user;state.financial=d.financial;state.senior=d.senior===true;state.manage=d.manage_users===true;state.manageRoles=d.manage_roles===true;state.recordSchema=d.record_schema===8;state.alerts=d.alerts||{};state.today=d.today||null;state.tomorrow=d.tomorrow||null;state.categories=d.categories;state.roles=d.roles||[];state.category=d.categories[0].id;state.expanded=null;state.page=1;state.view="records";show("auth",false);show("workspace");$("userNick").textContent=d.user.nickname;$("userRole").replaceChildren(renderUserRoles(d.user));show("createRoleBtn",state.manageRoles);resetAvatar();void syncAvatar(d);renderNav();show("adminNav",state.senior);show("usersNav",state.manage);show("auditNav",state.senior);show("financeFields",state.financial);$("roleNote").textContent=state.financial?"Стоимость, скидка и чеки доступны согласно вашей роли.":"Финансовая информация скрыта согласно вашей роли.";selectCategory(state.category);await syncVolume();if(state.me)showOverdueOnLogin();if(nativeBridge)void backgroundAction("auto")}
function setView(view,title,desc){clearUserAvatarWork();state.view=view;state.request++;$("pageTitle").textContent=title;$("breadcrumb").textContent=title;$("pageDesc").textContent=desc;$("pageIcon").replaceChildren(icon(view==="records"?state.category:view==="users"?"users":"audit"));show("recordsPanel",view==="records");show("usersPanel",view==="users");show("auditPanel",view==="audit");show("addBtn",view==="records");$("addBtn").disabled=!state.recordSchema;document.querySelectorAll(".nav").forEach(n=>n.classList.remove("active"))}
function subcategories(cat){
  if(cat==="factions")return [];
  const map=cat==="houses"?HOUSE_TYPES:cat==="cases"?CASE_TYPES:SUBJECT_TYPES;
  const entries=Object.entries(map);
  if(cat==="cars")entries.push(["temporary","Временные"]);
  if(playerOnly(cat)&&Number(state.alerts[cat]?.unassigned||0)>0)entries.push(["unassigned","Требуют уточнения"]);
  return entries;
}
function overdueIcon(count,warning=false){
  const img=el("img",undefined,"nav-alert"+(warning?" nav-warning":""));img.src="assets-121/custom-"+(warning?"warning":"overdue")+".webp";
  img.alt=warning?"Срок скоро истекает":"Есть просроченные лоты";img.title=(warning?"Скоро истекает: ":"Просрочено: ")+count;img.classList.toggle("hidden",!count);return img;
}
function alertIcons(parent,cat,sub=null){
  const alerts=state.alerts[cat]||{};
  parent.append(overdueIcon(Number((sub?alerts.subcategories?.[sub]:alerts.overdue)||0)),overdueIcon(Number((sub?alerts.warning_subcategories?.[sub]:alerts.warning)||0),true));
}
function renderNav(){
  const nav=$("categories");nav.replaceChildren();
  for(const c of state.categories){
    const wrapper=el("div",undefined,"nav-section"),open=state.expanded===c.id;
    const entries=subcategories(c.id);const b=el("button",undefined,"nav category-nav");b.type="button";b.dataset.category=c.id;
    if(entries.length)b.setAttribute("aria-expanded",String(open));b.classList.toggle("active",state.view==="records"&&state.category===c.id);
    b.append(icon(c.id),el("span",c.name,"nav-name"));
    alertIcons(b,c.id);
    if(entries.length){const arrow=icon("right");arrow.classList.add("nav-chevron");b.append(arrow);}
    b.addEventListener("click",()=>{if(entries.length&&state.expanded===c.id&&state.view==="records"){state.expanded=null;renderNav();return}selectCategory(c.id)});
    wrapper.append(b);
    if(!entries.length){nav.append(wrapper);continue}const subs=el("div",undefined,"nav-submenu"+(open?"":" hidden"));
    for(const [key,label] of subcategories(c.id)){
      const child=el("button",undefined,"nav-sub");child.append(el("span",label,"sub-name"));alertIcons(child,c.id,key);child.type="button";child.dataset.subcategory=key;child.dataset.parent=c.id;const active=state.view==="records"&&state.category===c.id&&state.sub===key;child.classList.toggle("selected",active);if(active)child.setAttribute("aria-current","page");
      child.addEventListener("click",()=>selectCategory(c.id,key));subs.append(child);
    }
    wrapper.append(subs);nav.append(wrapper);
  }
}
function selectCategory(id,key){
  const cat=state.categories.find(c=>c.id===id);if(!cat)return;
  const entries=subcategories(id);if(!entries.some(x=>x[0]===key))key=entries[0]?.[0]||"all";
  state.category=id;state.sub=key;state.expanded=entries.length?id:null;state.page=1;
  state.subject=playerOnly(id)||id==="factions"?"all":key;state.house=id==="houses"?key:"all";state.caseType=id==="cases"?key:"all";
  $("roleNote").textContent=temporaryView()?"Временные машины не требуют оплаты и чека.":state.financial?"Стоимость, скидка и чеки доступны согласно вашей роли.":"Финансовая информация скрыта согласно вашей роли.";
  clearTimeout(searchTimer);$("search").value="";$("search").placeholder=id==="factions"?"Поиск по группировке, лидеру...":state.subject==="group"?"Поиск по группировке, товару...":id==="cases"?"Поиск по игроку, SteamID...":"Поиск по получателю, товару, SteamID...";
  $("recordBody").replaceChildren();$("total").textContent="…";show("emptyList",false);
  const label=entries.find(x=>x[0]===key)?.[1];setView("records",cat.name,label||"Учёт оплат и сроков действия.");$("breadcrumb").textContent=cat.name+(label?" / "+label:"");renderNav();loadRecords();
}
async function refreshAlerts(){
  if(!state.me)return;
  const current=state.me.id,profile=avatarState,epoch=profile.epoch;
  try{
    const d=await api("/api/me");if(!state.me||state.me.id!==current||avatarState!==profile)return;
    if(profile.epoch===epoch)void syncAvatar(d);state.me=d.user;$("userRole").replaceChildren(renderUserRoles(d.user));
    const before=JSON.stringify(state.alerts),oldToday=state.today;state.alerts=d.alerts||{};state.today=d.today||null;state.tomorrow=d.tomorrow||null;
    if(before!==JSON.stringify(state.alerts)){
      if(state.view==="records"&&state.sub==="unassigned"&&!Number(state.alerts[state.category]?.unassigned||0))selectCategory(state.category);
      else renderNav();
      if(!nativeBridge&&Date.now()-lastIsland>=10800000)showOverdueOnLogin();
    }
    if(oldToday&&oldToday!==state.today&&state.view==="records")loadRecords();
    connected(true);
  }catch(e){if(state.me)connected(false)}
}
let overdueAudio=null,overdueTimer=0,overdueGeneration=0,overdueGesture=null,lastIsland=0;
function dismissOverdue(stopSound=false){
  clearTimeout(overdueTimer);show("overdueIsland",false);
  if(stopSound){overdueGeneration++;if(overdueGesture){document.removeEventListener("pointerdown",overdueGesture,true);document.removeEventListener("keydown",overdueGesture,true);overdueGesture=null}if(overdueAudio){overdueAudio.pause();overdueAudio=null}}
}
function soundOverdue(hasOverdue,hasWarning){
  const generation=++overdueGeneration;
  const sounds=[...(hasOverdue?["overdue-alert.mp3"]:[]),...(hasWarning?["warning-alert.mp3"]:[])];
  const next=()=>{
    if(generation!==overdueGeneration||!state.me||!sounds.length||notificationVolume===0)return;
    try{
      overdueAudio=new Audio("assets-121/"+sounds.shift());overdueAudio.volume=notificationVolume/100;
      overdueAudio.addEventListener("ended",next,{once:true});overdueAudio.addEventListener("error",next,{once:true});
      overdueAudio.play().catch(()=>{
        if(generation!==overdueGeneration||!state.me)return;
        overdueGesture=()=>{
          document.removeEventListener("pointerdown",overdueGesture,true);document.removeEventListener("keydown",overdueGesture,true);overdueGesture=null;
          if(generation===overdueGeneration&&state.me&&overdueAudio)overdueAudio.play().catch(next);
        };
        document.addEventListener("pointerdown",overdueGesture,true);document.addEventListener("keydown",overdueGesture,true);
      });
    }catch(_){next()}
  };next();
}
function showOverdueOnLogin(){
  dismissOverdue(true);
  const overdue=state.categories.filter(c=>Number(state.alerts[c.id]?.overdue||0)>0);
  const warning=state.categories.filter(c=>Number(state.alerts[c.id]?.warning||0)>0);
  if(!overdue.length&&!warning.length)return;
  lastIsland=Date.now();const island=$("overdueIsland");island.classList.toggle("warning-island",!overdue.length);
  $("islandIcon").src="assets-121/custom-"+(overdue.length?"overdue":"warning")+".webp";
  $("islandTitle").textContent=overdue.length?(warning.length?"Есть просроченные и истекающие лоты":"Есть просроченные лоты"):"Срок действия лотов скоро истечёт";
  const row=$("overdueCategories");row.replaceChildren();
  for(const [list,kind] of [[overdue,"overdue"],[warning,"warning"]]){
    for(const c of list){
      const count=Number(state.alerts[c.id][kind]);
      const chip=el("button",c.name+" ("+count+")"+(kind==="warning"?" · скоро истекает":" · просрочено"),"island-category "+(kind==="warning"?"island-warning":""));
      chip.type="button";chip.title="Перейти к подкатегории";chip.addEventListener("click",()=>{
        const key=subcategories(c.id).find(([id])=>Number(state.alerts[c.id]?.[kind==="warning"?"warning_subcategories":"subcategories"]?.[id]||0)>0)?.[0];
        dismissOverdue(true);selectCategory(c.id,key);
      });row.append(chip);
    }
  }
  show("overdueIsland");overdueTimer=setTimeout(()=>dismissOverdue(),15000);
  soundOverdue(overdue.length>0,warning.length>0);
}
$("closeOverdue").addEventListener("click",()=>dismissOverdue(true));
let notificationVolume=100,lastVolume=100,volumeWrite=Promise.resolve();
function localVolume(){try{const raw=localStorage.getItem("want-volume");return raw===null?100:Math.max(0,Math.min(100,Number(raw)||0))}catch{return 100}}
function displayVolume(v){notificationVolume=v;if(v>0)lastVolume=v;$("volumeSlider").value=String(v);$("volumeValue").value=v+"%";$("volumeValue").textContent=v+"%";$("muteSound").textContent=v?"Выключить звук":"Включить звук";$("soundBtn").classList.toggle("muted-sound",v===0);if(overdueAudio)overdueAudio.volume=v/100;if(creationAudio?.gain)creationAudio.gain.gain.value=v/100;}
async function syncVolume(){try{const v=nativeBridge?(await nativeCall({type:"volume",action:"get"})).volume:localVolume();displayVolume(Number.isInteger(v)&&v>=0&&v<=100?v:100)}catch(e){msg("soundMsg",e.message)}}
function changeVolume(v){v=Math.max(0,Math.min(100,Math.round(v)));displayVolume(v);try{localStorage.setItem("want-volume",String(v))}catch{}if(nativeBridge){volumeWrite=volumeWrite.catch(()=>{}).then(()=>nativeCall({type:"volume",action:"set",volume:v})).catch(e=>msg("soundMsg",e.message))}}
$("soundBtn").addEventListener("click",()=>{const open=$("soundPanel").classList.contains("hidden");show("soundPanel",open);$("soundBtn").setAttribute("aria-expanded",String(open));if(open){void syncVolume();$("volumeSlider").focus()}});
$("volumeSlider").addEventListener("input",e=>changeVolume(Number(e.target.value)));
$("muteSound").addEventListener("click",()=>changeVolume(notificationVolume?0:lastVolume));
document.addEventListener("click",e=>{if(!e.target.closest(".sound-control")){show("soundPanel",false);$("soundBtn").setAttribute("aria-expanded","false")}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("soundPanel").classList.contains("hidden")){show("soundPanel",false);$("soundBtn").setAttribute("aria-expanded","false");$("soundBtn").focus()}});
let creationAudio;
function prepareCreationSound(){
  try{
    if(!creationAudio){const ctx=new AudioContext();const gain=ctx.createGain();gain.gain.value=notificationVolume/100;gain.connect(ctx.destination);creationAudio={ctx,gain,buffer:fetch("assets-121/record-created.mp3").then(r=>{if(!r.ok)throw Error("Audio");return r.arrayBuffer()}).then(b=>ctx.decodeAudioData(b)).catch(()=>null)}}
    creationAudio.ctx.resume().catch(()=>{});
  }catch(_){}
}
async function playCreationSound(){
  try{if(!creationAudio||notificationVolume===0)return;const buffer=await creationAudio.buffer;if(!buffer)return;await creationAudio.ctx.resume();const source=creationAudio.ctx.createBufferSource();source.buffer=buffer;source.connect(creationAudio.gain);source.start()}catch(_){}
}
function header(){const cols=factionRegistry()?["Группировка","Лидер"]:["Получатель"];if(!factionRegistry()&&state.category!=="cases")cols.push("Что приобретено");if(!factionRegistry()&&state.subject!=="group")cols.push("Discord","SteamID64");cols.push(...(temporaryView()?["Действует с","Действует по"]:["С какого числа","По какое число"]));if(financialView())cols.push("Стоимость, ₽","Скидка, %","К оплате, ₽");cols.push("Примечание");if(financialView())cols.push("Чек");cols.push("Действия");$("recordHead").replaceChildren(...cols.map(c=>el("th",c)))}
function money(v){return v===null||v===undefined?"—":Number(v).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2})}
function percent(v){return v===null||v===undefined?"—":Number(v).toLocaleString("ru-RU",{maximumFractionDigits:2})+"%"}
function date(v){return typeof v==="string"?v.split("-").reverse().join("."):"—"}
function btn(text,fn,cls="mini",title,ico){const b=el("button",undefined,cls);b.type="button";if(ico)b.append(icon(ico));if(text)b.append(document.createTextNode(text));if(title){b.title=title;b.setAttribute("aria-label",title)}b.addEventListener("click",fn);return b}
function td(tr,text,cls){let t=el("td",text,cls);tr.append(t);return t}
function renderRecord(r){const tr=el("tr"),group=r.subject_type==="group";let rc=td(tr),recipient=el("div",undefined,"recipient"+(group?" group":"")),ri=el("span",undefined,"recipient-icon"),rt=el("div");ri.append(group?factionIcon(r.faction_id):icon("player"));rt.append(el("strong",group&&Object.hasOwn(FACTIONS,r.faction_id)?FACTIONS[r.faction_id]:r.player_nick));if(!factionRegistry())rt.append(el("small",group?"Группировка":"Игрок"));recipient.append(ri,rt);rc.append(recipient);if(group&&playerOnly(state.category))rt.append(el("small","Старая запись · уточнить игрока","record-legacy"));if(factionRegistry())td(tr,r.leader||"—");else if(state.category!=="cases"){let purchase=td(tr,undefined,"purchase-cell");purchase.append(el("span",r.product_name||"Не указано",r.product_name?"":"muted"));if(state.category==="houses")purchase.append(el("small",HOUSE_TYPES[r.house_type]||"Подкатегория не выбрана"));}if(!factionRegistry()&&state.subject!=="group"){td(tr,group?"—":r.discord||"—");td(tr,group?"—":r.steamid||"—","steam")}td(tr,date(r.paid_from),"nowrap");let end=td(tr,r.is_frozen?"Заморожено":r.paid_to===null?"Бессрочно":date(r.paid_to),"nowrap paid-end");const today=state.today||new Date().toLocaleDateString("sv-SE");let tomorrow=state.tomorrow||today;let payment=r.is_frozen?"frozen":r.paid_to===null?(r.paid_from<=today?"active":"pending"):r.paid_to<today?"expired":r.paid_to<=tomorrow?"warning":r.paid_from<=today?"active":"pending";tr.classList.add("record-"+payment);const paymentLabel={active:temporaryView()?"Действует":"Оплачено",expired:"Просрочено",warning:"Срок истекает сегодня или завтра",pending:"Ожидает начала срока",frozen:"Заморожено"}[payment];end.title=paymentLabel;end.setAttribute("aria-label",end.textContent+" — "+paymentLabel);if(financialView()){td(tr,money(r.amount),"money");let sd=td(tr,percent(r.discount_percent),"money");if(r.legacy_discount!=null)sd.append(el("div","Уточнить","legacy-flag"));td(tr,money(r.payable),"money payable")}td(tr,r.note||"—","note");if(financialView()){let c=td(tr);if(r.receipt_name){let a=el("a",undefined,"receipt-link");a.href=apiUrl("/api/records/"+r.id+"/receipt");a.title=r.receipt_name;a.download="";a.append(icon("download"),document.createTextNode("Чек"));if(nativeBridge)a.addEventListener("click",async e=>{e.preventDefault();try{await nativeCall({type:"receipt",recordId:r.id})}catch(err){msg("listMsg",err.message)}});c.append(a)}else c.textContent="—"}let cell=td(tr),actions=el("div",undefined,"actions");let editBtn=btn("",()=>openRecord(r),"mini icon-only lot-action","Редактировать","edit");editBtn.disabled=!state.recordSchema;actions.append(editBtn,btn("",()=>openDelete(r),"mini icon-only lot-action remove","Удалить","trash"));cell.append(actions);return tr}
async function loadRecords(){if(state.view!=="records")return;const req=++state.request;msg("listMsg");header();$("reloadBtn").disabled=true;$("prev").disabled=true;$("next").disabled=true;try{const q=new URLSearchParams({category:state.category,subject:state.subject,q:$("search").value,page:state.page});if(state.category==="houses"&&state.house!=="all"&&state.recordSchema)q.set("house_type",state.house);if(state.category==="cases"&&state.caseType!=="all"&&state.recordSchema)q.set("case_type",state.caseType);const d=await api("/api/records?"+q);if(req!==state.request||state.view!=="records")return;state.total=d.total;state.per=d.per_page;if(!d.records.length&&state.page>1){state.page=Math.max(1,Math.ceil(d.total/state.per));return loadRecords()}$("recordBody").replaceChildren(...d.records.map(renderRecord));show("emptyList",!d.records.length);$("total").textContent=d.total;$("pageInfo").textContent="Страница "+state.page+" из "+Math.max(1,Math.ceil(d.total/state.per));$("prev").disabled=state.page===1;$("next").disabled=state.page*state.per>=d.total;connected(true);if(!state.recordSchema)msg("listMsg",UPDATE_NOTICE)}catch(e){if(req===state.request){msg("listMsg",e.message);connected(false)}}finally{if(req===state.request)$("reloadBtn").disabled=false}}
function updateFactionPreview(){const f=$("recordForm").elements;const img=factionIcon(f.faction_id.value);$("factionPreview").replaceChildren(img)}
function updateSubject(){const f=$("recordForm").elements,group=f.subject_type.value==="group";show("playerFields",!group);f.discord.disabled=group;f.discord.required=!group;f.steamid.disabled=group;f.steamid.required=!group;show("playerNameField",!group);f.player_nick.disabled=group;f.player_nick.required=!group;show("factionField",group);f.faction_id.disabled=!group;f.faction_id.required=group;show("leaderField",factionRegistry());f.leader.disabled=!factionRegistry();f.leader.required=factionRegistry();updateFactionPreview()}
for(const [id,name] of Object.entries(FACTIONS)){$("recordForm").elements.faction_id.add(new Option(name,id))}
function scaledDecimal(v,maxDigits){let s=String(v).trim().replace(",",".");if(!new RegExp("^[0-9]{1,"+maxDigits+"}(?:\\.[0-9]{1,2})?$").test(s))return null;let [a,b=""]=s.split(".");return BigInt(a)*100n+BigInt((b+"00").slice(0,2))}
function discountedCents(amount,discount){let a=scaledDecimal(amount,9);let d=String(discount).trim()===""?0n:scaledDecimal(discount,3);if(a===null||d===null||d>10000n)return null;return (a*(10000n-d)+5000n)/10000n}
function updateCalculation(){let f=$("recordForm").elements;let total=discountedCents(f.amount.value,f.discount_percent.value);$("payablePreview").textContent=total===null?"—":money(Number(total)/100)+" ₽";let a=scaledDecimal(f.amount.value,9);let d=String(f.discount_percent.value).trim()===""?0n:scaledDecimal(f.discount_percent.value,3);$("formula").textContent=a!==null&&d!==null&&d<=10000n?money(Number(a)/100)+" × (1 − "+Number(d)/100+" / 100)":"Стоимость × (1 − скидка / 100)"}
function updateTerm(){const f=$("recordForm").elements,mode=f.term_mode.value,frozen=mode==="frozen";show("fromField",!frozen);show("toField",mode==="dated");show("freezeHint",frozen);f.paid_from.disabled=frozen;f.paid_from.required=!frozen;f.paid_to.disabled=mode!=="dated";f.paid_to.required=mode==="dated";if(!frozen&&!f.paid_from.value)f.paid_from.value=state.today||new Date().toLocaleDateString("sv-SE");if(mode==="dated"&&!f.paid_to.value)f.paid_to.value=f.paid_from.value}
$("termMode").addEventListener("change",updateTerm);
function openRecord(r=null){if(!state.recordSchema){msg("listMsg",UPDATE_NOTICE);return}state.edit=r;$("recordForm").reset();msg("recordMsg");$("dialogCategory").textContent=state.categories.find(c=>c.id===state.category).name;$("dialogIcon").replaceChildren(icon(state.category));$("recordTitle").textContent=r?"Редактирование записи":"Новая запись";let f=$("recordForm").elements,onlyPlayer=playerOnly(state.category),isHouse=state.category==="houses",isCase=state.category==="cases",temporary=temporaryView(),fixed=factionRegistry()?"group":temporary?null:onlyPlayer?"player":state.subject;
const playerInput=$("playerChoice").querySelector("input"),groupInput=$("groupChoice").querySelector("input");
playerInput.disabled=fixed==="group";groupInput.disabled=fixed==="player";
show("typeField",!factionRegistry());show("playerChoice",!playerInput.disabled);show("groupChoice",!groupInput.disabled);
$("typeSwitch").classList.toggle("player-only",!temporary);
$("fromLabel").textContent=temporary?"Действует с":"С какого числа оплачено";$("toLabel").textContent=temporary?"Действует по":"По какое число оплачено";show("houseTypeField",isHouse);f.house_type.disabled=!isHouse;f.house_type.required=isHouse;show("caseTypeField",isCase);show("purchaseField",!isCase&&!factionRegistry());f.product_name.disabled=isCase||factionRegistry();f.product_name.required=!f.product_name.disabled;f.case_type.disabled=!isCase;f.case_type.required=isCase;if(r){f.subject_type.value=fixed||r.subject_type||"player";for(let k of ["player_nick","discord","steamid","paid_from","paid_to","note","product_name","house_type","case_type","faction_id","leader","amount","discount_percent"]){if(r[k]!=null)f[k].value=r[k]}}else{f.subject_type.value=fixed||"player";if(isHouse&&HOUSE_TYPES[state.house])f.house_type.value=state.house;if(isCase&&CASE_TYPES[state.caseType])f.case_type.value=state.caseType;f.paid_from.value=state.today||new Date().toLocaleDateString("sv-SE");f.paid_to.value=f.paid_from.value}f.term_mode.querySelector('option[value="frozen"]').hidden=!isHouse;f.term_mode.querySelector('option[value="frozen"]').disabled=!isHouse;f.term_mode.value=r?.is_frozen&&isHouse?"frozen":r&&r.paid_to===null?"permanent":"dated";updateTerm();$("receiptHint").textContent=r?.receipt_name?"Текущий чек: "+r.receipt_name+". Новый файл заменит его.":"PDF, PNG, JPG, JPEG — до 10 МБ.";show("receiptField",financialView());f.receipt.disabled=!financialView();show("financeFields",financialView());f.amount.disabled=f.discount_percent.disabled=!financialView();show("legacyWarning",financialView()&&r?.legacy_discount!=null);if(r?.legacy_discount!=null)$("legacyWarning").textContent="Старая скидка "+money(r.legacy_discount)+" ₽ не может быть процентом. Укажите процент или оставьте поле пустым, чтобы снять скидку.";updateSubject();updateCalculation();if(r&&f.subject_type.value==="group"&&!Object.hasOwn(FACTIONS,f.faction_id.value)){msg("recordMsg","Старое название: "+r.player_nick+". Выберите группировку из списка.")}if(r&&onlyPlayer&&r.subject_type==="group"){f.player_nick.value="";msg("recordMsg","Старая запись на группировку: укажите реального игрока, чтобы сохранить исправление.")}$("recordDialog").showModal()}
function fileBase64(file){return new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(r.result.split(",")[1]);r.onerror=()=>reject(Error("Не удалось прочитать файл."));r.readAsDataURL(file)})}
function openDelete(r){state.delete=r;msg("deleteMsg");$("deleteText").textContent="Удалить запись «"+r.player_nick+"» (#"+r.id+")?";$("deleteDialog").showModal()}
$("recordForm").addEventListener("submit",async e=>{e.preventDefault();msg("recordMsg");const b=$("saveRecord"),form=e.currentTarget,creating=!state.edit;if(creating)prepareCreationSound();b.disabled=true;try{const f=form.elements,v=values(form);if(!state.recordSchema)throw Error(UPDATE_NOTICE);const mode=v.term_mode;delete v.term_mode;v.is_frozen=mode==="frozen"?1:0;if(mode==="frozen")v.paid_from=null;if(mode!=="dated")v.paid_to=null;if(v.paid_to!==null&&v.paid_from>v.paid_to)throw Error("Дата окончания не может быть раньше даты начала.");if(!factionRegistry()&&!temporaryView()&&!playerOnly(state.category)&&v.subject_type!==state.sub)throw Error("Тип получателя должен соответствовать подкатегории.");if(playerOnly(state.category)&&v.subject_type!=="player")throw Error("В этой категории покупателем может быть только игрок.");if(!factionRegistry()&&state.category!=="cases"&&!v.product_name?.trim())throw Error("Укажите, что приобретено.");if(state.category==="houses"&&!HOUSE_TYPES[v.house_type])throw Error("Выберите подкатегорию дома.");if(state.category==="cases"&&!CASE_TYPES[v.case_type])throw Error("Выберите тип защитного кейса.");delete v.receipt;if(!financialView()){delete v.amount;delete v.discount_percent}else{let d=v.discount_percent.trim()===""?0n:scaledDecimal(v.discount_percent,3);if(d===null||d>10000n)throw Error("Скидка должна быть процентом от 0 до 100.");if(v.amount.trim()!==""&&scaledDecimal(v.amount,9)===null)throw Error("Укажите стоимость числом, не более двух знаков после запятой.")}if(v.subject_type==="group"){if(!Object.hasOwn(FACTIONS,v.faction_id))throw Error("Выберите группировку.");delete v.discord;delete v.steamid;delete v.player_nick}if(factionRegistry()&&!v.leader?.trim())throw Error("Укажите лидера.");if(!f.receipt.disabled&&f.receipt.files.length){let file=f.receipt.files[0];if(file.size>10*1024*1024)throw Error("Чек должен быть не больше 10 МБ.");v.receipt={name:file.name,base64:await fileBase64(file)}}v.category=state.category;v.subcategory=state.sub;await api(state.edit?"/api/records/"+state.edit.id:"/api/records",state.edit?"PUT":"POST",v);$("recordDialog").close();if(creating)void playCreationSound();state.page=1;await refreshAlerts();if(state.me){const destination=v.category==="factions"?"all":v.subcategory==="temporary"?"temporary":v.category==="houses"?v.house_type:v.category==="cases"?v.case_type:v.subject_type;if(state.category===v.category&&state.sub!==destination)selectCategory(v.category,destination);else await loadRecords()}}catch(e){msg("recordMsg",e.message)}finally{b.disabled=false}});
$("recordForm").addEventListener("change",e=>{if(e.target.name==="subject_type")updateSubject();if(e.target.name==="faction_id")updateFactionPreview()});$("recordForm").elements.amount.addEventListener("input",updateCalculation);$("recordForm").elements.discount_percent.addEventListener("input",updateCalculation);
$("confirmDelete").addEventListener("click",async()=>{const b=$("confirmDelete");b.disabled=true;try{await api("/api/records/"+state.delete.id,"DELETE");$("deleteDialog").close();await refreshAlerts();if(state.me)await loadRecords()}catch(e){msg("deleteMsg",e.message)}finally{b.disabled=false}});
function canEditUser(u){return state.manageRoles?(state.me.role===8||u.id===state.me.id||u.role<state.me.role):u.status==="pending"&&u.role<state.me.role}
function rolePreview(){const selected=[...$("roleChoices").querySelectorAll("input:checked")].map(x=>Number(x.value));const roles=state.roles.filter(r=>selected.includes(r.id));$("rolePreview").replaceChildren(...chips(roles))}
function openUser(u){if(!canEditUser(u))return;state.userEdit=u;msg("userMsg");$("userDialogTitle").textContent=u.nickname;const own=u.id===state.me.id,f=$("userForm").elements;const currentIds=userRoles(u).map(r=>r.id);show("rolePicker",state.manageRoles);show("approvalHint",!state.manageRoles);$("roleChoices").replaceChildren();
if(state.manageRoles){for(const r of state.roles){if(r.access_level>state.me.role)continue;const label=el("label",undefined,"role-option"),cb=el("input");cb.type="checkbox";cb.value=r.id;cb.checked=currentIds.includes(r.id);cb.disabled=own&&r.access_level===state.me.role&&cb.checked;cb.addEventListener("change",rolePreview);label.append(cb,...chips([r]));$("roleChoices").append(label)}rolePreview()}else $("rolePreview").replaceChildren(...chips(userRoles(u)));
f.status.value=u.status==="pending"?"active":u.status;f.status.disabled=own||!state.manageRoles;$("userDialog").showModal()}
function previewNewRole(){const f=$("roleForm").elements;$("newRolePreview").replaceChildren(roleChip("custom",f.name.value.trim()||"Новая роль",f.color.value))}
$("roleForm").addEventListener("input",previewNewRole);
$("createRoleBtn").addEventListener("click",()=>{if(!state.manageRoles)return;$("roleForm").reset();const f=$("roleForm").elements;f.access_level.replaceChildren(...state.roles.filter(r=>r.builtin&&r.access_level<=6).sort((a,b)=>a.access_level-b.access_level).map(r=>{const o=el("option",r.name);o.value=r.access_level;return o}));f.access_level.value="0";msg("newRoleMsg");previewNewRole();$("roleDialog").showModal()});
$("roleForm").addEventListener("submit",async e=>{e.preventDefault();const f=values(e.currentTarget),b=e.currentTarget.querySelector('[type=submit]');b.disabled=true;try{await api("/api/roles","POST",{name:f.name.trim(),color:f.color,access_level:Number(f.access_level)});$("roleDialog").close();await loadUsers()}catch(e){msg("newRoleMsg",e.message)}finally{b.disabled=false}});
// Fetch only visible avatars, four at a time; the user list stays small even with many admins.
function clearUserAvatarWork(){
  if(!usersAvatarWork)return;
  usersAvatarWork.observer?.disconnect();usersAvatarWork.queue.length=0;usersAvatarWork=null;
}
function loadVisibleUserAvatars(items,req){
  if(!items.length)return;
  const work={queue:[],active:0,observer:null};usersAvatarWork=work;
  const current=()=>usersAvatarWork===work&&state.request===req&&state.view==="users"&&state.manage;
  function pump(){
    while(current()&&work.active<4&&work.queue.length){
      const {node,u}=work.queue.shift();if(!node.isConnected)continue;
      work.active++;
      void (async()=>{
        try{
          const d=await api("/api/users/"+u.id+"/avatar");
          if(current()&&node.isConnected&&validAvatarRevision(d.avatar_revision)&&d.avatar_revision!==null&&validAvatarData(d.image))paintAvatarNode(node,d.image,u.nickname);
        }catch{/* Leave the initial on a failed or revoked image read. */}
        finally{work.active--;pump()}
      })();
    }
  }
  const byNode=new Map(items.map(item=>[item.node,item]));
  if(typeof IntersectionObserver==="function"){
    work.observer=new IntersectionObserver(entries=>{
      if(!current())return;
      for(const entry of entries)if(entry.isIntersecting&&byNode.has(entry.target)){
        work.queue.push(byNode.get(entry.target));byNode.delete(entry.target);work.observer.unobserve(entry.target);
      }
      pump();
    },{rootMargin:"80px"});
    for(const {node} of items)work.observer.observe(node);
  }else{work.queue.push(...items);pump()}
}
async function loadUsers(){
  if(state.view!=="users"||!state.manage)return;
  clearUserAvatarWork();const req=++state.request;msg("usersMsg");
  try{
    const d=await api("/api/users");if(req!==state.request||state.view!=="users"||!state.manage)return;
    state.roles=d.roles||state.roles;const items=[];
    $("usersBody").replaceChildren(...d.users.map(u=>{
      const tr=el("tr"),nick=td(tr,undefined,"player"),identity=el("div",undefined,"user-identity"),avatar=el("span",undefined,"avatar user-avatar"),name=el("div",undefined,"user-identity-text");
      paintAvatarNode(avatar,null,u.nickname);name.append(el("strong",u.nickname));
      if(u.id===state.me.id)name.append(el("span","Вы","status status-line"));
      identity.append(avatar,name);nick.append(identity);
      if(Number.isSafeInteger(u.id)&&u.id>0&&validAvatarRevision(u.avatar_revision)&&u.avatar_revision!==null)items.push({node:avatar,u});
      td(tr,u.steamid,"steam");td(tr).append(renderUserRoles(u));td(tr).append(el("span",statusNames[u.status]||"Неизвестен","status "+u.status));
      const actionCell=td(tr,undefined,"user-action-cell");if(canEditUser(u))actionCell.append(btn(u.status==="pending"?"Подтвердить":"Изменить",()=>openUser(u),"mini user-action"+(u.status==="pending"?" approve-action":""),u.status==="pending"?"Подтвердить заявку":"Изменить доступ",u.status==="pending"?"check":"edit"));else actionCell.textContent="—";
      return tr;
    }));
    loadVisibleUserAvatars(items,req);
  }catch(e){if(req===state.request&&state.view==="users")msg("usersMsg",e.message)}
}
$("userForm").addEventListener("submit",async e=>{e.preventDefault();const f=values(e.currentTarget),b=e.currentTarget.querySelector('[type=submit]');b.disabled=true;try{const payload={status:f.status||"active"};if(state.manageRoles){payload.role_ids=[...$("roleChoices").querySelectorAll("input:checked")].map(x=>Number(x.value));if(!payload.role_ids.length)throw Error("Выберите хотя бы одну роль.")}let d=await api("/api/users/"+state.userEdit.id,"PUT",payload);$("userDialog").close();if(d.reauth){goAuth();msg("authMsg","Роль изменена. Войдите снова.",true)}else {await refreshAlerts();await loadUsers()}}catch(e){msg("userMsg",e.message)}finally{b.disabled=false}});
async function loadAudit(){msg("auditMsg");try{let d=await api("/api/audit");if(state.view!=="audit")return;$("auditBody").replaceChildren(...d.events.map(a=>{let tr=el("tr");td(tr,a.created_at,"nowrap");td(tr,a.actor||"—");td(tr,actionNames[a.action]||a.action);td(tr,a.target);return tr}))}catch(e){msg("auditMsg",e.message)}}
$("usersNav").addEventListener("click",()=>{setView("users","Допуски администрации","Подтверждение заявок и назначение ролей.");state.expanded=null;renderNav();$("usersNav").classList.add("active");loadUsers()});
$("auditNav").addEventListener("click",()=>{setView("audit","Журнал действий","Изменения во внутреннем реестре.");state.expanded=null;renderNav();$("auditNav").classList.add("active");loadAudit()});
$("reloadUsers").addEventListener("click",loadUsers);$("reloadAudit").addEventListener("click",loadAudit);
$("loginTab").addEventListener("click",()=>setMode(false));$("registerTab").addEventListener("click",()=>setMode(true));
$("authForm").addEventListener("submit",async e=>{e.preventDefault();let b=$("authSubmit"),form=e.currentTarget,reg=state.reg;b.disabled=true;$("loginTab").disabled=true;$("registerTab").disabled=true;msg("authMsg");try{await checkServer();const d=await api(reg?"/api/register":"/api/login","POST",values(form));if(reg){form.reset();setMode(false);msg("authMsg",d.message,true)}else{form.reset();await enter()}}catch(e){msg("authMsg",e.message)}finally{b.disabled=false;$("loginTab").disabled=false;$("registerTab").disabled=false}});
$("logoutBtn").addEventListener("click",async()=>{try{if(nativeBridge)await backgroundAction("logout");await api("/api/logout","POST",{});goAuth()}catch(e){alert(e.message)}});
$("addBtn").addEventListener("click",()=>openRecord());$("reloadBtn").addEventListener("click",()=>{void refreshAlerts();loadRecords()});
$("search").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.page=1;loadRecords()},250)});
$("prev").addEventListener("click",()=>{state.page--;loadRecords()});$("next").addEventListener("click",()=>{state.page++;loadRecords()});
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
let backgroundEnabled=false;
async function backgroundAction(action){
  if(!nativeBridge)return;
  try{const r=await nativeCall({type:"background",action});backgroundEnabled=!!r.enabled;$("backgroundStatus").textContent=r.message||(backgroundEnabled?"Включены · каждые 3 часа":"Выключены");$("backgroundToggle").textContent=backgroundEnabled?"Отключить":"Включить";return r}
  catch(e){$("backgroundStatus").textContent=e.message;show("backgroundSettings",true)}
}
$("backgroundToggle").addEventListener("click",async()=>{const b=$("backgroundToggle");b.disabled=true;try{await backgroundAction(backgroundEnabled?"disable":"enable")}finally{b.disabled=false}});
// Account avatar: server-backed, with an independent preview and save flow.
function newAvatarState(){return {supported:false,revision:undefined,image:null,pending:null,busy:false,fetching:false,epoch:0}}
let avatarState=newAvatarState();
function paintAvatar(id,data){paintAvatarNode($(id),data,state.me?.nickname)}
function paintAvatarNode(node,data,nickname){
  node.replaceChildren();
  const initial=Array.from(nickname||"W")[0].toUpperCase();
  if(!data){node.textContent=initial;return}
  const img=el("img");img.alt="Аватарка";img.draggable=false;
  img.addEventListener("error",()=>{if(node.contains(img))node.textContent=initial},{once:true});
  img.src="data:image/png;base64,"+data;node.append(img);
}
function renderAvatar(){
  const a=avatarState;
  show("avatarEditor",a.supported);paintAvatar("avatar",a.image);paintAvatar("avatarPreview",a.pending||a.image);
  show("saveAvatar",!!a.pending);show("removeAvatar",!!a.image);
  $("pickAvatar").disabled=a.busy;$("saveAvatar").disabled=a.busy;$("removeAvatar").disabled=a.busy;
}
function resetAvatar(){avatarState=newAvatarState();$("avatarInput").value="";msg("avatarMsg");renderAvatar()}
function validAvatarRevision(v){return v===null||typeof v==="string"&&/^[a-f0-9]{32}$/.test(v)}
function validAvatarData(v){return typeof v==="string"&&v.length<=699052&&/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(v)}
async function syncAvatar(d){
  const a=avatarState;a.supported=d.avatar_schema===1;
  if(!a.supported){a.revision=undefined;a.image=null;a.pending=null;renderAvatar();return}
  show("avatarEditor",true);
  if(a.busy||a.fetching||!validAvatarRevision(d.avatar_revision)||a.revision===d.avatar_revision)return;
  if(d.avatar_revision===null){a.revision=null;a.image=null;renderAvatar();return}
  a.fetching=true;const epoch=a.epoch;
  try{
    const received=await api("/api/avatar");
    if(avatarState!==a||a.epoch!==epoch||a.busy)return;
    if(!validAvatarRevision(received.avatar_revision)||(received.avatar_revision!==null&&!validAvatarData(received.image)))throw Error("Не удалось получить аватарку.");
    a.revision=received.avatar_revision;a.image=received.avatar_revision===null?null:received.image;renderAvatar();
  }catch(e){if(avatarState===a&&$("accountDialog").open)msg("avatarMsg",e.message)}
  finally{a.fetching=false}
}
$("pickAvatar").addEventListener("click",()=>{$("avatarInput").value="";$("avatarInput").click()});
$("avatarInput").addEventListener("change",async()=>{
  const file=$("avatarInput").files[0],a=avatarState;if(!file||a.busy||!a.supported)return;
  $("avatarInput").value="";a.pending=null;msg("avatarMsg");a.busy=true;a.epoch++;renderAvatar();
  let img;
  try{
    if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Выберите PNG, JPG или WebP.");
    if(file.size>8*1024*1024)throw Error("Размер файла не должен превышать 8 МБ.");
    try{img=await createImageBitmap(file)}catch{throw Error("Не удалось открыть изображение.")}
    if(!img.width||!img.height||img.width*img.height>64*1024*1024)throw Error("Слишком большое разрешение изображения.");
    const canvas=el("canvas");canvas.width=canvas.height=256;
    const ctx=canvas.getContext("2d");const side=Math.min(img.width,img.height);
    ctx.imageSmoothingQuality="high";ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,256,256);
    const data=canvas.toDataURL("image/png").split(",")[1];if(!validAvatarData(data))throw Error("Не удалось подготовить аватарку.");
    if(avatarState===a&&$("accountDialog").open)a.pending=data;
  }catch(e){if(avatarState===a&&$("accountDialog").open)msg("avatarMsg",e.message)}
  finally{img?.close();a.busy=false;if(avatarState===a)renderAvatar()}
});
async function changeAvatar(remove=false){
  const a=avatarState;if(!a.supported||a.busy||(remove?!a.image:!a.pending))return;
  a.busy=true;a.epoch++;const image=a.pending;msg("avatarMsg");renderAvatar();
  try{
    const result=remove?await api("/api/avatar","DELETE"):await api("/api/avatar","POST",{image});
    if(avatarState!==a)return;
    if(!validAvatarRevision(result.avatar_revision)||(remove?result.avatar_revision!==null:result.avatar_revision===null))throw Error("Не удалось сохранить аватарку.");
    a.revision=result.avatar_revision;a.image=remove?null:image;a.pending=null;
    msg("avatarMsg",remove?"Аватарка удалена.":"Аватарка сохранена.",true);
    if(state.view==="users")void loadUsers();
  }catch(e){if(avatarState===a)msg("avatarMsg",e.message)}
  finally{a.busy=false;a.epoch++;if(avatarState===a)renderAvatar()}
}
$("saveAvatar").addEventListener("click",()=>void changeAvatar());
$("removeAvatar").addEventListener("click",()=>void changeAvatar(true));
$("accountDialog").addEventListener("close",()=>{avatarState.pending=null;$("avatarInput").value="";msg("avatarMsg");renderAvatar()});
$("accountBtn").addEventListener("click",()=>{$("passwordForm").reset();msg("passwordMsg");msg("avatarMsg");renderAvatar();show("backgroundSettings",!!nativeBridge);$("accountDialog").showModal();if(nativeBridge)void backgroundAction("status")});
$("passwordForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('[type=submit]');b.disabled=true;try{await api("/api/password","POST",values(form));form.reset();msg("passwordMsg","Пароль изменён.",true);if(nativeBridge)void backgroundAction("auto")}catch(e){msg("passwordMsg",e.message)}finally{b.disabled=false}});
setMode(false);checkServer().then(enter).catch(e=>{goAuth();if(e.status!==401){msg("authMsg",e.message);show("checkConnection")}});
setInterval(refreshAlerts,30000);setInterval(()=>{if(!nativeBridge&&state.me&&Date.now()-lastIsland>=10800000)showOverdueOnLogin()},60000);
