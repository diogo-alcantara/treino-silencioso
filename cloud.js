import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDocs, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("COLE_") && firebaseConfig.projectId && firebaseConfig.projectId !== "SEU-PROJETO";
let auth=null, db=null, user=null, workouts=[], viewDate=new Date();

function status(message){$("authStatus").textContent=message}
function localDate(d=new Date()){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0");return y+"-"+m+"-"+day}
function parseDate(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
function dateDiff(a,b){return Math.round((parseDate(b)-parseDate(a))/86400000)}
function calcStreak(dates){const set=new Set(dates);if(!dates.length)return {current:0,best:0};const today=localDate(),last=[...dates].sort().at(-1);let current=0;if(last===today||dateDiff(last,today)===1){let cursor=last;while(set.has(cursor)){current++;const d=parseDate(cursor);d.setDate(d.getDate()-1);cursor=localDate(d)}}let best=0;for(const date of [...set].sort()){const prev=parseDate(date);prev.setDate(prev.getDate()-1);if(!set.has(localDate(prev))){let n=0,cursor=date;while(set.has(cursor)){n++;const d=parseDate(cursor);d.setDate(d.getDate()+1);cursor=localDate(d)}best=Math.max(best,n)}}return {current,best}}
function renderCalendar(){
  const year=viewDate.getFullYear(),month=viewDate.getMonth(),first=new Date(year,month,1).getDay(),count=new Date(year,month+1,0).getDate(),trained=new Set(workouts.map(w=>w.date));
  $("calendarTitle").textContent=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(viewDate);
  const root=$("workoutCalendar");root.innerHTML="";
  ["D","S","T","Q","Q","S","S"].forEach(d=>{const e=document.createElement("div");e.className="calendar-weekday";e.textContent=d;root.append(e)});
  for(let i=0;i<first;i++){const e=document.createElement("div");root.append(e)}
  for(let day=1;day<=count;day++){const date=localDate(new Date(year,month,day)),e=document.createElement("div");e.className="calendar-day"+(trained.has(date)?" trained":"")+(date===localDate()?" today":"");e.textContent=day;if(trained.has(date))e.title="Treino concluído";root.append(e)}
  $("calendarHint").textContent=workouts.filter(w=>w.date.startsWith(year+"-"+String(month+1).padStart(2,"0"))).length+" treino(s) concluído(s) neste mês.";
}
function renderStats(){const dates=workouts.map(w=>w.date),streak=calcStreak(dates);$("currentStreak").textContent=streak.current+" dias";$("bestStreak").textContent=streak.best+" dias";$("totalWorkouts").textContent=workouts.length;renderCalendar()}
async function refresh(){
  if(!user)return;
  const snap=await getDocs(query(collection(db,"users",user.uid,"workouts"),orderBy("date","desc")));
  workouts=snap.docs.map(d=>d.data()).filter(w=>w.date);renderStats();
}
async function saveWorkout(date,extra={}){
  if(!user){status("Treino concluído. Entre com Google para salvar e sincronizar seu histórico.");return}
  try{
    const ref=doc(db,"users",user.uid,"workouts",date);
    const existing=workouts.find(w=>w.date===date);
    await setDoc(ref,{date,completed:true,intensifierCompleted:extra.intensifierCompleted??existing?.intensifierCompleted??false,updatedAt:serverTimestamp(),createdAt:existing?.createdAt||serverTimestamp()},{merge:true});
    await refresh();status("Treino salvo e sincronizado na sua conta Google.");
  }catch(e){console.error(e);status("Não foi possível salvar o treino. Verifique as regras do Firestore e sua conexão.")}
}
$("googleLogin").addEventListener("click",async()=>{
  if(!auth)return;
  try{await signInWithPopup(auth,new GoogleAuthProvider())}
  catch(e){if(e.code==="auth/popup-blocked"||e.code==="auth/popup-closed-by-user")await signInWithRedirect(auth,new GoogleAuthProvider());else status("Falha no login Google: "+e.message)}
});
$("googleLogout").addEventListener("click",()=>signOut(auth));
$("prevMonth").addEventListener("click",()=>{viewDate=new Date(viewDate.getFullYear(),viewDate.getMonth()-1,1);renderCalendar()});
$("nextMonth").addEventListener("click",()=>{viewDate=new Date(viewDate.getFullYear(),viewDate.getMonth()+1,1);renderCalendar()});
window.addEventListener("training-completed",e=>saveWorkout(e.detail.date,{intensifierCompleted:false}));
window.addEventListener("intensifier-completed",()=>saveWorkout(localDate(),{intensifierCompleted:true}));

if(!configured){
  status("Login ainda não configurado. O Firebase precisa ser criado e conectado para ativar a sincronização.");
  $("googleLogin").disabled=true;$("googleLogin").textContent="Login aguardando configuração";
  $("calendarHint").textContent="O calendário será preenchido após conectar o Firebase.";
}else{
  const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  getRedirectResult(auth).catch(e=>status("Não foi possível concluir o login: "+e.message));
  onAuthStateChanged(auth,async u=>{
    user=u;$("googleLogin").hidden=!!u;$("googleLogout").hidden=!u;
    $("profileInfo").textContent=u?"Conectado como "+(u.displayName||u.email):"";
    if(u){status("Conta Google conectada. Carregando histórico…");try{await refresh();status("Histórico sincronizado.")}catch(e){status("Erro ao carregar histórico. Verifique as regras do Firestore.");console.error(e)}}
    else{workouts=[];renderStats();status("Entre com sua Conta Google para sincronizar seus treinos.")}
  });
}
renderStats();