const {chromium}=require('playwright');
const fs=require('fs');const path=require('path');const root=path.resolve('WANTDesktop/Assets');
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1600,height:900}});
 let role=7,recordSchema=4,submitted,failCreate=false,failed=[],errors=[],requests=[];
 const base={subject_type:'player',player_nick:'Тест',discord:'demo',steamid:'76561198000000000',paid_from:'2000-01-01',paid_to:'2099-01-01',note:'',amount:'100',discount_percent:'0',payable:'100'};
 let records=[
 {...base,id:11,category:'weapons',subject_type:'group',player_nick:'Группировка',product_name:'Учебный набор',paid_to:'2001-01-01',discord:null,steamid:null},
 {...base,id:12,category:'weapons',product_name:'Покупка'},
 {...base,id:13,category:'houses',product_name:'Дом №7',house_type:'rublevka'},
 {...base,id:14,category:'houses',player_nick:'Старая запись',product_name:null,house_type:null,note:'Старое примечание'},
 {...base,id:15,category:'cases',product_name:'Старый кейс',case_type:null,paid_to:'2001-01-01'}
 ];
 p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',q=>{if(q.failure()?.errorText!=='net::ERR_ABORTED')failed.push(q.url())});
 const roles=['Junior Content Administrator','Middle Content Administrator','Senior Content Administrator','Junior Administrator','Middle Administrator','Senior Administrator','Community Manager','Team Leader','Project Owner'];
 await p.addInitScript(()=>{window.soundStarts=0;window.overdueSounds=0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){const result=play.apply(this,args);if(this.src.endsWith('/overdue-alert.mp3'))result.then(()=>window.overdueSounds++).catch(()=>{});return result};const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.soundStarts++;return start.apply(this,args)}});
 await p.route('https://want-test.local/**',async r=>{
  const u=new URL(r.request().url()),method=r.request().method();let response;
  if(u.pathname==='/api.php'){
   const api=u.searchParams.get('route');
   if(api==='/api/health')response={status:'ok',version:'1.2.6'};
   else if(api==='/api/me'){
    const categories=[{id:'cars',name:'Машины'},{id:'houses',name:'Дома'},...(role>=6?[{id:'sets',name:'Донат-сеты'},{id:'weapons',name:'Оружие'},{id:'cases',name:'Защитные кейсы'}]:[])],alerts={};
    for(const c of categories){const rs=records.filter(x=>x.category===c.id);let subcategories={};for(const x of rs){const key=c.id==='houses'?(x.house_type||'unassigned'):c.id==='cases'?(x.case_type||'unassigned'):x.subject_type;if(x.paid_to<'2026-12-30')subcategories[key]=(subcategories[key]||0)+1}alerts[c.id]={overdue:rs.filter(x=>x.paid_to<'2026-12-30').length,unassigned:rs.filter(x=>(c.id==='houses'&&!x.house_type)||(c.id==='cases'&&!x.case_type)).length,subcategories}}
    response={user:{id:1,nickname:'Север',role,role_name:roles[role]},financial:role>=6,manage_users:role>=7,record_schema:recordSchema,today:'2026-12-30',alerts,categories,roles};
   }
   else if(api==='/api/records' && method==='POST'){
    submitted=r.request().postDataJSON();if(failCreate)return r.fulfill({status:400,json:{error:'Тестовая ошибка'}});
    records.push({...base,...submitted,id:99,product_name:submitted.category==='cases'?'Топаз':submitted.product_name});response={id:99};
   }
   else if(api==='/api/records' && method==='GET'){
    requests.push(Object.fromEntries(u.searchParams));const cat=u.searchParams.get('category'),sub=u.searchParams.get('subject'),typ=u.searchParams.get('house_type')||u.searchParams.get('case_type'),k=cat==='houses'?'house_type':'case_type';
    let rs=records.filter(x=>x.category===cat&&(sub==='all'||x.subject_type===sub)&&(!typ||(typ==='unassigned'?!x[k]:x[k]===typ)));
    response={total:rs.length,per_page:50,records:rs};
   }
   else if(api==='/api/records/11'&&method==='DELETE'){records=records.filter(x=>x.id!==11);response={ok:true}}
   else if(api==='/api/users')response={users:[]};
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
 await p.locator('#emptyList').waitFor({state:'visible'});
 assert(await p.locator('[data-parent=cars]:visible').count()===2,'Car subcategories');
 await p.locator('#overdueIsland').waitFor({state:'visible'});
 assert((await p.locator('#overdueCategories').innerText()).includes('Оружие')&&(await p.locator('#overdueCategories').innerText()).includes('Защитные кейсы'),'Login notification missing categories');
 await p.waitForFunction(()=>window.overdueSounds===1,{},{timeout:10000});
 await p.screenshot({path:'want121_notification.png'});
 await p.locator('#overdueCategories button').filter({hasText:'Оружие'}).click();
 await p.locator('#overdueIsland').waitFor({state:'hidden'});
 await p.locator('[data-parent=weapons][data-subcategory=group]').waitFor({state:'visible'});
 assert(await p.locator('[data-parent=weapons][data-subcategory=group] .nav-alert').isVisible(),'Group overdue indicator missing');
 assert(!(await p.locator('[data-parent=weapons][data-subcategory=player] .nav-alert').isVisible()),'Wrong player overdue indicator');
 const bg=await p.locator('[data-parent=weapons][data-subcategory=group]').evaluate(n=>getComputedStyle(n).backgroundColor);
 assert(bg==='rgba(0, 0, 0, 0)'||bg==='rgb(36, 40, 44)','Selected subcategory not neutral '+bg);
 await p.locator('#recordBody').getByText('Группировка',{exact:true}).first().waitFor();
 await p.screenshot({path:'want121_subalerts.png'});
 await cat('cars');await p.locator('#emptyList').waitFor({state:'visible'});
 assert(await p.locator('#subjectFilters,#houseFilters').count()===0,'Old top filters exist');
 assert(await p.locator('[data-category=weapons] .nav-alert').isVisible(),'Overdue alert absent on other category');
 assert(!(await p.locator('[data-category=houses] .nav-alert').isVisible()),'False overdue');
 await p.locator('[data-category=weapons] .nav-alert').evaluate(x=>x.decode());
 await cat('weapons');await p.locator('#recordBody').getByText('Покупка',{exact:true}).waitFor();
 await sub('weapons','group');await p.locator('#recordBody').getByText('Группировка',{exact:true}).first().waitFor();
 let head=await p.locator('#recordHead').innerText();assert(!head.includes('Discord')&&!head.includes('SteamID'),'Group columns');
 assert(await p.locator('#recordBody tr.record-expired').count()===1,'Expired row');
 await p.screenshot({path:'want121_status.png'});
 await p.locator('#recordBody .remove').click();await p.locator('#confirmDelete').click();await p.locator('[data-category=weapons] .nav-alert').waitFor({state:'hidden'});await p.locator('[data-parent=weapons][data-subcategory=group] .nav-alert').waitFor({state:'hidden'});assert(await p.evaluate(()=>overdueSounds)===1,'Sound replayed after mutation');
 await cat('houses');assert(await p.locator('[data-parent=houses]:visible').count()===4,'House tree including old data');
 await sub('houses','unassigned');await p.locator('#recordBody').getByText('Старая запись',{exact:true}).waitFor();
 await sub('houses','rublevka');await p.locator('#recordBody').getByText('Дом №7',{exact:true}).waitFor();
 await p.screenshot({path:'want121_house.png'});
 await p.locator('#addBtn').click();assert(!(await p.locator('#groupChoice').isVisible()),'House allows group');assert(await p.locator('[name=house_type]').inputValue()==='rublevka','House not preselected');
 await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 await cat('cases');assert(await p.locator('[data-parent=cases]:visible').count()===6,'Case 5 + unassigned');assert(await p.locator('[data-parent=cases][data-subcategory=unassigned] .nav-alert').isVisible(),'Legacy case overdue');assert(!(await p.locator('#recordHead').innerText()).includes('Что приобретено'),'Case purchase column present');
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
 role=0;await p.reload();await p.locator('#emptyList').waitFor({state:'visible'});assert(await p.locator('[data-category]').count()===2,'Junior category restriction');assert(!(await p.locator('#overdueIsland').isVisible()),'Junior sees senior overdue information');assert(!(await p.locator('#recordHead').innerText()).includes('Скидка'),'Junior finance');
 await p.locator('#addBtn').click();assert(!(await p.locator('#financeFields').isVisible()),'Junior finance form');await p.locator('#recordDialog [data-close=recordDialog]').first().click();
 recordSchema=3;await p.reload();await p.waitForFunction(()=>document.querySelector('#listMsg').textContent.includes('1.2.6'));assert(await p.locator('#addBtn').isDisabled(),'Old schema writes allowed');
 assert(!errors.length&&!failed.length,JSON.stringify({errors,failed}));
 console.log('PASS: navigation accordion, no group identity columns, house/case filters, overdue icon clears, sound after committed creation only, permissions, legacy API.');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
