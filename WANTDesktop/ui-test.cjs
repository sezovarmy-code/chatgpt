const {chromium}=require('playwright');
const fs=require('fs');const path=require('path');const root=path.resolve('WANTDesktop/Assets');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1600,height:900}});
 let role=8;let recordSchema=2;let failed=[];let errors=[];let submitted=null;let listRequests=[];
 const records=[
 {id:11,category:'weapons',subject_type:'group',player_nick:'Нейтралы',product_name:'Учебный набор',paid_from:'2000-01-01',paid_to:'2099-01-01',note:'Тестовая запись',amount:'3500.00',discount_percent:'20.00',payable:'2800.00'},
 {id:12,category:'weapons',subject_type:'player',player_nick:'Тест',product_name:'Покупка',discord:'demo',steamid:'76561198000000000',paid_from:'2000-01-01',paid_to:'2001-01-01',note:'',amount:'100',discount_percent:'0',payable:'100'},
 {id:13,category:'houses',subject_type:'player',player_nick:'Игрок',product_name:'Дом №7',house_type:'rublevka',discord:'demo',steamid:'76561198000000000',paid_from:'2000-01-01',paid_to:'2099-01-01',note:'',amount:'100',discount_percent:'0',payable:'100'},
 {id:14,category:'houses',subject_type:'group',player_nick:'Историческая группировка',product_name:null,house_type:null,paid_from:'2000-01-01',paid_to:'2099-01-01',note:'Старое примечание'}
 ];
 p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',q=>failed.push(q.url()));
 const roles=['Junior Content Administrator','Middle Content Administrator','Senior Content Administrator','Junior Administrator','Middle Administrator','Senior Administrator','Community Manager','Team Leader','Project Owner'];
 await p.route('https://want-test.local/**',async r=>{
  const u=new URL(r.request().url());let response;
  if(u.pathname==='/api.php'){
   const api=u.searchParams.get('route');
   if(api==='/api/health')response={status:'ok',version:'1.2.4'};
   else if(api==='/api/me')response={user:{id:1,nickname:'Север',role,role_name:roles[role]},financial:role>=6,manage_users:role>=7,record_schema:recordSchema,categories:[{id:'cars',name:'Машины'},{id:'houses',name:'Дома'},...(role>=6?[{id:'sets',name:'Донат-сеты'},{id:'weapons',name:'Оружие'},{id:'cases',name:'Защитные кейсы'}]:[])],roles};
   else if(api==='/api/records' && r.request().method()==='POST'){submitted=r.request().postDataJSON();response={id:99};}
   else if(api==='/api/records'){listRequests.push(Object.fromEntries(u.searchParams));let rs=records.filter(x=>x.category===u.searchParams.get('category')&&(u.searchParams.get('house_type')===null||u.searchParams.get('house_type')===x.house_type));response={total:rs.length,per_page:50,records:rs};}
   else if(api==='/api/users')response={users:[]};
   else if(api==='/api/audit')response={items:[],events:[],logs:[]};
   else response={ok:true};
   return r.fulfill({json:response});
  }
  let filename=u.pathname==='/'?root+'/index.html':root+u.pathname;
  if(!fs.existsSync(filename))throw Error(filename);
  let ext=path.extname(filename);await r.fulfill({body:fs.readFileSync(filename),contentType:({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon'})[ext]||'application/octet-stream'});
 });
 await p.goto('https://want-test.local/');
 await p.locator('#emptyList').waitFor({state:'visible'});
 if((await p.locator('.brand strong').innerText())!=='WEB ADMIN'||(await p.locator('.brand small').innerText())!=='NOOSFERA TOOLS'||await p.locator('.brand img').count())throw Error('Incorrect text logo');
 const box=await p.locator('#addBtn .icon').boundingBox();
 if(box.width>25||box.height>25)throw Error('Oversized icon: '+JSON.stringify(box));
 const btn=await p.locator('#addBtn').boundingBox(); if(btn.height>55)throw Error('Oversize button');
 const color=await p.locator('#addBtn .icon').evaluate(x=>({stroke:getComputedStyle(x).stroke,fill:getComputedStyle(x).fill}));
 if(color.fill!=='none')throw Error('SVG fill incorrect');
 const headers=await p.locator('#recordHead').innerText();if(!headers.includes('Скидка, %')||headers.includes('Скидка, ₽')||!(headers.indexOf('Получатель')<headers.indexOf('Что приобретено')&&headers.indexOf('Что приобретено')<headers.indexOf('Discord')))throw Error(headers);
 const expectIcon=async(sel,name)=>{
  const loc=p.locator(sel);await loc.waitFor({state:'visible'});
  await loc.evaluate(async(img)=>{await img.decode()});
  const data=await loc.evaluate(img=>({src:img.getAttribute('src'),width:img.naturalWidth,height:img.naturalHeight}));
  if(data.src!=='assets-121/custom-'+name+'.webp'||data.width!==100||data.height!==100)throw Error('Wrong supplied image '+name+' '+JSON.stringify(data));
 };
 for(const name of ['cars','houses','sets','weapons','cases']){
  await expectIcon('[data-category="'+name+'"] img',name);
  await p.locator('[data-category="'+name+'"]').click();await expectIcon('#pageIcon img',name);
 }
 await expectIcon('#usersNav img','users');await p.locator('#usersNav').click();await expectIcon('#pageIcon img','users');
 await expectIcon('#auditNav img','audit');await p.locator('#auditNav').click();await expectIcon('#pageIcon img','audit');
 await p.locator('[data-category="cars"]').click();await expectIcon('#emptyList img','empty');
 await p.screenshot({path:'want121_owner.png'});
 await p.locator('[data-category="weapons"]').click();
 await p.locator('#recordBody tr.record-active').waitFor({state:'visible'});await p.locator('#recordBody tr.record-expired').waitFor({state:'visible'});
 if(await p.locator('#recordBody .status-line').count())throw Error('Payment badge still exists');
 if(!(await p.locator('#recordBody').innerText()).includes('Учебный набор'))throw Error('Purchase title missing');
 await expectIcon('#recordBody tr.record-active .recipient-icon img','group');await expectIcon('#recordBody tr.record-expired .recipient-icon img','player');
 await p.screenshot({path:'want121_status.png'});
 await p.locator('[data-category="houses"]').click();
 await p.locator('#houseFilters').waitFor({state:'visible'});if(await p.locator('#subjectFilters').isVisible())throw Error('House group filter visible');
 await p.locator('#recordBody').getByText('Историческая группировка',{exact:true}).waitFor();if(!(await p.locator('#recordBody').innerText()).includes('Старое примечание'))throw Error('Legacy note lost');
 await p.locator('[data-house="rublevka"]').click();await p.locator('#recordBody').getByText('Дом №7',{exact:true}).waitFor();
 await p.waitForFunction(()=>document.querySelectorAll('#recordBody tr').length===1);
 if(!listRequests.some(x=>x.category==='houses'&&x.house_type==='rublevka'))throw Error('House filter not sent');
 await p.screenshot({path:'want121_house.png'});
 await p.locator('#addBtn').click();if(await p.locator('#groupChoice').isVisible()||!(await p.locator('#groupChoice input').isDisabled()))throw Error('House group allowed');
 if((await p.locator('[name=house_type]').inputValue())!=='rublevka')throw Error('House type not preselected');
 await expectIcon('#typeSwitch img:visible','player');
 await p.locator('[name=player_nick]').fill('Игрок');await p.locator('[name=discord]').fill('demo');await p.locator('#recordForm [name=steamid]').fill('76561198000000000');await p.locator('[name=product_name]').fill('Дом №8');await p.locator('#saveRecord').click();
 await p.locator('#recordDialog').waitFor({state:'hidden'});if(!submitted||submitted.product_name!=='Дом №8'||submitted.house_type!=='rublevka'||submitted.subject_type!=='player')throw Error('House creation payload invalid '+JSON.stringify(submitted));
 await p.locator('[data-category="cases"]').click();if(await p.locator('#subjectFilters').isVisible()||await p.locator('#houseFilters').isVisible())throw Error('Case group/house filter visible');
 await p.locator('#addBtn').click();if(await p.locator('#groupChoice').isVisible()||!(await p.locator('#groupChoice input').isDisabled())||!(await p.locator('[name=house_type]').isDisabled()))throw Error('Case bad purchaser/type');
 await p.locator('#recordDialog [data-close="recordDialog"]').first().click();await p.locator('[data-category="cars"]').click();
 await p.locator('#addBtn').click();await expectIcon('#dialogIcon img','cars');await p.locator('label').filter({has:p.locator('input[value=group]')}).click();
 if(await p.locator('#playerFields').isVisible())throw Error('Group fields visible');await expectIcon('#groupChoice img','group');await expectIcon('#typeSwitch label:first-child img','player');
 await p.locator('[name=amount]').fill('3500');await p.locator('[name=discount_percent]').fill('20');
 const total=await p.locator('#payablePreview').innerText();if(!total.includes('2')||!total.includes('800'))throw Error(total);
 await p.screenshot({path:'want121_group.png'});
 role=0;await p.reload();await p.locator('#emptyList').waitFor({state:'visible'});if((await p.locator('#recordHead').innerText()).includes('Скидка'))throw Error('Junior finance shown');
 if(await p.locator('[data-category]').count()!==2)throw Error('Junior sees senior categories');
 await p.locator('#addBtn').click();if(await p.locator('#financeFields').isVisible())throw Error('Junior finance form shown');
 recordSchema=undefined;await p.reload();await p.waitForFunction(()=>document.querySelector('#listMsg').textContent.includes('Обновите серверную часть WANT до 1.2.4'));if(!(await p.locator('#addBtn').isDisabled()))throw Error('Old API accepted new writes');
 if(errors.length||failed.length)throw Error(JSON.stringify({errors,failed}));
 console.log('PASS: icon size',box,'button size',btn,'stroke',color,'price',total,'role restrictions verified, all assets loaded.');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
