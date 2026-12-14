import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDocs, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const configured = firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("COLE_") && firebaseConfig.projectId && firebaseConfig.projectId !== "SEU-PROJETO";
let auth=null, db=null, user=null, workouts=[], viewDate=new Date();

function status(message){const el=$("authStatus");if(el)el.textContent=message;console.info("[Treino Silencioso]",message)}
function localDate(d=new Date()){const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0");return y+"-"+m+"-"+day}
function parseDate(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
function dateDiff(a,b){return Math.round((parseDate(b)-parseDate(a))/86400000)}
function calcStreak(dates){const set=new Set(dates);if(!dates.length)return {current:0,best:0};const today=localDate(),last=[...dates].sort().at(-1);let current=0;if(last===today||dateDiff(last,today)===1){let cursor=last;while(set.has(cursor)){current++;const d=parseDate(cursor);d.setDate(d.getDate()-1);cursor=localDate(d)}}let best=0;for(const date of [...set].sort()){const prev=parseDate(date);prev.setDate(prev.getDate()-1);if(!set.has(localDate(prev))){let n=0,cursor=date;while(set.has(cursor)){n++;const d=parseDate(cursor);d.setDate(d.getDate()+1);cursor=localDate(d)}best=Math.max(best,n)}}return {current,best}}
function renderCalendar(){
  const year=viewDate.getFullYear(),month=viewDate.getMonth(),first=new Date(year,month,1).getDay(),count=new Date(year,month+1,0).getDate(),trained=new Set(workouts.map(w=>w.date)),intensified=new Set(workouts.filter(w=>w.intensifierCompleted===true).map(w=>w.date));
  $("calendarTitle").textContent=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(viewDate);
  const root=$("workoutCalendar");root.innerHTML="";
  ["D","S","T","Q","Q","S","S"].forEach(d=>{const e=document.createElement("div");e.className="calendar-weekday";e.textContent=d;root.append(e)});
  for(let i=0;i<first;i++){const e=document.createElement("div");root.append(e)}
  for(let day=1;day<=count;day++){const date=localDate(new Date(year,month,day)),e=document.createElement("div");e.className="calendar-day"+(trained.has(date)?" trained":"")+(date===localDate()?" today":"");const number=document.createElement("span");number.className="calendar-day-number";number.textContent=day;e.append(number);if(intensified.has(date)){const fire=document.createElement("span");fire.className="calendar-fire";fire.textContent="🔥";fire.setAttribute("aria-label","Intensificador final concluído");e.append(fire)}if(intensified.has(date))e.title="Treino e intensificador final concluídos";else if(trained.has(date))e.title="Treino concluído";root.append(e)}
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
  if(!auth){status("Autenticação ainda está inicializando. Atualize a página e tente novamente.");return}
  const provider=new GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  $("googleLogin").disabled=true;
  status("Preparando login Google…");
  try{
    await setPersistence(auth,browserLocalPersistence);
    status("Abrindo a janela segura do Google…");
    const result=await signInWithPopup(auth,provider);
    if(result?.user){
      user=result.user;
      $("googleLogin").hidden=true;
      $("googleLogout").hidden=false;
      $("profileInfo").textContent="Conectado como "+(user.displayName||user.email);
      status("Login Google concluído. Carregando histórico…");
      await refresh();
      status("Conta conectada e histórico sincronizado.");
    }
  }catch(e){
    console.error("Google sign-in error",e);
    $("googleLogin").disabled=false;
    if(e.code==="auth/popup-blocked"){
      status("O navegador bloqueou a janela de login. Tentando redirecionamento…");
      try{await signInWithRedirect(auth,provider)}catch(redirectError){
        console.error("Google redirect error",redirectError);
        status("Falha no login ("+(redirectError.code||"erro")+"): "+redirectError.message);
      }
    }else if(e.code==="auth/popup-closed-by-user"){
      status("A janela de login foi fechada antes da conclusão. Toque em Entrar com Google para tentar novamente.");
    }else{
      status("Falha no login Google ("+(e.code||"erro")+"): "+e.message);
    }
  }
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
  try{
    const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
    status("Firebase inicializado. Preparando login Google…");
    getRedirectResult(auth).then(result=>{
      if(result?.user)status("Login Google concluído. Carregando histórico…");
    }).catch(e=>{console.error("Redirect result error",e);status("Erro ao retornar do Google ("+(e.code||"erro")+"): "+e.message)});
    onAuthStateChanged(auth,async u=>{
      user=u;$("googleLogin").hidden=!!u;$("googleLogin").disabled=false;$("googleLogout").hidden=!u;
      $("profileInfo").textContent=u?"Conectado como "+(u.displayName||u.email):"";
      if(u){status("Conta Google conectada. Carregando histórico…");try{await refresh();status("Histórico sincronizado.")}catch(e){status("Erro ao carregar histórico ("+(e.code||"erro")+"). Verifique as regras do Firestore.");console.error(e)}}
      else{workouts=[];renderStats();status("Entre com sua Conta Google para sincronizar seus treinos.")}
    });
  }catch(e){
    console.error("Firebase initialization error",e);
    $("googleLogin").disabled=true;
    status("Erro ao inicializar Firebase ("+(e.code||"erro")+"): "+e.message);
  }
}
renderStats();