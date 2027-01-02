const {chromium}=require('playwright');
const fs=require('fs');const path=require('path');const root=path.resolve('WANTDesktop/Assets');
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
(async()=>{
 const b=await chromium.launch({...(process.platform==='win32'?{channel:'msedge'}:{executablePath:'/usr/bin/chromium'}),headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1600,height:900}});
 let avatarSchema=1,avatarRevision=null,avatarImage=null,avatarReads=0,avatarSerial=0,managedReads=[];
 let role=7,recordSchema=8,serverVersion='1.3.0',authenticated=false,submitted,failCreate=false,failed=[],errors=[],requests=[];
 const base={subject_type:'player',player_nick:'Тест',discord:'demo',steamid:'76561198000000000',paid_from:'2000-01-01',paid_to:'2099-01-01',note:'',amount:'100',discount_percent:'0',payable:'100'};
 let records=[
 {...base,id:11,category:'weapons',subject_type:'group',player_nick:'Группировка',product_name:'Учебный набор',paid_to:'2001-01-01',discord:null,steamid:null},
 {...base,id:12,category:'weapons',product_name:'Покупка'},
 {...base,id:13,category:'houses',product_name:'Дом №7',house_type:'rublevka'},
 {...base,id:14,category:'houses',player_nick:'Старая запись',product_name:null,house_type:null,note:'Старое примечание'},
 {...base,id:15,category:'cases',product_name:'Старый кейс',case_type:null,paid_to:'2001-01-01'}
 ];
 p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',q=>{if(q.failure()?.errorText!=='net::ERR_ABORTED')failed.push(q.url())});
 const factions={"military": "Военные", "military_stalkers": "Военсталы", "village_guard": "Охрана Деревни", "neutral": "Нейтралы", "clear_sky": "Чистое Небо", "renegades": "Ренегаты", "duty": "Долг", "freedom": "Свобода", "bar": "Люди Бара", "scientists": "Учёные", "mercenaries": "Наёмники", "alpha": "Альфа наёмники", "sin": "Грех", "monolith": "Монолит"};
 const otherAvatar='iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAACwUlEQVR4nO3TMQ0AMAzAsGIZhVEYf0yD0SOWDCBP5twHWbNeAIsMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYA0A5BmANIMQJoBSDMAaQYgzQCkGYC0D8SoCPj9s/vnAAAAAElFTkSuQmCC';
 const otherRevision='a'.repeat(32);
 const roles=['Junior Content Administrator','Middle Content Administrator','Senior Content Administrator','Junior Administrator','Middle Administrator','Senior Administrator','Community Manager','Team Leader','Project Owner'];
 const catalog=roles.map((name,i)=>({id:i+1,name,access_level:i,builtin:true}));
 let adminUsers=[{id:1,nickname:'Север',steamid:'76561198000000000',role:7,status:'active'},{id:2,nickname:'Туман',steamid:'76561198000000001',role:3,status:'active'},{id:3,nickname:'Ворон',steamid:'76561198000000002',role:6,status:'active'},{id:4,nickname:'Гранит',steamid:'76561198000000003',role:0,status:'pending'},{id:5,nickname:'Лис',steamid:'76561198000000004',role:0,status:'disabled'}];
 // Include every role color in the preview and regression check.
 adminUsers.push(...[1,2,4,5,8].map((r,i)=>({id:6+i,nickname:['Иней','Шрам','Патрон','Кедр','Маяк'][i],steamid:'7656119800000000'+(5+i),role:r,status:'active'})));
 await p.addInitScript(()=>{window.soundStarts=0;window.overdueSounds=0;window.warningSounds=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){const result=play.apply(this,args);if(this.src.endsWith('/overdue-alert.mp3'))result.then(()=>window.overdueSounds++).catch(()=>{});if(this.src.endsWith('/warning-alert.mp3'))result.then(()=>window.warningSounds++).catch(()=>{});return result};const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.soundStarts++;return start.apply(this,args)}});
 await p.route('https://want-test.local/**',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();let response;
  if(u.pathname==='/api.php'){
   const api=u.searchParams.get('route');
   if(api==='/api/health')response={status:'ok',version:serverVersion};
   else if(api==='/api/login'){authenticated=true;response={ok:true}}
   else if(api==='/api/register'){response={message:'Заявка отправлена. Дождитесь подтверждения владельцем.'}}
   else if(api==='/api/me'){
    if(!authenticated)return r.fulfill({status:401,json:{error:'Войдите'}});
    const categories=[{id:'cars',name:'Машины'},{id:'houses',name:'Дома'},...(role>=5?[{id:'sets',name:'Донат-сеты'},{id:'weapons',name:'Оружие'},{id:'cases',name:'Защитные кейсы'}]:[]),{id:'factions',name:'Группировки'}],alerts={};
    for(const c of categories){const rs=records.filter(x=>x.category===c.id);let subcategories={},warning_subcategories={};for(const x of rs){const key=c.id==='factions'?'all':c.id==='cars'&&x.is_temporary?'temporary':c.id==='houses'?(x.house_type||'unassigned'):c.id==='cases'?(x.case_type||'unassigned'):x.subject_type;if(x.paid_to!==null&&x.paid_to<'2026-12-30')subcategories[key]=(subcategories[key]||0)+1;else if(x.paid_to!==null&&x.paid_to<='2026-12-31')warning_subcategories[key]=(warning_subcategories[key]||0)+1}alerts[c.id]={overdue:rs.filter(x=>x.paid_to!==null&&x.paid_to<'2026-12-30').length,warning:rs.filter(x=>x.paid_to>='2026-12-30'&&x.paid_to<='2026-12-31').length,warning_subcategories,unassigned:rs.filter(x=>(c.id==='houses'&&!x.house_type)||(c.id==='cases'&&!x.case_type)).length,subcategories}}
    response={user:{id:1,nickname:'Север',role,role_name:roles[role],roles:catalog.filter(r=>(role===8&&r.id===9)||(role!==8&&r.id===role+1)||(role===7&&r.id===100&&adminUsers[0].role_ids?.includes(100)))},financial:role>=3,senior:role>=5,manage_users:role>=5,manage_roles:role>=7,record_schema:recordSchema,avatar_schema:avatarSchema,avatar_revision:avatarRevision,today:'2026-12-30',tomorrow:'2026-12-31',alerts,categories,roles:catalog};
   }
   else if(api==='/api/avatar'){
    if(!authenticated)return r.fulfill({status:401,json:{error:'Войдите'}});
    if(method==='POST'){avatarImage=r.request().postDataJSON().image;assert(avatarImage.startsWith('iVBORw0KGgo'),'PNG normalized');avatarRevision=(++avatarSerial).toString(16).padStart(32,'0');}
    else if(method==='DELETE'){avatarImage=null;avatarRevision=null;}
    else avatarReads++;
    response={avatar_revision:avatarRevision,image:avatarImage};
   }
   else if(api==='/api/records' && method==='POST'){
    submitted=r.request().postDataJSON();if(failCreate)return r.fulfill({status:400,json:{error:'Тестовая ошибка'}});
    records.push({...base,...submitted,is_temporary:submitted.subcategory==='temporary'?1:0,id:99,player_nick:submitted.subject_type==='group'?factions[submitted.faction_id]:submitted.player_nick,product_name:submitted.category==='cases'?'Топаз':submitted.product_name});response={id:99};
   }
   else if(api==='/api/records' && method==='GET'){
    requests.push(Object.fromEntries(u.searchParams));const cat=u.searchParams.get('category'),sub=u.searchParams.get('subject'),typ=u.searchParams.get('house_type')||u.searchParams.get('case_type'),k=cat==='houses'?'house_type':'case_type';
    let rs=records.filter(x=>x.category===cat&&(sub==='all'||(sub==='temporary'?!!x.is_temporary:!x.is_temporary&&x.subject_type===sub))&&(!typ||(typ==='unassigned'?!x[k]:x[k]===typ)));
    const page=Number(u.searchParams.get('page'));response={total:rs.length,per_page:10,records:rs.slice((page-1)*10,page*10).map(x=>{if(!x.is_temporary&&role>=3)return x;const {amount,discount_percent,payable,receipt_name,...rest}=x;return rest})};
   }
   else if(api==='/api/records/11'&&method==='DELETE'){records=records.filter(x=>x.id!==11);response={ok:true}}
   else if(/^\/api\/users\/[0-9]+\/avatar$/.test(api)){
    if(!authenticated||role<5)return r.fulfill({status:403,json:{error:'Нет доступа'}});
    const id=Number(api.split('/')[3]);managedReads.push(id);response=id===2?{avatar_revision:otherRevision,image:otherAvatar}:id===1?{avatar_revision:avatarRevision,image:avatarImage}:{avatar_revision:null,image:null};
   }
   else if(api==='/api/users'){
    if(!authenticated||role<5)return r.fulfill({status:403,json:{error:'Нет доступа'}});
    response={users:adminUsers.map(x=>({...x,role_name:roles[x.role],roles:catalog.filter(r=>(x.role_ids||[x.role+1]).includes(r.id)),...(avatarSchema?{avatar_revision:x.id===2?otherRevision:x.id===1?avatarRevision:null}:{})})),roles:catalog};
   }
   else if(/^\/api\/users\/[0-9]+$/.test(api)&&method==='PUT'){const id=Number(api.split('/')[3]);const v=r.request().postDataJSON();adminUsers=adminUsers.map(x=>x.id===id?{...x,...v}:x);response={ok:true,reauth:false}}
   else if(api==='/api/roles'&&method==='POST'){const v=r.request().postDataJSON();catalog.push({...v,id:100,builtin:false});response={id:100}}
   else if(/^\/api\/records\/[0-9]+$/.test(api)&&method==='PUT'){submitted=r.request().postDataJSON();const id=Number(api.split('/')[3]);records=records.map(x=>x.id===id?{...x,...submitted}:x);response={ok:true}}
   else if(api==='/api/audit')response={events:[]};
   else response={ok:true};
   return r.fulfill({json:response});
  }
  let filename=u.pathname==='/'?root+'/index.html':root+u.pathname;
  if(!fs.existsSync(filename))throw Error(filename);
  let ext=path.extname(filename);await r.fulfill({body:fs.readFileSync(filename),contentType:({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.mp3':'audio/mpeg'})[ext]||'application/octet-stream'});
 });
 const cat=async k=>p.locator('[data-category="'+k+'"]').click();
 const sub=async (k,v)=>p.locator('[data-parent="'+k+'"][data-subcategory="'+v+'"]').click();
 await p.goto('https://want-test.local/');
 await p.locator('#registerTab').waitFor({state:'visible'});
 await p.waitForTimeout(300);
 await p.locator('#registerTab').click();assert(await p.locator('#authTitle').innerText()==='Создать аккаунт','Register header');
 await p.screenshot({path:'want121_registration.png'});
 await p.locator('#loginTab').click();assert(await p.locator('#authTitle').innerText()==='Войти в аккаунт','Login header');
 await p.screenshot({path:'want121_login.png'});
 await p.locator('#authForm [name=steamid]').fill('76561198000000000');
 await p.locator('#authForm [name=nickname]').fill('Север');
 await p.locator('#authForm [name=password]').fill('test-password-123');
 await p.locator('#authSubmit').click();
 await p.locator('#emptyList').waitFor({state:'visible'});
 assert(await p.locator('[data-parent=cars]:visible').count()===3,'Car subcategories');
 await p.locator('#overdueIsland').waitFor({state:'visible'});
 assert((await p.locator('#overdueCategories').innerText()).includes('Оружие')&&(await p.locator('#overdueCategories').innerText()).includes('Защитные кейсы'),'Login notification missing categories');
 await p.waitForFunction(()=>window.overdueSounds===1,{},{timeout:10000});
 await p.screenshot({path:'want121_notification.png'});
 await p.locator('#overdueCategories button').filter({hasText:'Оружие'}).click();
 await p.locator('#overdueIsland').waitFor({state:'hidden'});
 await p.locator('[data-parent=weapons][data-subcategory=group]').waitFor({state:'visible'});
 assert(await p.locator('[data-parent=weapons][data-subcategory=group] .nav-alert:not(.nav-warning)').isVisible(),'Group overdue indicator missing');
 assert(!(await p.locator('[data-parent=weapons][data-subcategory=player] .nav-alert:not(.nav-warning)').isVisible()),'Wrong player overdue indicator');
 const bg=await p.locator('[data-parent=weapons][data-subcategory=group]').evaluate(n=>getComputedStyle(n).backgroundColor);
 assert(bg==='rgba(0, 0, 0, 0)'||bg==='rgb(36, 40, 44)','Selected subcategory not neutral '+bg);
 await p.locator('#recordBody').getByText('Группировка',{exact:true}).first().waitFor();
 await p.screenshot({path:'want121_subalerts.png'});
 await cat('cars');await p.locator('#emptyList').waitFor({state:'visible'});
 assert(await p.locator('#subjectFilters,#houseFilters').count()===0,'Old top filters exist');
 assert((await p.locator('.version').innerText())==='WebTool by Sever · 1.3.0','Footer');
 await p.locator('#addBtn').click();assert(await p.locator('#playerChoice').isVisible()&&!await p.locator('#groupChoice').isVisible(),'Player subcategory permits group');assert(await p.locator('#groupChoice input').isDisabled(),'Group selector enabled');
 await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 assert(await p.locator('[data-category=weapons] .nav-alert:not(.nav-warning)').isVisible(),'Overdue alert absent on other category');
 assert(!(await p.locator('[data-category=houses] .nav-alert:not(.nav-warning)').isVisible()),'False overdue');
 await p.locator('[data-category=weapons] .nav-alert:not(.nav-warning)').evaluate(x=>x.decode());
 await cat('weapons');await p.locator('#recordBody').getByText('Покупка',{exact:true}).waitFor();
 const editLot=p.locator('#recordBody button[aria-label="Редактировать"]');
 const removeLot=p.locator('#recordBody button[aria-label="Удалить"]');
 await editLot.locator('img[src$="custom-edit.webp"]').evaluate(x=>x.decode());
 await removeLot.locator('img[src$="custom-trash.webp"]').evaluate(x=>x.decode());
 assert(await editLot.evaluate(x=>getComputedStyle(x).backgroundColor)==='rgba(0, 0, 0, 0)','Lot action background');
 assert((await editLot.boundingBox()).width>=34,'Lot action hit target');
 await editLot.click();await p.locator('#recordDialog').waitFor({state:'visible'});
 assert(await p.locator('#recordForm [name=product_name]').inputValue()==='Покупка','Edit lot opens correct record');
 await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 await p.screenshot({path:'want121_lot_actions.png'});
 await sub('weapons','group');await p.locator('#recordBody').getByText('Группировка',{exact:true}).first().waitFor();
 let head=await p.locator('#recordHead').innerText();assert(!head.includes('Discord')&&!head.includes('SteamID'),'Group columns');
 assert(await p.locator('#recordBody tr.record-expired').count()===1,'Expired row');
 await p.locator('#addBtn').click();assert(await p.locator('#groupChoice').isVisible()&&!await p.locator('#playerChoice').isVisible(),'Group subcategory permits player');assert(await p.locator('#recordForm [name=subject_type]:checked').inputValue()==='group','Wrong group default');assert(!await p.locator('#playerFields').isVisible(),'Group player fields');
 await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 await p.screenshot({path:'want121_status.png'});
 await p.locator('#recordBody .remove').click();await p.locator('#confirmDelete').click();await p.locator('[data-category=weapons] .nav-alert:not(.nav-warning)').waitFor({state:'hidden'});await p.locator('[data-parent=weapons][data-subcategory=group] .nav-alert:not(.nav-warning)').waitFor({state:'hidden'});assert(await p.evaluate(()=>overdueSounds)===1,'Sound replayed after mutation');
 await cat('houses');assert(await p.locator('[data-parent=houses]:visible').count()===4,'House tree including old data');
 await sub('houses','unassigned');await p.locator('#recordBody').getByText('Старая запись',{exact:true}).waitFor();
 await sub('houses','rublevka');await p.locator('#recordBody').getByText('Дом №7',{exact:true}).waitFor();
 await p.screenshot({path:'want121_house.png'});
 await p.locator('#addBtn').click();assert(!(await p.locator('#groupChoice').isVisible()),'House allows group');assert(await p.locator('[name=house_type]').inputValue()==='rublevka','House not preselected');
 await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 await cat('cases');assert(await p.locator('[data-parent=cases]:visible').count()===6,'Case 5 + unassigned');assert(await p.locator('[data-parent=cases][data-subcategory=unassigned] .nav-alert:not(.nav-warning)').isVisible(),'Legacy case overdue');assert(!(await p.locator('#recordHead').innerText()).includes('Что приобретено'),'Case purchase column present');
 await sub('cases','topaz');await p.locator('#emptyList').waitFor({state:'visible'});
 await p.locator('#addBtn').click();assert(await p.locator('[name=case_type]').inputValue()==='topaz','Case not preselected');assert(!await p.locator('#groupChoice').isVisible(),'Case allows group');assert(!await p.locator('#purchaseField').isVisible()&&await p.locator('[name=product_name]').isDisabled(),'Case redundant field visible');
 await p.locator('#recordForm [name=player_nick]').fill('Игрок');
 await p.locator('#recordForm [name=discord]').fill('demo');
 await p.locator('#recordForm [name=steamid]').fill('76561198000000000');
 failCreate=true;await p.locator('#saveRecord').click();await p.locator('#recordMsg').getByText('Тестовая ошибка').waitFor();assert(await p.evaluate(()=>soundStarts)===0,'Sound played after failure');
 failCreate=false;await p.locator('#saveRecord').click();await p.locator('#recordDialog').waitFor({state:'hidden'});
 await p.waitForFunction(()=>window.soundStarts===1,{},{timeout:10000});
 assert(submitted.case_type==='topaz'&&submitted.subject_type==='player'&&!Object.hasOwn(submitted,'product_name'),'Case submit payload');
 await p.locator('#recordBody').getByText('Игрок',{exact:true}).first().waitFor();
 await p.screenshot({path:'want121_cases.png'});
 await cat('cars');await p.locator('#emptyList').waitFor({state:'visible'});
 for(let i=0;i<13;i++)records.push({...base,id:200+i,category:'cars',is_temporary:1,subject_type:i%2?'group':'player',player_nick:'Временный '+i,product_name:'Машина '+i});
 await sub('cars','temporary');await p.locator('#recordBody tr').first().waitFor();
 assert(await p.locator('#recordBody tr').count()===10,'First page size');assert((await p.locator('#pageInfo').innerText())==='Страница 1 из 2','Page count');
 head=await p.locator('#recordHead').innerText();assert(!/Стоимость|Скидка|К оплате|Чек/.test(head),'Temporary money headers');
 assert((await p.locator('#next').boundingBox()).y+(await p.locator('#next').boundingBox()).height<=900,'Pagination below viewport');
 await p.screenshot({path:'want121_temporary.png'});
 await p.locator('#next').click();await p.waitForFunction(()=>document.querySelector('#pageInfo').textContent==='Страница 2 из 2');
 assert(await p.locator('#recordBody tr').count()===3&&await p.locator('#next').isDisabled(),'Second page');
 await p.locator('#prev').click();await p.waitForFunction(()=>document.querySelector('#pageInfo').textContent==='Страница 1 из 2');assert(await p.locator('#recordBody tr').count()===10,'Previous page');
 await p.locator('#addBtn').click();assert(await p.locator('#playerChoice').isVisible()&&await p.locator('#groupChoice').isVisible(),'Temporary recipient selector');assert(!await p.locator('#financeFields').isVisible()&&!await p.locator('#receiptField').isVisible(),'Temporary form money fields');assert(await p.locator('#recordForm [name=amount]').isDisabled()&&await p.locator('#recordForm [name=receipt]').isDisabled(),'Temporary money inputs enabled');
 await p.locator('#groupChoice').click();await p.locator('#recordForm [name=faction_id]').selectOption('duty');await p.locator('#recordForm [name=product_name]').fill('Машина');await p.locator('#recordForm [name=paid_to]').fill('2027-01-30');
 await p.screenshot({path:'want121_tmp_form.png'});
 await p.locator('#saveRecord').click();await p.locator('#recordDialog').waitFor({state:'hidden'});
 assert(submitted.subcategory==='temporary'&&submitted.subject_type==='group'&&!['amount','discount_percent','receipt','discord','steamid'].some(k=>Object.hasOwn(submitted,k)),'Temporary payload');
 await p.waitForFunction(()=>document.querySelector('#total').textContent==='14');
 await sub('cars','player');await p.locator('#emptyList').waitFor({state:'visible'});assert(await p.locator('#recordBody tr').count()===0,'Temporary leaks into player list');
 role=0;await p.reload();await p.locator('#emptyList').waitFor({state:'visible'});assert(await p.locator('[data-category]').count()===3,'Junior category restriction');assert(!(await p.locator('#overdueIsland').isVisible()),'Junior sees senior overdue information');assert(!(await p.locator('#recordHead').innerText()).includes('Скидка'),'Junior finance');
 await p.locator('#addBtn').click();assert(!(await p.locator('#financeFields').isVisible())&&!(await p.locator('#receiptField').isVisible()),'Junior finance form');await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 // Verify the exact date boundary, visible warning badges, and warning sound in a junior's authorized category.
 records.push({...base,id:301,category:'cars',subject_type:'player',product_name:'Истекает завтра',paid_to:'2026-12-31'},
 {...base,id:302,category:'cars',subject_type:'player',product_name:'Истекает сегодня',paid_to:'2026-12-30'},
 {...base,id:303,category:'cars',subject_type:'player',product_name:'Послезавтра',paid_to:'2027-01-01'});
 await p.reload();await p.locator('#recordBody').getByText('Истекает завтра',{exact:true}).waitFor();
 assert(await p.locator('#recordBody tr.record-warning').count()===2,'Warning date boundary');
 assert(await p.locator('#recordBody tr.record-active').count()===1,'Future active');
 assert(await p.locator('[data-category=cars] .nav-warning').isVisible()&&await p.locator('[data-parent=cars][data-subcategory=player] .nav-warning').isVisible(),'Yellow indicators');
 assert(!(await p.locator('[data-category=cars] .nav-alert:not(.nav-warning)').isVisible()),'False overdue');
 await p.locator('#overdueIsland.warning-island').waitFor({state:'visible'});
 await p.waitForFunction(()=>window.warningSounds===1,{},{timeout:10000});
 await p.screenshot({path:'want121_warning.png'});
 assert(!(await p.locator('#overdueCategories').innerText()).includes('Защитные кейсы'),'Senior warning leaked');
 await p.locator('#closeOverdue').click();
 // New root registry: no accordion, no player-specific fields, a required faction and leader.
 await cat('factions');await p.locator('#emptyList').waitFor({state:'visible'});
 assert(await p.locator('[data-parent=factions]').count()===0,'Faction root has subcategories');
 assert((await p.locator('#recordHead').innerText()).includes('Лидер'),'Faction leader column');
 assert(!/Discord|SteamID|Что приобретено|Стоимость|Чек/.test(await p.locator('#recordHead').innerText()),'Content admin faction columns');
 await p.locator('#addBtn').click();
 assert(await p.locator('#factionField').isVisible()&&await p.locator('#leaderField').isVisible()&&!await p.locator('#playerFields').isVisible()&&!await p.locator('#purchaseField').isVisible(),'Faction fields');
 assert(await p.locator('[name=faction_id] option').count()===15,'14 fixed factions');
 await p.locator('[name=faction_id]').selectOption('village_guard');await p.locator('#factionPreview img').evaluate(x=>x.decode());
 await p.locator('[name=leader]').fill('Лидер деревни');await p.locator('[name=paid_to]').fill('2027-01-30');
 await p.locator('#saveRecord').click();await p.locator('#recordDialog').waitFor({state:'hidden'});
 assert(submitted.faction_id==='village_guard'&&submitted.leader==='Лидер деревни'&&submitted.subcategory==='all'&&submitted.subject_type==='group'&&!['amount','discount_percent','receipt','discord','steamid','player_nick','product_name'].some(k=>Object.hasOwn(submitted,k)),'Faction create contract');
 await p.locator('#recordBody').getByText('Лидер деревни',{exact:true}).waitFor();
 await p.locator('#recordBody img[src*="faction-village_guard"]').evaluate(x=>x.decode());
 await p.screenshot({path:'want129_factions_content.png'});
 for(const r of [3,4,5,6,7,8]){
  role=r;await p.reload();await p.locator('[data-category=factions]').waitFor({state:'visible'});
  await cat('factions');await p.locator('#recordBody').getByText('Лидер деревни',{exact:true}).waitFor();
  assert(/Стоимость/.test(await p.locator('#recordHead').innerText())&&/Чек/.test(await p.locator('#recordHead').innerText()),'Finance role '+r);
  assert(await p.locator('[data-category]').count()===(r>=5?6:3),'Category permissions '+r);
  assert(await p.locator('#auditNav').isVisible()===(r>=5),'Audit access '+r);
  await p.locator('#addBtn').click();assert(await p.locator('#financeFields').isVisible()&&await p.locator('#receiptField').isVisible(),'Finance form role '+r);
  await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 }
 await p.screenshot({path:'want121_factions.png'});
 if(await p.locator('#closeOverdue').isVisible())await p.locator('#closeOverdue').click();
 await p.locator('#usersNav').click();await p.locator('#usersBody tr').first().waitFor();
 assert(await p.locator('#usersBody tr').count()===10,'Access registry rows');
 const roleChips=await p.locator('#usersBody .role-chip').evaluateAll(nodes=>nodes.map(x=>{
  const s=getComputedStyle(x),dot=x.querySelector('.role-dot'),d=dot?getComputedStyle(dot):null;
  return {border:s.borderTopWidth,image:s.backgroundImage,bg:s.backgroundColor,text:s.color,height:x.getBoundingClientRect().height,marker:!!dot,markerColor:d?.backgroundColor,markerWidth:d?.width,markerHeight:d?.height,markerRadius:d?.borderRadius,label:x.querySelector('.role-label')?.textContent};
 }));
 assert(roleChips.every(x=>x.border==='1px'&&x.image==='none'&&x.bg==='rgb(23, 26, 29)'&&x.height>=24&&x.height<=27&&x.marker&&x.markerWidth==='10px'&&x.markerHeight==='10px'&&x.markerRadius==='50%'&&roles.includes(x.label)),'Compact neutral role badge with colored dot');
 assert(new Set(roleChips.map(x=>x.markerColor)).size===9,'Nine distinct role dot colors');
 assert(new Set(roleChips.map(x=>x.text)).size===1,'Role labels use neutral text');
 assert(await p.locator('#userRole .role-chip').evaluate(x=>getComputedStyle(x).backgroundImage==='none'&&!!x.querySelector('.role-dot')),'Sidebar role tag');
 assert(await p.locator('#usersBody .status.active').first().evaluate(x=>getComputedStyle(x).backgroundColor)==='rgba(0, 0, 0, 0)','Status label still filled');
 assert(await p.locator('#usersBody .status.pending').isVisible()&&await p.locator('#usersBody .status.disabled').isVisible(),'Distinct account states');
 await p.locator('#usersBody button.user-action img[src$="custom-edit.webp"]').first().evaluate(x=>x.decode());
 const otherRow=p.locator('#usersBody tr').filter({hasText:'Туман'});await otherRow.locator('.user-avatar img').evaluate(x=>x.decode());
 assert((await otherRow.locator('.user-avatar img').getAttribute('src')).endsWith(otherAvatar),'Correct foreign avatar');
 const fallbackRow=p.locator('#usersBody tr').filter({hasText:'Ворон'});
 assert(await fallbackRow.locator('.user-avatar').innerText()==='В','Fallback for user without avatar');
 assert(managedReads.includes(2)&&!managedReads.includes(3),'Only users with avatars are fetched');
 assert(await p.locator('#usersBody .user-avatar').count()===adminUsers.length,'All account identity avatars');
 const settingsIcon=p.locator('#accountBtn img.account-settings');await settingsIcon.evaluate(x=>x.decode());
 assert((await settingsIcon.getAttribute('src')).includes('custom-settings.webp?v=1300'),'Supplied settings icon');
 assert(await settingsIcon.evaluate(x=>x.naturalWidth===100&&x.naturalHeight===100&&getComputedStyle(x).borderRadius==='0px'),'Transparent settings icon must be unclipped');
 await p.screenshot({path:'want121_access.png'});
 await p.getByRole('button',{name:'Изменить доступ'}).nth(1).click();
 assert(await p.locator('#userDialogTitle').innerText()==='Туман','Correct account edit');assert(await p.locator('#rolePreview .role-chip').evaluate(x=>getComputedStyle(x).backgroundImage==='none'&&!!x.querySelector('.role-dot')),'Role edit preview uses same marker');await p.locator('#userDialog [data-close="userDialog"]').first().click();
 await p.getByRole('button',{name:'Подтвердить заявку'}).click();await p.waitForFunction(()=>document.querySelector('#userDialogTitle').textContent==='Гранит');
 await p.locator('#userForm button[type=submit]').click();await p.locator('#userDialog').waitFor({state:'hidden'});
 await p.waitForFunction(()=>![...document.querySelectorAll('#usersBody .status.pending')].length);
 // Verify Senior can approve but cannot assign or create roles.
 adminUsers[3].status='pending';role=5;await p.reload();await p.locator('#usersNav').click();await p.locator('#usersBody tr').first().waitFor();
 assert(await p.locator('#createRoleBtn').isHidden(),'Senior cannot create roles');
 assert(await p.locator('#usersBody button.user-action').count()===1,'Senior only pending action');
 await p.getByRole('button',{name:'Подтвердить заявку'}).click();assert(await p.locator('#rolePicker').isHidden(),'Senior role picker hidden');
 await p.locator('#userForm button[type=submit]').click();await p.locator('#userDialog').waitFor({state:'hidden'});
 role=7;await p.reload();await p.locator('#usersNav').click();await p.locator('#usersBody tr').first().waitFor();
 await p.locator('#createRoleBtn').click();await p.locator('#roleForm [name=name]').fill('Куратор');await p.locator('#roleForm [name=access_level]').selectOption('5');
 await p.locator('#roleForm button[type=submit]').click();await p.locator('#roleDialog').waitFor({state:'hidden'});
 await p.locator('#usersBody tr').filter({hasText:'Север'}).locator('button.user-action').click();
 await p.locator('#roleChoices input[value="100"]').check();await p.locator('#userForm button[type=submit]').click();await p.locator('#userDialog').waitFor({state:'hidden'});
 await p.locator('#userRole').getByText('Куратор').waitFor();
 assert(await p.locator('#userRole .role-chip').count()===2,'Multiple own roles');
 await p.screenshot({path:'want130_roles.png'});
 // Frozen and indefinite states, including edit and restored term.
 await cat('houses');await sub('houses','rublevka');await p.locator('#recordBody').getByText('Дом №7').waitFor();
 await p.locator('#recordBody button[aria-label="Редактировать"]').first().click();await p.locator('#termMode').selectOption('frozen');
 assert(await p.locator('#fromField').isHidden()&&await p.locator('#toField').isHidden(),'Frozen removes both date fields');
 await p.locator('#saveRecord').click();await p.locator('#recordDialog').waitFor({state:'hidden'});
 assert(submitted.is_frozen===1&&submitted.paid_to===null&&submitted.paid_from===null,'Frozen payload');
 await p.locator('#recordBody .record-frozen').getByText('Заморожено').waitFor();await p.screenshot({path:'want130_frozen.png'});
 await p.locator('#recordBody button[aria-label="Редактировать"]').first().click();await p.locator('#termMode').selectOption('permanent');
 assert(await p.locator('#fromField').isVisible()&&await p.locator('#toField').isHidden(),'Permanent date fields');
 await p.locator('#saveRecord').click();await p.locator('#recordDialog').waitFor({state:'hidden'});
 assert(submitted.is_frozen===0&&submitted.paid_from&&submitted.paid_to===null,'Permanent payload');
 await p.locator('#recordBody').getByText('Бессрочно').waitFor();
 await p.locator('#soundBtn').click();await p.locator('#soundPanel').waitFor({state:'visible'});await p.locator('#volumeSlider').fill('37');await p.locator('#volumeSlider').dispatchEvent('input');
 await p.waitForFunction(()=>document.querySelector('#volumeValue').textContent==='37%');await p.screenshot({path:'want130_volume.png'});
 await p.reload();await p.locator('#soundBtn').click();await p.waitForFunction(()=>document.querySelector('#volumeSlider').value==='37');
 await p.locator('#muteSound').click();assert(await p.locator('#volumeSlider').inputValue()==='0','Mute');
 await p.locator('#muteSound').click();assert(await p.locator('#volumeSlider').inputValue()==='37','Unmute restores volume');
 await p.locator('#soundBtn').click();
 
 // Account profile: select, preview, confirm, reload, replace and remove, without password.
 await p.locator('#accountBtn').click();await p.locator('#avatarEditor').waitFor({state:'visible'});
 const makeImage=async color=>Buffer.from(await p.evaluate(color=>{const c=document.createElement('canvas');c.width=480;c.height=300;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#182127';ctx.fillRect(120,50,100,150);return c.toDataURL('image/png').split(',')[1]},color),'base64');
 await p.locator('#avatarInput').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('bad')});
 await p.waitForFunction(()=>document.querySelector('#avatarMsg').textContent.includes('Не удалось открыть'));
 const pic=await makeImage('#5d826c');
 await p.locator('#avatarInput').setInputFiles({name:'profile.png',mimeType:'image/png',buffer:pic});
 await p.locator('#saveAvatar').waitFor({state:'visible'});await p.locator('#avatarPreview img').evaluate(x=>x.decode());
 assert(await p.locator('#avatar img').count()===0,'Preview modified sidebar before save');
 assert(await p.locator('#avatarPreview img').evaluate(x=>x.naturalWidth===256&&x.naturalHeight===256),'Avatar not square');
 await p.locator('#saveAvatar').click();await p.locator('#avatar img').evaluate(x=>x.decode());
 assert(avatarRevision!==null&&await p.locator('#avatarMsg').innerText()==='Аватарка сохранена.','Avatar save');
 await p.screenshot({path:'want121_avatar.png'});
 const firstAvatar=avatarImage;
 await p.locator('#accountDialog [data-close=accountDialog]').first().click();await p.reload();
 await p.locator('#avatar img').evaluate(x=>x.decode());assert(avatarReads>0,'Avatar not loaded from server');
 assert((await p.locator('#avatar img').getAttribute('src')).endsWith(firstAvatar),'Saved avatar mismatch');
 await p.locator('#accountBtn').click();
 await p.locator('#avatarInput').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:await makeImage('#a56444')});
 await p.locator('#saveAvatar').waitFor({state:'visible'});await p.locator('#saveAvatar').click();
 await p.waitForFunction(old=>!document.querySelector('#avatar img').src.endsWith(old),firstAvatar);
 assert(avatarImage!==firstAvatar,'Avatar replacement');
 await p.locator('#removeAvatar').click();await p.waitForFunction(()=>!document.querySelector('#avatar img'));
 assert(avatarImage===null&&await p.locator('#avatar').innerText()==='С','Avatar removal fallback');
 await p.locator('#accountDialog [data-close=accountDialog]').first().click();await p.reload();
 await p.locator('#workspace').waitFor({state:'visible'});assert(await p.locator('#avatar img').count()===0,'Avatar deleted after reload');
 avatarSchema=0;await p.reload();await p.locator('#workspace').waitFor({state:'visible'});await p.locator('#accountBtn').click();
 assert(!await p.locator('#avatarEditor').isVisible(),'Old server must not expose unsupported avatar API');
 await p.locator('#accountDialog [data-close=accountDialog]').first().click();
 avatarSchema=1;serverVersion='1.3.0';role=0;await p.reload();await p.locator('#workspace').waitFor({state:'visible'});await p.locator('#accountBtn').click();
 assert(await p.locator('#avatarEditor').isVisible(),'All roles may set avatar');
 await p.locator('#accountDialog [data-close=accountDialog]').first().click();
 serverVersion='1.3.0';await p.reload();await p.locator('#workspace').waitFor({state:'visible'});
 assert(!await p.locator('#usersNav').isVisible(),'No managed avatars or access registry for junior roles');
 const denied=await p.evaluate(async()=>{const r=await fetch('api.php?route='+encodeURIComponent('/api/users/2/avatar'));return r.status});assert(denied===403,'Mock denies unauthorized foreign-avatar requests');
 role=0;recordSchema=3;await p.reload();await p.waitForFunction(()=>document.querySelector('#listMsg').textContent.includes('1.3.0'));assert(await p.locator('#addBtn').isDisabled(),'Old schema writes allowed');
 serverVersion='1.2.9';await p.reload();await p.waitForFunction(()=>document.querySelector('#authMsg').textContent.includes('1.3.0'));assert(await p.locator('#workspace').isHidden(),'Legacy client/server mismatch');
 assert(!errors.length&&!failed.length,JSON.stringify({errors,failed}));
 console.log('PASS: navigation accordion, no group identity columns, house/case filters, overdue icon clears, sound after committed creation only, permissions, legacy API, custom lot action icons, flat access registry with working edit/approval, avatar upload/replace/reload/delete, old API and all-role support, authorized managed avatars, initials and settings icon.');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
