(function(){
'use strict';
const BASE='https://kpnlechlpdpoivrafehl.supabase.co',BOOK=BASE+'/functions/v1/booking/',CONTENT=BASE+'/functions/v1/booking-content';
const params=new URLSearchParams(location.search),parts=location.pathname.split('/').filter(Boolean),slug=(params.get('clinic')||parts[parts.length-1]||'').trim(),$=id=>document.getElementById(id);
const days=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'],shortDays=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'],monthNames=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const S={ctx:null,content:{},articles:[],min:null,max:null,months:[],month:'',date:'',time:'',items:[],slots:[],busy:false,requestId:''};
const pad=n=>String(n).padStart(2,'0'),key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),parse=s=>new Date(s+'T12:00:00'),mkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1);
const api=()=>BOOK+encodeURIComponent(slug),contentApi=()=>CONTENT+'?slug='+encodeURIComponent(slug);
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function time(v){const p=String(v||'').slice(0,5).split(':').map(Number),h=p[0]||0;return ((h%12)||12)+':'+pad(p[1]||0)+' '+(h>=12?'م':'ص');}
function date(v){return new Intl.DateTimeFormat('ar-IQ',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(parse(v));}
function monthName(k){const p=k.split('-').map(Number);return monthNames[p[1]-1]+' '+p[0];}
function msg(id,t,type){const e=$(id);if(!e)return;e.textContent=t||'';e.className='notice'+(t?' show '+(type||'bad'):'');}
function logo(url){const img=$('clinicLogo'),fallback=$('logoFallback');if(!url){img.hidden=true;fallback.hidden=false;return;}img.onload=()=>{img.hidden=false;fallback.hidden=true;};img.onerror=()=>{img.hidden=true;fallback.hidden=false;};img.src=url;}
function applyClinic(ctx){
 const c=ctx.clinic||{},name=c.doctor_name||'البروفيسور الإيراني رمضاني',spec=c.specialty||'اختصاصي علاج وجراحة العظام والمفاصل والعمود الفقري والحقن العلاجية';
 $('clinicName').textContent=c.name||'العيادة التخصصية';$('doctorName').textContent=name;$('photoCaption').textContent=name;$('specialty').textContent=spec;$('factSpecialty').textContent=spec;
 $('sideDoctorName').textContent=name;$('sideSpecialty').textContent=spec;document.title='حجز موعد | '+name;logo(c.logo_url);
 if(c.tagline){$('doctorCredential').querySelector('span').textContent=c.tagline;}
 if(c.maps_url){$('mapsHeroBtn').href=c.maps_url;$('mapsHeroBtn').hidden=false;}
 if(c.phone){$('phoneHeroBtn').href='tel:'+String(c.phone).replace(/\s+/g,'');$('phoneHeroBtn').hidden=false;$('sidePhone').textContent=c.phone;}
 $('sideAddress').textContent=c.address||'يرجى مراجعة موقع العيادة';hours(ctx.booking&&ctx.booking.hours||[]);
}
function hours(list){$('hoursList').innerHTML=!list.length?'<p class="no-articles">لم يتم تحديد أوقات الدوام للعرض.</p>':list.map(h=>'<div class="hours-row"><span>'+days[Number(h.weekday)]+'</span><strong>'+time(h.start_time)+' – '+time(h.end_time)+'</strong></div>').join('');}
async function loadContent(){
 try{const r=await fetch(contentApi(),{cache:'no-store'});if(!r.ok)return;const data=await r.json();S.content=data.content||{};S.articles=Array.isArray(data.articles)?data.articles:[];articles();
 const c=S.ctx&&S.ctx.clinic||{},lines=String(S.content.professional_bio||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const rest=lines.filter(line=>![c.doctor_name,c.tagline,c.specialty].filter(Boolean).some(v=>line===String(v).trim())).join('\n');
 if(rest){$('professionalBio').textContent=rest;$('professionalBio').hidden=false;}
 }catch(e){}
}
function articles(){
 const box=$('articleList');if(!S.articles.length){$('articlesSection').hidden=true;return;}
 $('articlesSection').hidden=false;box.innerHTML=S.articles.map((a,i)=>'<button type="button" class="article-link" data-article="'+i+'"><span><small>مقال طبي · '+String(i+1).padStart(2,'0')+'</small><strong>'+esc(a.title)+'</strong></span><svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>').join('');
 box.querySelectorAll('[data-article]').forEach(b=>b.addEventListener('click',()=>{const a=S.articles[Number(b.dataset.article)];$('articleDialogTitle').textContent=a.title||'';$('articleDialogBody').textContent=a.body||'';$('articleDialog').showModal();}));
}
function openDays(){return new Set((S.ctx.booking&&S.ctx.booking.open_weekdays||[]).map(Number));}
function setupCalendar(){
 const today=new Date();today.setHours(12,0,0,0);const max=new Date(today);max.setDate(max.getDate()+Math.min(60,Math.max(1,Number(S.ctx.booking.window_days||30))));S.min=today;S.max=max;
 let cur=new Date(today.getFullYear(),today.getMonth(),1,12),end=new Date(max.getFullYear(),max.getMonth(),1,12);S.months=[];while(cur<=end){S.months.push(mkey(cur));cur.setMonth(cur.getMonth()+1);}S.month=S.months[0];renderCalendar();chooseFirstDate();
}
function dateList(k){const [y,m]=k.split('-').map(Number),open=openDays(),out=[],last=new Date(y,m,0,12).getDate();for(let d=1;d<=last;d++){const dt=new Date(y,m-1,d,12);if(dt>=S.min&&dt<=S.max&&open.has(dt.getDay()))out.push(key(dt));}return out;}
function renderCalendar(){
 const [y,m]=S.month.split('-').map(Number),first=new Date(y,m-1,1,12).getDay(),last=new Date(y,m,0,12).getDate(),open=openDays();$('monthTitle').textContent=monthName(S.month);
 const i=S.months.indexOf(S.month);$('prevMonth').disabled=i<=0;$('nextMonth').disabled=i===S.months.length-1;
 let out='';for(let n=0;n<first;n++)out+='<span class="calendar-empty"></span>';
 for(let d=1;d<=last;d++){const dt=new Date(y,m-1,d,12),k=key(dt),ok=dt>=S.min&&dt<=S.max&&open.has(dt.getDay()),sel=k===S.date;
 out+='<button type="button" class="calendar-day'+(ok?' available':'')+(sel?' selected':'')+'" data-date="'+k+'" '+(!ok?'disabled':'')+'><strong>'+d+'</strong><small>'+shortDays[dt.getDay()]+'</small></button>';}
 $('calendarGrid').innerHTML=out;$('calendarGrid').querySelectorAll('[data-date]:not(:disabled)').forEach(b=>b.addEventListener('click',()=>selectDate(b.dataset.date)));
}
function chooseFirstDate(){if(!openDays().size){$('calendarGrid').innerHTML='<div class="time-empty">لم تُحدد العيادة أياماً متاحة للحجز.</div>';return;}const first=S.months.flatMap(dateList)[0];if(first)selectDate(first,true);}
function progress(){
 const ok=validName()&&validPhone()&&validAge()&&validGender(),steps=document.querySelectorAll('.progress-step'),has=S.date&&S.time;
 steps[0].className='progress-step'+(has?' done':' active');steps[1].className='progress-step'+(has?(ok?' done':' active'):'');steps[2].className='progress-step'+(has&&ok?' active':'');
}
function availability(count){
 const cfg=S.ctx.booking||{},last=Math.max(1,Number(cfg.availability_last_threshold||1)),low=Math.max(last,Number(cfg.availability_low_threshold||3)),tone=count===0?'full':count<=last?'last':count<=low?'low':'good',label=count===0?'اكتمل الحجز':tone==='last'?'آخر المواعيد المتاحة':tone==='low'?'مواعيد محدودة متبقية':'المواعيد متاحة';
 const e=$('availabilityIndicator');e.className='availability-indicator '+tone;e.querySelector('span').textContent=label+' · '+count+' متاح';e.hidden=false;
 const top=$('topAvailability');top.className='top-status '+tone;top.innerHTML='<i></i>'+label+' · '+count;
}
function selectDate(k,load=true){S.date=k;S.time='';S.items=[];S.slots=[];$('selectedDateText').textContent=date(k);renderCalendar();$('slotsWrap').innerHTML='<p class="time-empty">جارٍ تحميل الأوقات المتاحة...</p>';$('availabilityIndicator').hidden=true;validate();if(load!==false)getSlots();}
async function getSlots(){
 if(!S.date)return;try{const r=await fetch(api()+'?api=slots&date='+encodeURIComponent(S.date),{cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.error||'تعذر تحميل الأوقات');
 S.items=(d.all_slots||[]).map(x=>({time:String(x.time||'').slice(0,5),status:x.status==='booked'?'booked':'available'})).filter(x=>/^\d{2}:\d{2}$/.test(x.time));
 if(!S.items.length)S.items=(d.slots||[]).map(t=>({time:String(t).slice(0,5),status:'available'}));S.slots=S.items.filter(x=>x.status==='available').map(x=>x.time);
 if(S.time&&!S.slots.includes(S.time))S.time='';availability(S.slots.length);renderTimes();validate();
 }catch(e){S.items=[];S.slots=[];$('slotsWrap').innerHTML='<p class="time-empty">'+esc(e.message||'تعذر تحميل الأوقات')+'</p>';availability(0);validate();}
}
function renderTimes(){
 const available=S.items.filter(x=>x.status==='available');if(!available.length){$('slotsWrap').innerHTML='<p class="time-empty">'+(S.items.length?'اكتمل الحجز لهذا اليوم. اختر يوماً آخر.':'لا توجد أوقات متاحة في هذا اليوم.')+'</p>';return;}
 const groups=[{name:'الفترة الصباحية',items:available.filter(x=>+x.time.slice(0,2)<12)},{name:'فترة الظهيرة',items:available.filter(x=>+x.time.slice(0,2)>=12&&+x.time.slice(0,2)<17)},{name:'الفترة المسائية',items:available.filter(x=>+x.time.slice(0,2)>=17)}].filter(g=>g.items.length);
 $('slotsWrap').innerHTML='<div class="time-groups">'+groups.map(g=>'<section><div class="time-group-title">'+g.name+'</div><div class="time-options">'+g.items.map(x=>'<button type="button" class="time-option'+(S.time===x.time?' selected':'')+'" data-time="'+x.time+'">'+time(x.time)+'</button>').join('')+'</div></section>').join('')+'</div>';
 $('slotsWrap').querySelectorAll('[data-time]').forEach(b=>b.addEventListener('click',()=>{S.time=b.dataset.time;renderTimes();validate();}));
}
function validName(){return $('name').value.trim().length>=2;}function validPhone(){return $('phone').value.replace(/\D/g,'').length>=8;}
function validAge(){const s=$('age').value.trim(),n=Number(s);return s!==''&&Number.isInteger(n)&&n>=0&&n<=120;}
function validGender(){return ['male','female'].includes($('gender').value);}
function validate(){
 $('nameError').textContent=$('name').value.trim()&&!validName()?'يرجى كتابة الاسم الكامل':'';
 $('phoneError').textContent=$('phone').value.trim()&&!validPhone()?'يرجى إدخال رقم هاتف صحيح':'';
 $('ageError').textContent=$('age').value.trim()&&!validAge()?'أدخل العمر من 0 إلى 120 سنة':'';
 $('genderError').textContent=$('gender').value&&!validGender()?'يرجى اختيار الجنس':'';
 $('reviewBtn').disabled=!(S.date&&S.time&&validName()&&validPhone()&&validAge()&&validGender())||S.busy;progress();
}
function openReview(){
 validate();if($('reviewBtn').disabled){notice('notice','أكمل اختيار الموعد وبيانات المريض أولاً.','bad');return;}
 const c=S.content;$('reviewPatient').textContent=$('name').value.trim();$('reviewPhone').textContent=$('phone').value.trim();$('reviewDate').textContent=date(S.date);$('reviewTime').textContent=time(S.time);
 $('paymentMethod').textContent=c.payment_method||'SuperQi';$('paymentAccount').textContent=c.payment_account||'بيانات الاستلام غير متوفرة';$('paymentAccountName').textContent=c.payment_account_name||'—';
 $('paymentInstructions').textContent=c.payment_instructions||'حوّل عبر تطبيق SuperQi إلى بيانات الاستلام أعلاه، ثم أرسل لقطة شاشة الإيصال للعيادة عبر واتساب.';
 $('bookingPolicy').textContent=c.booking_instructions||'لا يمكن إلغاء الحجز بعد تثبيته. مدة الانتظار المتوقعة من ١٠ إلى ٦٠ دقيقة بحسب سير المعاينات.';
 const icon=$('paymentIcon');icon.innerHTML='';if(c.payment_icon_url){const img=document.createElement('img');img.src=c.payment_icon_url;img.alt='SuperQi';icon.appendChild(img);}else icon.textContent='QI';
 $('paymentDone').checked=false;$('confirmBookingBtn').disabled=true;notice('confirmNotice','','');$('reviewDialog').showModal();
}
function waMessage(id){
 const c=S.ctx.clinic||{},gender=$('gender').value==='male'?'ذكر':'أنثى';
 return ['السلام عليكم، أؤكد طلب الحجز لدى '+(c.doctor_name||'البروفيسور رمضاني'),'رقم الطلب: '+id,'اسم المريض: '+$('name').value.trim(),'رقم الهاتف: '+$('phone').value.trim(),'العمر: '+$('age').value,'الجنس: '+gender,'اليوم: '+date(S.date),'الوقت: '+time(S.time),$('note').value.trim()?'ملاحظة: '+$('note').value.trim():'','طريقة الدفع: SuperQi','تم التحويل، وسأرفق صورة تأكيد التحويل (سكرين شوت) في هذه المحادثة.','يرجى تأكيد استلام الحجز من السكرتيرة.'].filter(Boolean).join('\n');
}
async function confirm(){
 if(S.busy)return;if(!$('paymentDone').checked){notice('confirmNotice','أكمل التحويل عبر SuperQi وفعّل مربع التأكيد قبل إرسال الطلب.','bad');return;}
 S.busy=true;$('confirmBookingBtn').disabled=true;$('confirmBookingBtn').textContent='جارٍ إرسال طلب الحجز...';
 try{
  const userNote=$('note').value.trim(),note=('تأكيد الدفع: المراجع أكد إتمام التحويل عبر SuperQi، وصورة الإيصال مطلوبة عبر واتساب.'+(userNote?' | ملاحظة المريض: '+userNote:'')).slice(0,500);
  const body={date:S.date,time:S.time,name:$('name').value.trim(),phone:$('phone').value.trim(),age:Number($('age').value),gender:$('gender').value,note,website:$('website').value};
  const r=await fetch(api(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),result=await r.json();if(!r.ok)throw new Error(result.error||'تعذر إرسال طلب الحجز');
  S.requestId=String(result.request_id||'');
  $('successSummary').innerHTML='<div><span>الموعد</span><strong>'+esc(date(S.date))+' · '+esc(time(S.time))+'</strong></div><div style="margin-top:7px"><span>رقم الطلب</span> <b class="booking-ref">'+esc(S.requestId.slice(0,8)||'تم التسجيل')+'</b></div><div style="margin-top:8px">الحالة: <strong>بانتظار مراجعة السكرتيرة</strong></div>';
  const wa=String(S.ctx.clinic.whatsapp_number||'').replace(/\D/g,'');if(wa){$('successWhatsApp').href='https://wa.me/'+wa+'?text='+encodeURIComponent(waMessage(S.requestId));$('successWhatsApp').hidden=false;}else $('successWhatsApp').hidden=true;
  $('reviewDialog').close();$('successDialog').showModal();
 }catch(e){notice('confirmNotice',e.message||'تعذر إرسال الطلب.','bad');}
 finally{S.busy=false;$('confirmBookingBtn').textContent='تأكيد الحجز وإرساله للعيادة';$('confirmBookingBtn').disabled=!$('paymentDone').checked;}
}
async function init(){
 if(!slug){$('page').innerHTML='<p>رابط الحجز غير مكتمل.</p>';return;}
 try{const [r]=await Promise.all([fetch(api()+'?api=context',{cache:'no-store'}),loadContent()]);const ctx=await r.json();if(!r.ok)throw new Error(ctx.error||'صفحة الحجز غير متاحة');
 S.ctx=ctx;applyClinic(ctx);await loadContent();setupCalendar();
 }catch(e){$('page').innerHTML='<p style="padding:60px;text-align:center;color:#a43c48">تعذر فتح صفحة الحجز: '+esc(e.message)+'</p>';}
}
$('prevMonth').addEventListener('click',()=>{const i=S.months.indexOf(S.month);if(i>0){S.month=S.months[i-1];renderCalendar();}});
$('nextMonth').addEventListener('click',()=>{const i=S.months.indexOf(S.month);if(i>=0&&i<S.months.length-1){S.month=S.months[i+1];renderCalendar();}});
$('bookingForm').addEventListener('submit',e=>{e.preventDefault();openReview();});
['name','phone','age'].forEach(id=>$(id).addEventListener('input',validate));$('gender').addEventListener('change',validate);
$('paymentDone').addEventListener('change',()=>{$('confirmBookingBtn').disabled=!$('paymentDone').checked||S.busy;notice('confirmNotice','','');});
$('confirmBookingBtn').addEventListener('click',confirm);
$('copyPaymentAccount').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('paymentAccount').textContent.trim());$('copyPaymentAccount').textContent='تم النسخ';setTimeout(()=>$('copyPaymentAccount').textContent='نسخ الرقم',1600);}catch(e){notice('confirmNotice','تعذر النسخ تلقائياً، اضغط مطولاً على الرقم لنسخه.','bad');}});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
['reviewDialog','successDialog','articleDialog'].forEach(id=>$(id).addEventListener('click',e=>{if(e.target===$(id))$(id).close();}));
$('newBookingBtn').addEventListener('click',()=>$('successDialog').close());
init();
})();