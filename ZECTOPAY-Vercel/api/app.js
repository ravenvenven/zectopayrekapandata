import {randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {createHash} from 'node:crypto'
const E=process.env
const cloud=!!E.SUPABASE_URL,wa=E.WA_ENABLED==='yes'
function validate(){
 check(cloud&&E.SUPABASE_SECRET_KEY&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(E.SUPABASE_URL),'Cek konfigurasi Supabase di Vercel.',503)
 if(wa)check(['WA_PHONE_ID','WA_TOKEN','WA_TEMPLATE','WA_VERSION','CRON_SECRET'].every(k=>E[k]),'Lengkapi konfigurasi WhatsApp.',503)
}
const token=()=>randomBytes(24).toString('hex')
const hash=async(p,salt=token())=>({salt,digest:(await promisify(scrypt)(p,salt,64)).toString('hex')})
const now=()=>new Date(Date.now()+25200000).toISOString().slice(0,10)
const check=(ok,msg='Data tidak valid',code=400)=>{if(!ok)throw Object.assign(Error(msg),{codeHTTP:code})}
async function remote(method='GET',body,where=''){
 const res=await fetch(E.SUPABASE_URL+'/rest/v1/zecto_store'+where,{method,headers:{apikey:E.SUPABASE_SECRET_KEY,'Content-Type':'application/json',Prefer:'return=representation'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error('Periksa tabel dan kunci Supabase')
 return res.json()
}
async function read(){
 let db=(await remote('GET',null,'?id=eq.1'))[0]
 if(!db){
 const pass=E.ADMIN_PASSWORD
 check(pass&&pass.length>=16&&pass.length<=256,'Atur ADMIN_PASSWORD 16–256 karakter untuk inisialisasi.',503)
 db={id:1,rev:1,payload:{users:[{name:'admin',active:true,...await hash(pass)}],rows:[],log:{}}}
 await remote('POST',db)
 }
 return db
}
async function write(db){
 const rev=db.rev++
 const result=await remote('PATCH',db,'?id=eq.1&rev=eq.'+rev)
 check(result.length===1,'Data berubah. Muat ulang.',409)
}
const digest=s=>createHash('sha256').update(s||'').digest('hex')
const serial=fn=>fn()
function date(d){return typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&d<'9999-01-01'&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)}
function clean(r,users){
 const {account,customer,device,start,end,phone='',owner='admin',consent=false}=r
 check([account,customer,device].every(v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/[\x00-\x1f]/.test(v))&&date(start)&&start<=now()&&date(end)&&end>=start&&users.some(u=>u.name===owner),'Periksa data, tanggal, dan pemilik akun.')
 check(typeof phone==='string'&&(!phone||/^[1-9]\d{7,14}$/.test(phone))&&typeof consent==='boolean'&&(!consent||phone),'Nomor WhatsApp belum valid.')
 return {account,customer,device,start,end,phone,owner,consent}
}
function history(r,before,by){
 if(before!==r.end)r.history.unshift({before,after:r.end,by,at:new Date().toISOString()})
}
async function action(op,b,sid,res){
 const db=await read(),{users,rows,log}=db.payload
 const sessions=new Map((db.payload.sessions||[]).filter(([,s])=>s.until>Date.now()))
 const tries=new Map((db.payload.tries||[]).filter(([,s])=>s.until>Date.now()))
 const commit=async()=>{db.payload.sessions=[...sessions];db.payload.tries=[...tries];await write(db)}
 const cookie=(v,seconds)=>res.setHeader('Set-Cookie','__Host-zt='+v+'; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age='+seconds)
 sid=digest(sid)
 if(op==='logout'){cookie('',0);if(sessions.delete(sid))await commit();return {}}
 if(op==='login'){
 const name=String(b.name).toLowerCase(),u=users.find(u=>u.name===name)
 const t=tries.get(u?name:'*')||{n:0,until:Date.now()+300000}
 check(t.n<8||t.until<Date.now(),'Tunggu 5 menit sebelum mencoba lagi.',429)
 check(typeof b.pass==='string'&&b.pass.length<=256)
 const test=await hash(b.pass,u?.salt)
 if(!u?.active||!timingSafeEqual(Buffer.from(test.digest),Buffer.from(u.digest))){
 tries.set(u?name:'*',{n:t.until<Date.now()?1:t.n+1,until:Date.now()+300000});await commit();check(false,'Login gagal.',401)}
 tries.delete(name);sessions.delete(sid);const raw=token();sid=digest(raw);sessions.set(sid,{name,until:Date.now()+28800000});await commit();cookie(raw,28800)
 }
 const session=sessions.get(sid),me=users.find(u=>u.name===session?.name)
 check(me?.active&&session.until>Date.now(),'Silakan masuk kembali.',401)
 const admin=me.name==='admin',allowed=r=>admin||r.owner===me.name
 if(!['login','list'].includes(op)){
 check(b.rev===(db.payload.dataRev||0),'Ada perubahan baru. Muat ulang sebelum menyimpan.',409)
 if(['restore','create','toggle','import'].includes(op))check(admin,'Khusus admin',403)
 if(op==='create'||op==='password'){
 check(typeof b.pass==='string'&&b.pass.length>=12&&b.pass.length<=256,'Gunakan 12–256 karakter.')
 if(op==='create'){
 check(typeof b.name==='string'&&/^[a-z0-9_.-]{3,32}$/.test(b.name)&&!users.some(u=>u.name===b.name),'Username tidak valid atau sudah dipakai.')
 users.push({name:b.name,active:true,...await hash(b.pass)})
 }else{
 check(typeof b.old==='string'&&b.old.length<=256&&(await hash(b.old,me.salt)).digest===me.digest,'Sandi lama salah.')
 Object.assign(me,await hash(b.pass))
 for(const [k,s] of sessions)if(s.name===me.name&&k!==sid)sessions.delete(k)
 }
 }else if(op==='toggle'){
 const u=users.find(u=>u.name===b.name&&u.name!=='admin');check(u);u.active=!u.active
 for(const [k,s] of sessions)if(s.name===u.name)sessions.delete(k)
 }else if(op==='import'){
 check(Array.isArray(b.items)&&b.items.length)
 const key=r=>JSON.stringify([r.account,r.customer,r.device,r.start,r.end])
 const seen=new Set(rows.filter(r=>r.owner==='admin').map(key))
 for(const item of b.items){
 const r=clean({...item,owner:'admin',phone:'',consent:false},users)
 if(!seen.has(key(r))){rows.push({...r,id:randomUUID(),history:[]});seen.add(key(r))}
 }
 }else if(op==='restore'){
 check(b.file?.format==='zectopay-2'&&Array.isArray(b.file.rows)&&b.file.rows.length,'Cadangan kosong atau tidak valid.')
 db.payload.rows=b.file.rows.map(r=>{
 check(Array.isArray(r.history)&&r.history.every(h=>date(h.before)&&date(h.after)&&typeof h.by==='string'&&typeof h.at==='string'&&Number.isFinite(Date.parse(h.at))),'Riwayat tidak valid.')
 return {...clean(r,users),id:randomUUID(),consent:false,history:r.history.map(({before,after,at,by})=>({before,after,at,by}))}
 })
 }else if(op==='add'){
 rows.unshift({...clean({...b.row,owner:admin?b.row.owner:me.name},users),history:[],id:randomUUID()})
 }else{
 const r=rows.find(r=>r.id===b.id);check(r&&allowed(r),'Akses ditolak.',403)
 const before=r.end
 if(op==='delete')rows.splice(rows.indexOf(r),1)
 else if(op==='edit'){
 const updated=clean({...b.row,owner:admin?b.row.owner:me.name},users)
 check(r.owner===updated.owner,'Pemilik tidak dapat diubah.')
 Object.assign(r,updated);history(r,before,me.name)
 }else if(op==='renew'){
 r.end=new Date(Date.parse(before<now()?now():before)+30*86400000).toISOString().slice(0,10)
 check(date(r.end));history(r,before,me.name)
 }else check(false)
 }
 check(Buffer.byteLength(JSON.stringify(db.payload.rows,null,2))<3200000,'Kapasitas data pelanggan terlampaui.')
 db.payload.dataRev=(db.payload.dataRev||0)+1;await commit()
 }
 return {rev:db.payload.dataRev||0,me:me.name,users:admin?users.map(({name,active})=>({name,active})):[],rows:db.payload.rows.filter(allowed),cloud,wa,log:admin?Object.values(log).slice(-40).reverse():[]}
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Content-Type','application/json')
 try{
 validate()
 if(req.method==='GET'){
 check(E.CRON_SECRET&&req.headers.authorization==='Bearer '+E.CRON_SECRET,'Ditolak',401)
 if(wa)await remind()
 return res.end(JSON.stringify({enabled:wa}))
 }
 check(req.method==='POST'&&req.headers.origin==='https://'+req.headers.host&&req.headers['content-type']==='application/json','Periksa alamat aplikasi.',403)
 const op=new URL(req.url,'https://localhost').searchParams.get('op')
 const sid=req.headers.cookie?.match(/(?:^|; *)__Host-zt=([a-f0-9]+)/)?.[1]
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body
 const result=await action(op,b,sid,res)
 res.end(JSON.stringify(result))
 }catch(e){res.statusCode=e.codeHTTP||500;res.end(JSON.stringify({error:e.codeHTTP?e.message:'Periksa tabel Supabase, URL proyek dan secret key.'}))}
}
async function remind(){
 const time=new Date(Date.now()+25200000).getUTCHours()
 if(time<9||time>=18)return
 const deadline=Date.now()+235000;for(let i=0;i<30&&Date.now()<deadline;i++){
 const job=await serial(async()=>{
 const db=await read(),{rows,users,log}=db.payload
 for(const r of rows){
 const days=(Date.parse(r.end)-Date.parse(now()))/86400000
 const id=[r.id,r.end,days].join('/')
 if(!r.consent||!r.phone||![0,1,3].includes(days)||log[id]||!users.some(u=>u.name===r.owner&&u.active))continue
 log[id]={customer:r.customer,date:now(),days,status:'Diproses'}
 await write(db);return {r,id}
 }
 })
 if(!job)break
 const {r,id}=job
 let status='Tidak terkonfirmasi'
 try{
 const response=await fetch('https://graph.facebook.com/'+E.WA_VERSION+'/'+E.WA_PHONE_ID+'/messages',{method:'POST',headers:{Authorization:'Bearer '+E.WA_TOKEN,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({messaging_product:'whatsapp',to:r.phone,type:'template',template:{name:E.WA_TEMPLATE,language:{code:E.WA_LANG||'id'},components:[{type:'body',parameters:[r.customer,r.end.split('-').reverse().join('/')].map(text=>({type:'text',text}))}]}})})
 status=response.ok?'Diterima API':'Gagal • HTTP '+response.status
 }catch{}
 await serial(async()=>{const db=await read();db.payload.log[id].status=status;await write(db)})
 }
}
