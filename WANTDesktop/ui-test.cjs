const {chromium}=require('playwright');
const fs=require('fs');const path=require('path');const root=path.resolve('WANTDesktop/Assets');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1600,height:900}});
 let role=8;let failed=[];let errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',q=>failed.push(q.url()));
 const roles=['Junior Content Administrator','Middle Content Administrator','Senior Content Administrator','Junior Administrator','Middle Administrator','Senior Administrator','Community Manager','Team Leader','Project Owner'];
 await p.route('https://want-test.local/**',async r=>{
  const u=new URL(r.request().url());let response;
  if(u.pathname==='/api.php'){
   const api=u.searchParams.get('route');
   if(api==='/api/health')response={status:'ok',version:'1.2.1'};
   else if(api==='/api/me')response={user:{id:1,nickname:'Север',role,role_name:roles[role]},financial:role>=6,manage_users:role>=7,categories:[{id:'cars',name:'Машины'},{id:'houses',name:'Дома'},...(role>=6?[{id:'sets',name:'Донат-сеты'},{id:'weapons',name:'Оружие'},{id:'cases',name:'Защитные кейсы'}]:[])],roles};
   else if(api==='/api/records')response={total:0,per_page:50,records:[]};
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
 const box=await p.locator('#addBtn .icon').boundingBox();
 if(box.width>25||box.height>25)throw Error('Oversized icon: '+JSON.stringify(box));
 const btn=await p.locator('#addBtn').boundingBox(); if(btn.height>55)throw Error('Oversize button');
 const color=await p.locator('#addBtn .icon').evaluate(x=>({stroke:getComputedStyle(x).stroke,fill:getComputedStyle(x).fill}));
 if(color.fill!=='none')throw Error('SVG fill incorrect');
 const headers=await p.locator('#recordHead').innerText();if(!headers.includes('Скидка, %')||headers.includes('Скидка, ₽'))throw Error(headers);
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
 await p.locator('#addBtn').click();await expectIcon('#dialogIcon img','cars');await p.locator('label').filter({has:p.locator('input[value=group]')}).click();
 if(await p.locator('#playerFields').isVisible())throw Error('Group fields visible');
 await p.locator('[name=amount]').fill('3500');await p.locator('[name=discount_percent]').fill('20');
 const total=await p.locator('#payablePreview').innerText();if(!total.includes('2')||!total.includes('800'))throw Error(total);
 await p.screenshot({path:'want121_group.png'});
 role=0;await p.reload();await p.locator('#emptyList').waitFor({state:'visible'});if((await p.locator('#recordHead').innerText()).includes('Скидка'))throw Error('Junior finance shown');
 if(await p.locator('[data-category]').count()!==2)throw Error('Junior sees senior categories');
 await p.locator('#addBtn').click();if(await p.locator('#financeFields').isVisible())throw Error('Junior finance form shown');
 if(errors.length||failed.length)throw Error(JSON.stringify({errors,failed}));
 console.log('PASS: icon size',box,'button size',btn,'stroke',color,'price',total,'role restrictions verified, all assets loaded.');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
