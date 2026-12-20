(function(){
'use strict';
const BASE='https://kpnlechlpdpoivrafehl.supabase.co',BOOK=BASE+'/functions/v1/booking/',CONTENT=BASE+'/functions/v1/booking-content';
const params=new URLSearchParams(location.search),parts=location.pathname.split('/').filter(Boolean),slug=(params.get('clinic')||parts[parts.length-1]||'').trim(),$=id=>document.getElementById(id);
const days=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'],shortDays=['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت'],monthNames=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const S={ctx:null,content:{},articles:[],min:null,max:null,months:[],month:'',date:'',time:'',items:[],slots:[],dayAvailability:{},remainingCapacity:0,busy:false,requestId:'',slotRequest:0};
const pad=n=>String(n).padStart(2,'0'),key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),parse=s=>new Date(s+'T12:00:00'),mkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1);
const api=()=>BOOK+encodeURIComponent(slug),contentApi=()=>CONTENT+'?slug='+encodeURIComponent(slug);
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function time(v){const p=String(v||'').slice(0,5).split(':').map(Number),h=p[0]||0;return ((h%12)||12)+':'+pad(p[1]||0)+' '+(h>=12?'م':'ص');}
function date(v){return new Intl.DateTimeFormat('ar-IQ',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(parse(v));}
function monthName(k){const p=k.split('-').map(Number);return monthNames[p[1]-1]+' '+p[0];}
function msg(id,t,type){const e=$(id);if(!e)return;e.textContent=t||'';e.className='notice'+(t?' show '+(type||'bad'):'');}
function logo(url){const img=$('clinicLogo'),fallback=$('logoFallback');if(!url){img.hidden=true;fallback.hidden=false;return;}img.onload=()=>{img.hidden=false;fallback.hidden=true;};img.onerror=()=>{img.hidden=true;fallback.hidden=false;};img.src=url;}
let activeDoctorProfile=1;
function doctorPhotoUrl(path){return path?BASE+'/storage/v1/object/public/clinic-branding/'+String(path).split('/').map(encodeURIComponent).join('/') :'';}
function renderDoctorProfile(){
 const c=S.ctx&&S.ctx.clinic||{},second=activeDoctorProfile===2;
 const name=(second?c.doctor2_name:c.doctor_name)||(!second?'البروفيسور الإيراني رمضاني':'');
 const photo=second?doctorPhotoUrl(c.doctor2_photo_path):c.logo_url;
 const shownName=name||c.doctor_name||'البروفيسور الإيراني رمضاني';
 $('doctorName').textContent=shownName;$('photoCaption').textContent=shownName;$('sideDoctorName').textContent=shownName;document.title='حجز موعد | '+shownName;
 $('clinicLogo').alt='صورة '+shownName;logo(photo);
 const sw=$('doctorProfileSwitch');
 if(sw){const hasSecond=!!(c.doctor2_name||c.doctor2_photo_path);sw.hidden=!hasSecond;sw.textContent=second?'عرض الدكتور الأول':'عرض الدكتور الثاني';sw.setAttribute('aria-label',second?'التبديل إلى بروفايل الدكتور الأول':'التبديل إلى بروفايل الدكتور الثاني');}
}
function applyClinic(ctx){
 const c=ctx.clinic||{},spec=c.specialty||'اختصاصي علاج وجراحة العظام والمفاصل والعمود الفقري والحقن العلاجية';
 $('clinicName').textContent=c.name||'العيادة التخصصية';$('specialty').textContent=spec;$('factSpecialty').textContent=spec;$('sideSpecialty').textContent=spec;
 renderDoctorProfile();
 if(c.tagline){$('doctorCredential').querySelector('span').textContent=c.tagline;}
 if(c.maps_url){$('mapsHeroBtn').href=c.maps_url;$('mapsHeroBtn').hidden=false;}
 if(c.phone){$('phoneHeroBtn').href='tel:'+String(c.phone).replace(/\s+/g,'');$('phoneHeroBtn').hidden=false;$('sidePhone').textContent=c.phone;}
 $('sideAddress').textContent=c.address||'يرجى مراجعة موقع العيادة';hours(ctx.booking&&ctx.booking.hours||[]);
}
function hours(list){$('hoursList').innerHTML=!list.length?'<p class="no-articles">لم يتم تحديد أوقات الدوام للعرض.</p>':list.map(h=>'<div class="hours-row"><span>'+days[Number(h.weekday)]+'</span><strong>'+time(h.start_time)+' – '+time(h.end_time)+'</strong></div>').join('');}
async function loadContent(){
 try{const r=await fetch(contentApi(),{cache:'no-store'});if(!r.ok)return;const data=await r.json();S.content=data.content||{};S.articles=Array.isArray(data.articles)?data.articles:[];updateAvailabilityTicker(S.remainingCapacity);articles();
 const c=S.ctx&&S.ctx.clinic||{},lines=String(S.content.professional_bio||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const rest=lines.filter(line=>![c.doctor_name,c.tagline,c.specialty].filter(Boolean).some(v=>line===String(v).trim())).join('\n');
 if(rest){$('professionalBio').textContent=rest;$('professionalBio').hidden=false;}
 }catch(e){}
}
let tickerResizeObserver=null,tickerBuildQueued=false;
function renderTicker(messages){
 const ticker=document.querySelector('.booking-news-ticker');
 if(!ticker)return;
 const track=ticker.querySelector('.ticker-track'),content=ticker.querySelector('.ticker-content');
 if(!track||!content)return;
 // Keep the ticker's physical layout LTR regardless of the page language.
 ticker.style.direction='ltr';
 track.setAttribute('dir','ltr');
 track.style.direction='ltr';
 content.setAttribute('dir','ltr');
 content.style.direction='ltr';
 const fallback=[
  'سارع بحجز موعدك مع البروفيسور رمضاني',
  'اختر الوقت المناسب لك وأرسل طلب الحجز بسهولة',
  'سيتم تثبيت الموعد بعد مراجعة السكرتير/ة',
  'اهتمامك بصحتك يبدأ بخطوة'
 ];
 const source=(Array.isArray(messages)?messages:[])
  .map(value=>String(value??'').trim()).filter(Boolean).slice(0,20);
 const lines=source.length?source:fallback;
 ticker.hidden=!lines.length;
 if(!lines.length)return;
 const build=()=>{
  if(!track.isConnected||!content.isConnected)return;
  content.style.animation='none';
  content.replaceChildren();
  const group=document.createElement('div');
  group.className='ticker-group';
  group.setAttribute('dir','ltr');
  group.style.direction='ltr';
  const appendMessages=target=>{
   for(const value of lines){
    const phrase=document.createElement('span');
    phrase.className='ticker-message';
    phrase.setAttribute('dir','rtl');
    phrase.textContent=value;
    target.appendChild(phrase);
    const separator=document.createElement('b');
    separator.className='ticker-separator';
    separator.setAttribute('aria-hidden','true');
    separator.textContent='✦';
    target.appendChild(separator);
   }
  };
  appendMessages(group);
  content.appendChild(group);
  // Wait for i18n's MutationObserver to translate newly-added ticker text.
  requestAnimationFrame(()=>{
   const base=Math.max(1,group.getBoundingClientRect().width);
   const copies=Math.max(2,Math.ceil(track.clientWidth/base)+1);
   for(let n=1;n<copies;n++)appendMessages(group);
   // Translations and font layout settle before the exact duplicate is made.
   requestAnimationFrame(()=>{
    if(!track.isConnected||!content.isConnected)return;
    const clone=group.cloneNode(true);
    clone.setAttribute('aria-hidden','true');
    content.appendChild(clone);
    const distance=Math.max(1,group.getBoundingClientRect().width);
    const duration=Math.max(16,distance/48);
    content.style.setProperty('--ticker-duration',duration+'s');
    // -50% is exactly one of the two identical groups, independent of RTL.
    void content.offsetWidth;
    content.style.animation='medicaTicker var(--ticker-duration) linear infinite';
   });
  });
 };
 const queueBuild=()=>{
  if(tickerBuildQueued)return;
  tickerBuildQueued=true;
  const run=()=>{tickerBuildQueued=false;build();};
  if(document.fonts&&document.fonts.ready){
   document.fonts.ready.then(()=>requestAnimationFrame(run));
  }else requestAnimationFrame(run);
 };
 queueBuild();
 if(!tickerResizeObserver&&'ResizeObserver' in window){
  tickerResizeObserver=new ResizeObserver(queueBuild);
  tickerResizeObserver.observe(track);
 }else if(!tickerResizeObserver){
  window.addEventListener('resize',queueBuild,{passive:true});
  tickerResizeObserver=true;
 }
}
window.addEventListener('medica:languagechange',function(){
 updateAvailabilityTicker(S.remainingCapacity);
});
function articles(){
 const box=$('articleList');if(!box)return;$('articlesSection').hidden=false;
 if(!S.articles.length){box.innerHTML='<div class="no-articles">لا توجد مقالات منشورة حالياً. تابع صفحة العيادة للاطلاع على الإرشادات الطبية الجديدة.</div>';return;}
 box.innerHTML=S.articles.map((a,i)=>'<button type="button" class="article-link" data-article="'+i+'"><span><small>مقال طبي · '+String(i+1).padStart(2,'0')+'</small><strong>'+esc(a.title)+'</strong></span><svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>').join('');
 box.querySelectorAll('[data-article]').forEach(b=>b.addEventListener('click',()=>{const a=S.articles[Number(b.dataset.article)];$('articleDialogTitle').textContent=a.title||'';$('articleDialogBody').textContent=a.body||'';$('articleDialog').showModal();}));
}
function openDays(){return new Set((S.ctx.booking&&S.ctx.booking.open_weekdays||[]).map(Number));}
function setupCalendar(){
 const today=new Date();today.setHours(12,0,0,0);const max=new Date(today);max.setDate(max.getDate()+Math.min(60,Math.max(1,Number(S.ctx.booking.window_days||30))));S.min=today;S.max=max;
 let cur=new Date(today.getFullYear(),today.getMonth(),1,12),end=new Date(max.getFullYear(),max.getMonth(),1,12);S.months=[];while(cur<=end){S.months.push(mkey(cur));cur.setMonth(cur.getMonth()+1);}S.month=S.months[0];S.dayAvailability={};renderCalendar();refreshCalendarAvailability();
}
function dateList(k){const [y,m]=k.split('-').map(Number),open=openDays(),out=[],last=new Date(y,m,0,12).getDate();for(let d=1;d<=last;d++){const dt=new Date(y,m-1,d,12);if(dt>=S.min&&dt<=S.max&&open.has(dt.getDay()))out.push(key(dt));}return out;}
function renderCalendar(){
 const candidates=dateList(S.month),available=candidates.filter(k=>S.dayAvailability[k]===true);
 $('monthTitle').textContent=monthName(S.month);
 const i=S.months.indexOf(S.month);$('prevMonth').disabled=i<=0;$('nextMonth').disabled=i===S.months.length-1;
 if(!candidates.length){$('calendarGrid').innerHTML='<div class="time-empty">لا توجد أيام دوام ضمن فترة الحجز الحالية.</div>';return;}
 if(!available.length){
  const pending=candidates.some(k=>S.dayAvailability[k]===undefined),failed=candidates.some(k=>S.dayAvailability[k]===null);
  $('calendarGrid').innerHTML='<div class="time-empty">'+(pending?'جارٍ التحقق من الأيام والمواعيد المتاحة...':failed?'تعذر التحقق من التوفر. <button id="retryAvailableDays" type="button" class="dialog-secondary">إعادة المحاولة</button>':'لا توجد أيام متاحة للحجز في هذا الشهر.')+'</div>';
  $('retryAvailableDays')?.addEventListener('click',()=>{candidates.forEach(k=>{if(S.dayAvailability[k]===null)delete S.dayAvailability[k]});refreshCalendarAvailability()});return;
 }
 $('calendarGrid').innerHTML=available.map(k=>{const dt=parse(k),sel=k===S.date;return '<button type="button" class="calendar-day available'+(sel?' selected':'')+'" data-date="'+k+'"><strong>'+dt.getDate()+'</strong><small>'+shortDays[dt.getDay()]+'</small></button>';}).join('');
 $('calendarGrid').querySelectorAll('[data-date]').forEach(b=>b.addEventListener('click',()=>selectDate(b.dataset.date)));
}
async function refreshCalendarAvailability(){
 const candidates=dateList(S.month),todo=candidates.filter(k=>S.dayAvailability[k]===undefined||S.dayAvailability[k]===null);
 renderCalendar();let cursor=0;
 const workers=Array.from({length:Math.min(4,todo.length)},async()=>{
  while(cursor<todo.length){
   const k=todo[cursor++];
   try{
    const r=await fetch(api()+'?api=slots&date='+encodeURIComponent(k),{cache:'no-store'}),d=await r.json();
    if(!r.ok)throw new Error(d.error||'تعذر تحميل الأوقات');
    const slots=Array.isArray(d.slots)?d.slots:(d.all_slots||[]).filter(x=>x.status==='available').map(x=>x.time);
    const allSlots=Array.isArray(d.all_slots)?d.all_slots:[];
    S.dayAvailability[k]=allSlots.length>0||slots.length>0;
   }catch(e){S.dayAvailability[k]=null;}
  }
 });
 await Promise.all(workers);renderCalendar();
 if(!S.date||S.dayAvailability[S.date]!==true){
  const first=dateList(S.month).find(k=>S.dayAvailability[k]===true);
  if(first)selectDate(first,true);
  else if(S.date){S.date='';S.time='';$('selectedDateText').textContent='لا يوجد يوم متاح حالياً';$('slotsWrap').innerHTML='<p class="time-empty">لا توجد أوقات متاحة في هذا الشهر. جرّب الشهر التالي.</p>';$('availabilityIndicator').hidden=true;validate();}
 }
}
function progress(){
 const ok=validName()&&validPhone()&&validAge()&&validGender(),steps=document.querySelectorAll('.progress-step'),has=S.date&&S.time;
 steps[0].className='progress-step'+(has?' done':' active');steps[1].className='progress-step'+(has?(ok?' done':' active'):'');steps[2].className='progress-step'+(has&&ok?' active':'');
}
function updateAvailabilityTicker(count){
 const ticker=document.querySelector('.booking-news-ticker');
 if(!ticker)return;
 const available=Math.max(0,Number(count)||0);
 if(available===0){
  ticker.hidden=true;
  return;
 }
 ticker.hidden=false;
 const messages=available===1
  ?['📣 حجز واحد فقط متاح. سارع بالحجز!']
  :available===2
   ?['📣 توفّر حجزين بسبب التأجيل. احجز الآن!']
   :S.content.ticker_messages;
 renderTicker(messages);
}
function availability(count){
 const cfg=S.ctx.booking||{},last=Math.max(1,Number(cfg.availability_last_threshold||1)),low=Math.max(last,Number(cfg.availability_low_threshold||3)),tone=count===0?'full':count===1?'last':count<=low?'low':'good',label=count===0?'اكتمل الحجز':count===1?'مواعيد محدودة متبقية':count<=low?'مواعيد محدودة متبقية':'المواعيد متاحة';
 const e=$('availabilityIndicator');e.className='availability-indicator '+tone;e.querySelector('span').textContent=label+(count===0?'':' · المتبقي '+count+' مقعد');e.hidden=false;
 const top=$('topAvailability');top.className='top-status '+tone;top.innerHTML='<i></i>'+label+(count===0?'':' · '+count+' مقعد متبقٍ');
 updateAvailabilityTicker(count);
}
function selectDate(k,load=true){S.date=k;S.time='';S.items=[];S.slots=[];$('selectedDateText').textContent=date(k);renderCalendar();$('slotsWrap').innerHTML='<p class="time-empty">جارٍ تحميل الأوقات المتاحة...</p>';$('availabilityIndicator').hidden=true;validate();if(load!==false)getSlots();}
async function getSlots(){
 if(!S.date)return;
 const requestedDate=S.date,requestId=++S.slotRequest;
 try{
  const r=await fetch(api()+'?api=slots&date='+encodeURIComponent(requestedDate),{cache:'no-store'}),d=await r.json();
  if(requestId!==S.slotRequest||S.date!==requestedDate)return;
  if(!r.ok)throw new Error(d.error||'تعذر تحميل الأوقات');
  S.items=(d.all_slots||[]).map(x=>({time:String(x.time||'').slice(0,5),status:['booked','pending','blocked'].includes(x.status)?x.status:'available'})).filter(x=>/^\d{2}:\d{2}$/.test(x.time));
  if(!S.items.length)S.items=(d.slots||[]).map(t=>({time:String(t).slice(0,5),status:'available'}));
  S.slots=S.items.filter(x=>x.status==='available').map(x=>x.time);
  // The visible remaining count is the number of slots currently released to visitors.
  S.remainingCapacity=S.slots.length;
  if(S.time&&!S.slots.includes(S.time))S.time='';
  S.dayAvailability[S.date]=S.remainingCapacity>0||S.items.some(x=>x.status==='pending');
  renderCalendar();availability(S.remainingCapacity);renderTimes();validate();
 }catch(e){
  if(requestId!==S.slotRequest||S.date!==requestedDate)return;
  S.items=[];S.slots=[];S.remainingCapacity=0;S.dayAvailability[S.date]=null;
  $('slotsWrap').innerHTML='<p class="time-empty">'+esc(e.message||'تعذر تحميل الأوقات')+'</p>';
  $('availabilityIndicator').hidden=true;$('topAvailability').className='top-status';
  $('topAvailability').innerHTML='<i></i> تعذر تحديث التوفر';renderCalendar();validate();
 }
}
function renderTimes(){
 if(!S.items.length){$('slotsWrap').innerHTML='<p class="time-empty">لا توجد أوقات ضمن دوام هذا اليوم.</p>';return;}
 const groups=[{name:'الفترة الصباحية',items:S.items.filter(x=>+x.time.slice(0,2)<12)},{name:'فترة الظهيرة',items:S.items.filter(x=>+x.time.slice(0,2)>=12&&+x.time.slice(0,2)<17)},{name:'الفترة المسائية',items:S.items.filter(x=>+x.time.slice(0,2)>=17)}].filter(g=>g.items.length);
 const slotButton=x=>{
  if(x.status==='pending')return '<button type="button" class="time-option time-unavailable pending" disabled aria-disabled="true"><span>'+time(x.time)+'</span><small class="slot-state">قيد مراجعة السكرتير</small></button>';
  if(x.status==='booked')return '<button type="button" class="time-option time-unavailable booked" disabled aria-disabled="true"><span>'+time(x.time)+'</span><small class="slot-state">محجوز</small></button>';
  if(x.status==='blocked')return '<button type="button" class="time-option time-unavailable booked" disabled aria-disabled="true"><span>'+time(x.time)+'</span><small class="slot-state">محجوز</small></button>';
  return '<button type="button" class="time-option available'+(S.time===x.time?' selected':'')+'" data-time="'+x.time+'"><span>'+time(x.time)+'</span><small class="slot-state">متاح</small></button>';
 };
 const fullNote=S.remainingCapacity===0?'<p class="time-empty">لا توجد أوقات مفتوحة حالياً. تُفتح الأوقات التالية تلقائياً بعد تأكيد السكرتير للحجوزات.</p>':'';
 $('slotsWrap').innerHTML='<div class="time-groups">'+groups.map(g=>'<section><div class="time-group-title">'+g.name+'</div><div class="time-options">'+g.items.map(slotButton).join('')+'</div></section>').join('')+'</div>'+fullNote;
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
 validate();if($('reviewBtn').disabled){msg('notice','أكمل اختيار الموعد وبيانات المريض أولاً.','bad');return;}
 const c=S.content;$('reviewPatient').textContent=$('name').value.trim();$('reviewPhone').textContent=$('phone').value.trim();$('reviewDate').textContent=date(S.date);$('reviewTime').textContent=time(S.time);
 $('paymentMethod').textContent=c.payment_method||'بطاقة ماستر كارد';$('paymentAccount').textContent=c.payment_account||'بيانات الاستلام غير متوفرة';$('paymentAccountName').textContent=c.payment_account_name||'—';
 $('paymentInstructions').textContent=c.payment_instructions||'يرجى تسديد مبلغ الحجز عبر بطاقة ماستر كارد إلى رقم الاستلام الموضح أعلاه، ثم إرسال صورة الإيصال عبر واتساب.';
 $('bookingPolicy').textContent=c.booking_instructions||'لا يمكن إلغاء الحجز بعد تثبيته. مدة الانتظار المتوقعة من ١٠ إلى ٦٠ دقيقة، بحسب سير المعاينات.';
 const icon=$('paymentIcon');icon.className='payment-icon'+(S.content.payment_icon_url?' custom-payment-icon':' mastercard-mark');icon.setAttribute('aria-label','أيقونة وسيلة الدفع');icon.innerHTML=S.content.payment_icon_url?'<img src="'+esc(S.content.payment_icon_url)+'" alt="أيقونة وسيلة الدفع">':'<span></span><i></i>';
 $('paymentDone').checked=false;$('confirmBookingBtn').disabled=true;msg('confirmNotice','','');$('reviewDialog').showModal();
}
function waMessage(id){
 const c=S.ctx.clinic||{},gender=$('gender').value==='male'?'ذكر':'أنثى';
 const shortRef=String(id||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,8).toUpperCase();
 return ['السلام عليكم، أؤكد طلب الحجز لدى '+(c.doctor_name||'البروفيسور رمضاني'),'رقم الطلب: '+(shortRef||'تم التسجيل'),'اسم المريض: '+$('name').value.trim(),'رقم الهاتف: '+$('phone').value.trim(),'العمر: '+$('age').value,'الجنس: '+gender,'اليوم: '+date(S.date),'الوقت: '+time(S.time),$('note').value.trim()?'ملاحظة: '+$('note').value.trim():'','طريقة الدفع: بطاقة ماستر كارد','تم التحويل، وسأرفق صورة تأكيد التحويل (سكرين شوت) في هذه المحادثة.','يرجى تأكيد استلام الحجز من السكرتيرة.'].filter(Boolean).join('\n');
}
async function confirm(){
 if(S.busy)return;if(!$('paymentDone').checked){msg('confirmNotice','أكمل التحويل عبر بطاقة ماستر كارد وفعّل مربع التأكيد قبل إرسال الطلب.','bad');return;}
 S.busy=true;$('confirmBookingBtn').disabled=true;$('confirmBookingBtn').textContent='جارٍ إرسال طلب الحجز...';
 try{
  const userNote=$('note').value.trim(),note=('تأكيد الدفع: المراجع أكد إتمام التحويل عبر بطاقة ماستر كارد، وصورة الإيصال مطلوبة عبر واتساب.'+(userNote?' | ملاحظة المريض: '+userNote:'')).slice(0,500);
  const body={date:S.date,time:S.time,name:$('name').value.trim(),phone:$('phone').value.trim(),age:Number($('age').value),gender:$('gender').value,note,website:$('website').value};
  const r=await fetch(api(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),result=await r.json();if(!r.ok)throw new Error(result.error||'تعذر إرسال طلب الحجز');
  S.requestId=String(result.request_id||'');
  $('successSummary').innerHTML='<div><span>الموعد</span><strong>'+esc(date(S.date))+' · '+esc(time(S.time))+'</strong></div><div style="margin-top:7px"><span>رقم الطلب</span> <b class="booking-ref">'+esc(S.requestId.slice(0,8)||'تم التسجيل')+'</b></div><div style="margin-top:8px">الحالة: <strong>بانتظار مراجعة السكرتيرة</strong></div>';
  const wa=String(S.ctx.clinic.whatsapp_number||'').replace(/\D/g,'');if(wa){$('successWhatsApp').href='https://wa.me/'+wa+'?text='+encodeURIComponent(waMessage(S.requestId));$('successWhatsApp').hidden=false;}else $('successWhatsApp').hidden=true;
  $('reviewDialog').close();$('successDialog').showModal();
 }catch(e){msg('confirmNotice',e.message||'تعذر إرسال الطلب.','bad');}
 finally{S.busy=false;$('confirmBookingBtn').textContent='تأكيد الحجز وإرساله للعيادة';$('confirmBookingBtn').disabled=!$('paymentDone').checked;}
}

function startMedicaBookingTour(){
 const key='medica-booking-tour-v1:'+slug;
 try{if(localStorage.getItem(key)==='done')return;}catch(e){}
 const steps=[
  {target:'.calendar-head',title:'١. اختر يوم الزيارة',body:'اختَر يوماً من التقويم. الأيام الظاهرة هي أيام استقبال العيادة فقط، وتكدر تنتقل بين الأشهر من الأسهم.'},
  {target:'#slotsWrap',title:'٢. اختَر وقت الحضور',body:'الأوقات المتاحة تگدر تختارها. الوقت المكتوب عليه «قيد مراجعة السكرتير» محجوز مؤقتاً، و«محجوز» يعني تم تأكيده. هذي الأوقات ما تگدر تختارها.'},
  {target:'.patient-grid',title:'٣. أدخل معلومات المريض',body:'اكتب الاسم ورقم الهاتف والعمر والجنس. الملاحظة اختيارية، وتساعد العيادة تعرف أي تفاصيل إضافية.'},
  {target:'#reviewBtn',title:'٤. راجع وأرسل الطلب',body:'بعد المتابعة راجع الموعد وتعليمات الدفع. إرسال الطلب ما يعني تأكيد الموعد نهائياً؛ يبقى بانتظار موافقة السكرتيرة. وبعدها أرسل إيصال التحويل عبر واتساب.'}
 ];
 const backdrop=document.createElement('div');
 backdrop.className='medica-tour-backdrop';
 backdrop.id='medicaBookingTourBackdrop';
 const card=document.createElement('section');
 card.className='medica-tour-card';
 card.id='medicaBookingTour';
 card.setAttribute('role','dialog');
 card.setAttribute('aria-modal','true');
 card.setAttribute('aria-labelledby','medicaTourTitle');
 card.innerHTML='<div class="medica-tour-top"><span id="medicaTourCount"></span><button type="button" id="medicaTourClose" aria-label="تخطي الجولة">×</button></div><h3 id="medicaTourTitle"></h3><p id="medicaTourBody"></p><div class="medica-tour-progress" id="medicaTourProgress"></div><div class="medica-tour-actions"><button type="button" id="medicaTourSkip">تخطي الجولة</button><div><button type="button" id="medicaTourPrev">السابق</button><button type="button" id="medicaTourNext" class="primary">التالي</button></div></div>';
 document.body.append(backdrop,card);
 let index=0,current=null;
 const count=card.querySelector('#medicaTourCount');
 const title=card.querySelector('#medicaTourTitle');
 const body=card.querySelector('#medicaTourBody');
 const progress=card.querySelector('#medicaTourProgress');
 const prev=card.querySelector('#medicaTourPrev');
 const next=card.querySelector('#medicaTourNext');
 function finish(){
  if(current)current.classList.remove('medica-tour-focus');
  try{localStorage.setItem(key,'done');}catch(e){}
  backdrop.remove();
  card.remove();
 }
 function showStep(){
  if(current)current.classList.remove('medica-tour-focus');
  const step=steps[index];
  current=document.querySelector(step.target);
  count.textContent='دليل الحجز · '+(index+1)+' من '+steps.length;
  title.textContent=step.title;
  body.textContent=step.body;
  progress.innerHTML=steps.map((x,i)=>'<span class="'+(i===index?'active':i<index?'done':'')+'"></span>').join('');
  prev.disabled=index===0;
  prev.style.visibility=index===0?'hidden':'visible';
  next.textContent=index===steps.length-1?'فهمت، ابدأ الحجز':'التالي';
  if(current){
   current.classList.add('medica-tour-focus');
   current.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
  }
 }
 card.querySelector('#medicaTourClose').addEventListener('click',finish);
 card.querySelector('#medicaTourSkip').addEventListener('click',finish);
 prev.addEventListener('click',()=>{if(index>0){index--;showStep();}});
 next.addEventListener('click',()=>{if(index<steps.length-1){index++;showStep();}else finish();});
 showStep();
}
async function init(){
 if(!slug){$('page').innerHTML='<p>رابط الحجز غير مكتمل.</p>';return;}
 try{const [r]=await Promise.all([fetch(api()+'?api=context',{cache:'no-store'}),loadContent()]);const ctx=await r.json();if(!r.ok)throw new Error(ctx.error||'صفحة الحجز غير متاحة');
 S.ctx=ctx;applyClinic(ctx);await loadContent();setupCalendar();
 setTimeout(startMedicaBookingTour,650);
 }catch(e){$('page').innerHTML='<p style="padding:60px;text-align:center;color:#a43c48">تعذر فتح صفحة الحجز: '+esc(e.message)+'</p>';}
}
$('prevMonth').addEventListener('click',()=>{const i=S.months.indexOf(S.month);if(i>0){S.month=S.months[i-1];S.date='';S.time='';$('selectedDateText').textContent='اختر يوماً متاحاً';$('slotsWrap').innerHTML='<p class="time-empty">اختر يوماً متاحاً لعرض الأوقات.</p>';renderCalendar();refreshCalendarAvailability();validate();}});
$('nextMonth').addEventListener('click',()=>{const i=S.months.indexOf(S.month);if(i>=0&&i<S.months.length-1){S.month=S.months[i+1];S.date='';S.time='';$('selectedDateText').textContent='اختر يوماً متاحاً';$('slotsWrap').innerHTML='<p class="time-empty">اختر يوماً متاحاً لعرض الأوقات.</p>';renderCalendar();refreshCalendarAvailability();validate();}});
$('bookingForm').addEventListener('submit',e=>{e.preventDefault();openReview();});
['name','phone','age'].forEach(id=>$(id).addEventListener('input',validate));$('gender').addEventListener('change',validate);
$('paymentDone').addEventListener('change',()=>{$('confirmBookingBtn').disabled=!$('paymentDone').checked||S.busy;msg('confirmNotice','','');});
$('confirmBookingBtn').addEventListener('click',confirm);
$('copyPaymentAccount').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('paymentAccount').textContent.trim());$('copyPaymentAccount').textContent='تم النسخ';setTimeout(()=>$('copyPaymentAccount').textContent='نسخ الرقم',1600);}catch(e){msg('confirmNotice','تعذر النسخ تلقائياً، اضغط مطولاً على الرقم لنسخه.','bad');}});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>$(b.dataset.close).close()));
['reviewDialog','successDialog','articleDialog'].forEach(id=>$(id).addEventListener('click',e=>{if(e.target===$(id))$(id).close();}));
$('newBookingBtn').addEventListener('click',()=>$('successDialog').close());
$('doctorProfileSwitch')?.addEventListener('click',()=>{activeDoctorProfile=activeDoctorProfile===1?2:1;renderDoctorProfile();});
setInterval(()=>{if(document.visibilityState==='visible'&&S.date&&!S.busy)getSlots();},12000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.date&&!S.busy)getSlots();});
init();
})();