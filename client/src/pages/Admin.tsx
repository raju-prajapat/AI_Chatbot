import { useState, useEffect, useRef, useCallback } from "react";

/* ─── Types ─────────────────────────────────────────────────────────────── */
interface Stats { totalUsers:number; totalMessages:number; todayMessages:number; songsSent:number; activeToday:number; }
interface User  { id:number; telegramId:string; username:string|null; firstName:string|null; lastName:string|null; createdAt:string; msgCount:number; lastMsg:string|null; lastText:string|null; }
interface Message { id:number; telegramId:string; role:"user"|"assistant"; content:string; messageType:string; createdAt:string; }
interface Settings { system_prompt:string; study_prompt:string; feature_song:string; feature_news:string; feature_study:string; feature_image:string; feature_vision:string; feature_pdf:string; max_tokens:string; bot_name:string; creator_name:string; tone:string; }
type View = "dashboard"|"chats"|"behaviour"|"security";

/* ─── API ───────────────────────────────────────────────────────────────── */
const call = async(path:string, opts?:RequestInit, token?:string|null) => {
  const r = await fetch(`/api/admin${path}`,{
    ...opts, headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{}), ...opts?.headers}
  });
  if(!r.ok) throw new Error((await r.json().catch(()=>({}))).error||r.statusText);
  return r.json();
};

/* ─── Utilities ─────────────────────────────────────────────────────────── */
const ago = (d:string|null)=>{
  if(!d) return "Never";
  const s=(Date.now()-new Date(d).getTime())/1000;
  if(s<60) return "Just now"; if(s<3600) return `${~~(s/60)}m ago`;
  if(s<86400) return `${~~(s/3600)}h ago`; return `${~~(s/86400)}d ago`;
};
const name=(u:User)=>[u.firstName,u.lastName].filter(Boolean).join(" ")||u.username||`User ${u.telegramId}`;
const initials=(u:User)=>(name(u)[0]||"?").toUpperCase();
const avatarColor=(id:string)=>{
  const hues=[264,320,200,160,40,15];
  return `hsl(${hues[parseInt(id)%hues.length]},70%,40%)`;
};
const typeIcon:Record<string,string>={ text:"💬",song:"🎵",image:"🖼️",news:"📰",study:"📚",photo:"📷" };

/* ─── Tiny toast hook ───────────────────────────────────────────────────── */
function useToast(){
  const [t,setT]=useState<{msg:string;ok:boolean}|null>(null);
  const show=(msg:string,ok=true)=>{setT({msg,ok});setTimeout(()=>setT(null),2800);};
  return {t,show};
}

/* ─────────────────────────── LOGIN ──────────────────────────────────────── */
function Login({onLogin}:{onLogin:(t:string)=>void}){
  const [pw,setPw]=useState("");
  const [err,setErr]=useState("");
  const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();setErr("");setBusy(true);
    try{ const {token}=await call("/auth",{method:"POST",body:JSON.stringify({password:pw})}); onLogin(token); }
    catch{ setErr("Wrong password — try again!"); }
    finally{ setBusy(false); }
  };
  return(
    <div style={{minHeight:"100vh",background:"radial-gradient(ellipse 80% 60% at 50% -10%,rgba(139,92,246,.25) 0%,#06040f 65%)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Inter',system-ui,sans-serif"}}>
      <div style={{width:"100%",maxWidth:400,padding:"0 20px"}}>
        {/* Logo */}
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{display:"inline-flex",width:80,height:80,borderRadius:24,alignItems:"center",justifyContent:"center",fontSize:38,background:"linear-gradient(135deg,#8b5cf6,#ec4899)",boxShadow:"0 20px 60px rgba(139,92,246,.45)",marginBottom:16}}>🤖</div>
          <h1 style={{margin:0,fontSize:28,fontWeight:800,color:"#fff",letterSpacing:"-0.5px"}}>Arora Admin</h1>
          <p style={{margin:"6px 0 0",color:"rgba(255,255,255,.35)",fontSize:13}}>Made with 💕 by PIHU</p>
        </div>
        {/* Card */}
        <form onSubmit={submit} style={{background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.08)",borderRadius:24,padding:32,backdropFilter:"blur(20px)"}}>
          <p style={{margin:"0 0 20px",textAlign:"center",color:"rgba(255,255,255,.45)",fontSize:13}}>Enter your admin password</p>
          <input type="password" value={pw} onChange={e=>setPw(e.target.value)} placeholder="Password" autoFocus
            style={{width:"100%",boxSizing:"border-box",padding:"13px 16px",borderRadius:12,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.06)",color:"#fff",fontSize:15,outline:"none",marginBottom:err?12:16}}/>
          {err&&<div style={{marginBottom:14,padding:"10px 14px",borderRadius:10,background:"rgba(239,68,68,.12)",border:"1px solid rgba(239,68,68,.25)",color:"#fca5a5",fontSize:13,textAlign:"center"}}>{err}</div>}
          <button type="submit" disabled={busy||!pw} style={{width:"100%",padding:"13px",borderRadius:12,border:"none",cursor:busy||!pw?"not-allowed":"pointer",background:busy?"rgba(139,92,246,.5)":"linear-gradient(135deg,#8b5cf6,#ec4899)",color:"#fff",fontSize:15,fontWeight:700,opacity:busy||!pw?.5:1,transition:"all .2s",letterSpacing:".3px"}}>
            {busy?"Verifying…":"Enter Panel →"}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────── STAT CARD ──────────────────────────────────────── */
function StatCard({label,value,icon,from,to,sub}:{label:string;value:number;icon:string;from:string;to:string;sub?:string}){
  return(
    <div style={{background:"rgba(255,255,255,.04)",border:"1px solid rgba(255,255,255,.07)",borderRadius:20,padding:"22px 24px",position:"relative",overflow:"hidden",cursor:"default"}}>
      <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between"}}>
        <div>
          <p style={{margin:0,fontSize:11,fontWeight:600,color:"rgba(255,255,255,.4)",textTransform:"uppercase",letterSpacing:"1.2px"}}>{label}</p>
          <p style={{margin:"8px 0 0",fontSize:36,fontWeight:800,color:"#fff",letterSpacing:"-1px",lineHeight:1}}>{value.toLocaleString()}</p>
          {sub&&<p style={{margin:"6px 0 0",fontSize:12,color:"rgba(255,255,255,.3)"}}>{sub}</p>}
        </div>
        <div style={{width:46,height:46,borderRadius:14,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,background:`linear-gradient(135deg,${from},${to})`,boxShadow:`0 8px 24px ${from}55`,flexShrink:0}}>{icon}</div>
      </div>
      <div style={{position:"absolute",bottom:-16,right:-16,width:80,height:80,borderRadius:"50%",background:`linear-gradient(135deg,${from},${to})`,opacity:.08}}/>
    </div>
  );
}

/* ─────────────────────── SIDEBAR ────────────────────────────────────────── */
function Sidebar({view,setView,logout,stats}:{view:View;setView:(v:View)=>void;logout:()=>void;stats:Stats|null}){
  const nav=[
    {id:"dashboard" as View,icon:"⚡",label:"Dashboard"},
    {id:"chats"     as View,icon:"💬",label:"All Chats",badge:stats?.totalUsers},
    {id:"behaviour" as View,icon:"🎛️",label:"Behaviour"},
    {id:"security"  as View,icon:"🔐",label:"Security"},
  ];
  return(
    <aside style={{width:220,flexShrink:0,display:"flex",flexDirection:"column",background:"linear-gradient(180deg,#0a0818 0%,#0d0a1f 100%)",borderRight:"1px solid rgba(255,255,255,.05)"}}>
      {/* Brand */}
      <div style={{padding:"20px 18px",borderBottom:"1px solid rgba(255,255,255,.05)"}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:36,height:36,borderRadius:10,background:"linear-gradient(135deg,#8b5cf6,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,flexShrink:0,boxShadow:"0 4px 16px rgba(139,92,246,.4)"}}>🤖</div>
          <div>
            <p style={{margin:0,fontSize:14,fontWeight:800,color:"#fff",lineHeight:1.2}}>Arora</p>
            <p style={{margin:0,fontSize:10,color:"rgba(255,255,255,.3)"}}>Admin Panel</p>
          </div>
        </div>
      </div>
      {/* Live indicator */}
      <div style={{padding:"10px 18px",borderBottom:"1px solid rgba(255,255,255,.04)"}}>
        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <span style={{width:7,height:7,borderRadius:"50%",background:"#4ade80",boxShadow:"0 0 8px #4ade80",animation:"pulse 2s infinite"}}/>
          <span style={{fontSize:11,color:"rgba(255,255,255,.35)"}}>Bot is live</span>
        </div>
      </div>
      {/* Nav */}
      <nav style={{flex:1,padding:"10px 10px"}}>
        {nav.map(n=>(
          <button key={n.id} onClick={()=>setView(n.id)}
            style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,padding:"10px 12px",borderRadius:12,border:"none",cursor:"pointer",marginBottom:2,background:view===n.id?"rgba(139,92,246,.2)":"transparent",color:view===n.id?"#c4b5fd":"rgba(255,255,255,.38)",fontSize:13,fontWeight:view===n.id?600:400,textAlign:"left",transition:"all .18s",borderLeft:view===n.id?"3px solid #8b5cf6":"3px solid transparent"}}>
            <span style={{display:"flex",alignItems:"center",gap:9}}><span style={{fontSize:16}}>{n.icon}</span>{n.label}</span>
            {n.badge!=null&&n.badge>0&&<span style={{fontSize:10,padding:"2px 7px",borderRadius:20,background:"rgba(139,92,246,.3)",color:"#c4b5fd",fontWeight:700}}>{n.badge}</span>}
          </button>
        ))}
      </nav>
      {/* Logout */}
      <div style={{padding:10,borderTop:"1px solid rgba(255,255,255,.05)"}}>
        <button onClick={logout} style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:"10px 12px",borderRadius:12,border:"none",cursor:"pointer",background:"transparent",color:"rgba(255,255,255,.28)",fontSize:13,textAlign:"left",transition:"all .18s"}}
          onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.color="#f87171";(e.currentTarget as HTMLElement).style.background="rgba(239,68,68,.08)"}}
          onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.color="rgba(255,255,255,.28)";(e.currentTarget as HTMLElement).style.background="transparent"}}>
          <span>🚪</span> Logout
        </button>
      </div>
    </aside>
  );
}

/* ─────────────────────── DASHBOARD ──────────────────────────────────────── */
function Dashboard({token,stats,refresh}:{token:string;stats:Stats|null;refresh:()=>void}){
  const [activity,setActivity]=useState<{day:string;count:number}[]>([]);
  useEffect(()=>{ call("/activity",undefined,token).then(r=>setActivity(r)).catch(()=>{}); },[token]);
  const maxAct=Math.max(...activity.map(a=>a.count),1);
  return(
    <div style={{flex:1,overflowY:"auto",padding:"32px 36px"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:28}}>
        <div>
          <h2 style={{margin:0,fontSize:24,fontWeight:800,color:"#fff",letterSpacing:"-0.5px"}}>Dashboard</h2>
          <p style={{margin:"4px 0 0",color:"rgba(255,255,255,.35)",fontSize:13}}>Live overview of Arora bot</p>
        </div>
        <button onClick={refresh} style={{padding:"8px 16px",borderRadius:10,border:"1px solid rgba(139,92,246,.3)",background:"rgba(139,92,246,.1)",color:"#c4b5fd",fontSize:12,cursor:"pointer",fontWeight:600,transition:"all .2s"}}>↻ Refresh</button>
      </div>
      {/* Stats grid */}
      {stats?(
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:16,marginBottom:28}}>
          <StatCard label="Total Users"    value={stats.totalUsers}    icon="👤" from="#8b5cf6" to="#6d28d9" sub="All time"/>
          <StatCard label="Total Messages" value={stats.totalMessages} icon="💬" from="#ec4899" to="#db2777" sub="All time"/>
          <StatCard label="Today's Messages" value={stats.todayMessages} icon="📅" from="#06b6d4" to="#0284c7" sub="Since midnight"/>
          <StatCard label="Songs Sent"     value={stats.songsSent}     icon="🎵" from="#f59e0b" to="#d97706" sub="All time"/>
          <StatCard label="Active Today"   value={stats.activeToday}   icon="⚡" from="#10b981" to="#059669" sub="Unique users"/>
        </div>
      ):(
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:16,marginBottom:28}}>
          {[...Array(5)].map((_,i)=><div key={i} style={{height:110,borderRadius:20,background:"rgba(255,255,255,.04)",animation:"pulse 1.5s infinite"}}/>)}
        </div>
      )}
      {/* Activity chart */}
      <div style={{background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)",borderRadius:20,padding:"24px 28px",marginBottom:24}}>
        <h3 style={{margin:"0 0 20px",fontSize:15,fontWeight:700,color:"rgba(255,255,255,.8)"}}>📊 Messages — Last 7 Days</h3>
        {activity.length===0?(
          <p style={{color:"rgba(255,255,255,.2)",fontSize:13,textAlign:"center",padding:"20px 0"}}>No activity data yet</p>
        ):(
          <div style={{display:"flex",alignItems:"flex-end",gap:8,height:80}}>
            {activity.map((a,i)=>(
              <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:6}}>
                <div style={{width:"100%",borderRadius:"6px 6px 0 0",background:"linear-gradient(180deg,#8b5cf6,#6d28d9)",minHeight:4,height:`${Math.max(8,(a.count/maxAct)*72)}px`,transition:"height .4s ease",boxShadow:"0 0 12px rgba(139,92,246,.4)"}}/>
                <span style={{fontSize:9,color:"rgba(255,255,255,.25)",whiteSpace:"nowrap"}}>{new Date(a.day).toLocaleDateString([],{weekday:"short"})}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Info */}
      <div style={{background:"linear-gradient(135deg,rgba(139,92,246,.08),rgba(236,72,153,.08))",border:"1px solid rgba(139,92,246,.2)",borderRadius:20,padding:"24px 28px"}}>
        <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:10}}>
          <span style={{fontSize:22}}>💕</span>
          <h3 style={{margin:0,fontSize:15,fontWeight:700,color:"rgba(255,255,255,.85)"}}>About Arora</h3>
        </div>
        <p style={{margin:0,color:"rgba(255,255,255,.4)",fontSize:13,lineHeight:1.7}}>
          Arora is a cute AI girl Telegram bot created with love by <span style={{color:"#c4b5fd",fontWeight:600}}>PIHU</span>. 
          Use <span style={{color:"#f9a8d4"}}>All Chats</span> to view every conversation in real-time, 
          and <span style={{color:"#6ee7b7"}}>Behaviour</span> to control how she thinks, speaks, and what features she offers.
        </p>
      </div>
    </div>
  );
}

/* ─────────────────────── ALL CHATS ──────────────────────────────────────── */
function AllChats({token}:{token:string}){
  const [users,setUsers]=useState<User[]>([]);
  const [sel,setSel]=useState<string|null>(null);
  const [msgs,setMsgs]=useState<Message[]>([]);
  const [loading,setLoading]=useState(false);
  const [search,setSearch]=useState("");
  const [clearing,setClearing]=useState(false);
  const [filter,setFilter]=useState<"all"|"song"|"study"|"news">("all");
  const endRef=useRef<HTMLDivElement>(null);
  const pollRef=useRef<ReturnType<typeof setInterval>|null>(null);

  const loadUsers=useCallback(()=>{ call("/users",undefined,token).then(setUsers).catch(()=>{}); },[token]);
  const loadMsgs=useCallback(async(tid:string)=>{
    setLoading(true);
    try{ setMsgs(await call(`/users/${tid}/messages`,undefined,token)); }
    catch(e){ console.error(e); } finally{ setLoading(false); }
  },[token]);

  useEffect(()=>{ loadUsers(); const t=setInterval(loadUsers,15000); return()=>clearInterval(t); },[loadUsers]);
  useEffect(()=>{
    if(sel){ loadMsgs(sel); pollRef.current=setInterval(()=>loadMsgs(sel),8000); }
    return()=>{ if(pollRef.current) clearInterval(pollRef.current); };
  },[sel,loadMsgs]);
  useEffect(()=>{ endRef.current?.scrollIntoView({behavior:"smooth"}); },[msgs]);

  const selUser=users.find(u=>u.telegramId===sel);
  const filtered=users.filter(u=>search===""||name(u).toLowerCase().includes(search.toLowerCase())||u.telegramId.includes(search));
  const visibleMsgs=filter==="all"?msgs:msgs.filter(m=>m.messageType===filter);

  const doClear=async()=>{
    if(!sel||!confirm("Delete all messages for this user?")) return;
    setClearing(true);
    try{
      await call(`/users/${sel}/messages`,{method:"DELETE"},token);
      setMsgs([]);
      setUsers(p=>p.map(u=>u.telegramId===sel?{...u,msgCount:0,lastMsg:null,lastText:null}:u));
    }catch(e){console.error(e);}finally{setClearing(false);}
  };

  return(
    <div style={{flex:1,display:"flex",overflow:"hidden"}}>
      {/* Users list */}
      <div style={{width:280,flexShrink:0,display:"flex",flexDirection:"column",borderRight:"1px solid rgba(255,255,255,.05)",overflow:"hidden"}}>
        <div style={{padding:"16px 14px",borderBottom:"1px solid rgba(255,255,255,.05)"}}>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍  Search users…"
            style={{width:"100%",boxSizing:"border-box",padding:"9px 13px",borderRadius:10,border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.05)",color:"#fff",fontSize:13,outline:"none"}}/>
        </div>
        <div style={{flex:1,overflowY:"auto"}}>
          {filtered.length===0&&<p style={{textAlign:"center",color:"rgba(255,255,255,.2)",fontSize:13,padding:"24px 0"}}>No users yet</p>}
          {filtered.map(u=>(
            <button key={u.telegramId} onClick={()=>setSel(u.telegramId)}
              style={{width:"100%",textAlign:"left",display:"flex",alignItems:"center",gap:12,padding:"12px 14px",borderBottom:"1px solid rgba(255,255,255,.04)",border:"none",cursor:"pointer",background:sel===u.telegramId?"rgba(139,92,246,.12)":"transparent",borderLeft:sel===u.telegramId?"3px solid #8b5cf6":"3px solid transparent",transition:"all .15s"}}>
              <div style={{width:40,height:40,borderRadius:"50%",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,fontWeight:800,color:"#fff",background:avatarColor(u.telegramId)}}>{initials(u)}</div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontSize:13,fontWeight:600,color:"#fff",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{name(u)}</span>
                  <span style={{fontSize:10,color:"rgba(255,255,255,.25)",flexShrink:0,marginLeft:4}}>{ago(u.lastMsg)}</span>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:3}}>
                  <span style={{fontSize:11,color:"rgba(255,255,255,.28)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:160}}>{u.lastText?u.lastText.slice(0,30)+(u.lastText.length>30?"…":""):"No messages"}</span>
                  {u.msgCount>0&&<span style={{fontSize:10,padding:"2px 6px",borderRadius:12,background:"rgba(139,92,246,.28)",color:"#c4b5fd",fontWeight:700,flexShrink:0,marginLeft:4}}>{u.msgCount}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat panel */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        {!selUser?(
          <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
            <div style={{fontSize:56,marginBottom:12}}>💬</div>
            <p style={{color:"rgba(255,255,255,.3)",fontSize:14,margin:0}}>Select a user to view their chat</p>
            <p style={{color:"rgba(255,255,255,.15)",fontSize:12,marginTop:6}}>{users.length} user{users.length!==1?"s":""} total</p>
          </div>
        ):(
          <>
            {/* Chat header */}
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"14px 20px",borderBottom:"1px solid rgba(255,255,255,.05)",background:"rgba(255,255,255,.02)",flexShrink:0}}>
              <div style={{display:"flex",alignItems:"center",gap:12}}>
                <div style={{width:38,height:38,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,fontWeight:800,color:"#fff",background:avatarColor(selUser.telegramId)}}>{initials(selUser)}</div>
                <div>
                  <p style={{margin:0,fontSize:14,fontWeight:700,color:"#fff"}}>{name(selUser)}</p>
                  <p style={{margin:0,fontSize:11,color:"rgba(255,255,255,.28)"}}>@{selUser.username||"—"} · ID: {selUser.telegramId} · {selUser.msgCount} messages</p>
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                {/* Filter */}
                {(["all","song","study","news"] as const).map(f=>(
                  <button key={f} onClick={()=>setFilter(f)} style={{padding:"5px 10px",borderRadius:8,border:"1px solid",cursor:"pointer",fontSize:11,fontWeight:600,transition:"all .15s",
                    borderColor:filter===f?"rgba(139,92,246,.5)":"rgba(255,255,255,.08)",
                    background:filter===f?"rgba(139,92,246,.2)":"rgba(255,255,255,.04)",
                    color:filter===f?"#c4b5fd":"rgba(255,255,255,.3)"}}>
                    {f==="all"?"All":f==="song"?"🎵":f==="study"?"📚":"📰"}
                  </button>
                ))}
                <button onClick={doClear} disabled={clearing||msgs.length===0}
                  style={{padding:"5px 12px",borderRadius:8,border:"1px solid rgba(239,68,68,.2)",background:"rgba(239,68,68,.08)",color:"rgba(239,68,68,.6)",fontSize:11,cursor:"pointer",fontWeight:600,opacity:msgs.length===0?.4:1}}>
                  {clearing?"…":"🗑️ Clear"}
                </button>
              </div>
            </div>

            {/* Messages */}
            <div style={{flex:1,overflowY:"auto",padding:"20px 24px",display:"flex",flexDirection:"column",gap:10}}>
              {loading?(
                <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <p style={{color:"rgba(255,255,255,.2)",fontSize:13,animation:"pulse 1.5s infinite"}}>Loading messages…</p>
                </div>
              ):visibleMsgs.length===0?(
                <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
                  <p style={{color:"rgba(255,255,255,.15)",fontSize:13}}>No messages found</p>
                </div>
              ):visibleMsgs.map(m=>(
                <div key={m.id} style={{display:"flex",justifyContent:m.role==="user"?"flex-end":"flex-start"}}>
                  <div style={{maxWidth:"72%"}}>
                    {m.messageType!=="text"&&(
                      <p style={{margin:"0 0 4px",fontSize:10,color:"rgba(255,255,255,.25)",textAlign:m.role==="user"?"right":"left"}}>
                        {typeIcon[m.messageType]||"💬"} {m.messageType}
                      </p>
                    )}
                    <div style={{padding:"11px 16px",fontSize:13,color:"#f0f0ff",lineHeight:1.55,wordBreak:"break-word",whiteSpace:"pre-wrap",
                      ...(m.role==="user"?{
                        background:"linear-gradient(135deg,#7c3aed,#9d4edd)",
                        borderRadius:"18px 18px 4px 18px",
                        boxShadow:"0 4px 16px rgba(124,58,237,.35)"
                      }:{
                        background:"rgba(255,255,255,.07)",
                        border:"1px solid rgba(255,255,255,.08)",
                        borderRadius:"18px 18px 18px 4px"
                      })}}>
                      {m.content}
                    </div>
                    <p style={{margin:"4px 0 0",fontSize:10,color:"rgba(255,255,255,.18)",textAlign:m.role==="user"?"right":"left"}}>
                      {new Date(m.createdAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})} · {new Date(m.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={endRef}/>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────── BEHAVIOUR ──────────────────────────────────────── */
function Behaviour({token}:{token:string}){
  const [s,setS]=useState<Settings|null>(null);
  const [saving,setSaving]=useState(false);
  const {t:toast,show:showToast}=useToast();

  useEffect(()=>{ call("/settings",undefined,token).then(setS).catch(()=>{}); },[token]);

  const save=async()=>{
    if(!s) return; setSaving(true);
    try{ await call("/settings",{method:"PUT",body:JSON.stringify(s)},token); showToast("✅ Saved successfully!"); }
    catch{ showToast("❌ Failed to save",false); } finally{ setSaving(false); }
  };

  const tog=(k:keyof Settings)=>setS(p=>p?{...p,[k]:p[k]==="true"?"false":"true"}:p);

  const TONES=[
    {v:"cute_sassy",l:"Cute & Sassy 😏",d:"Default Arora vibe"},
    {v:"friendly",  l:"Friendly 😊",     d:"Warm & helpful"},
    {v:"formal",    l:"Formal 🎩",       d:"Professional tone"},
    {v:"flirty",    l:"Flirty 😘",       d:"Playful & charming"},
    {v:"strict",    l:"Strict 😤",       d:"No-nonsense mode"},
    {v:"desi",      l:"Desi 🇮🇳",        d:"Hinglish + attitude"},
  ];
  const FEATURES:[keyof Settings,string,string,string][]=[
    ["feature_song","🎵","Song Download","/song command & music requests"],
    ["feature_news","📰","News Feed","/news command"],
    ["feature_study","📚","Study Mode","/study command"],
    ["feature_image","🔍","Image Search","Find person/place photos"],
    ["feature_vision","📷","Vision / Photo AI","Analyze photos users send"],
    ["feature_pdf","📄","PDF Reader","Read & summarize PDFs users send"],
  ];

  if(!s) return(
    <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <p style={{color:"rgba(255,255,255,.2)",fontSize:13,animation:"pulse 1.5s infinite"}}>Loading settings…</p>
    </div>
  );

  const sec=(title:string,sub:string,children:React.ReactNode)=>(
    <div style={{background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)",borderRadius:20,padding:"24px 26px",marginBottom:20}}>
      <h3 style={{margin:"0 0 4px",fontSize:15,fontWeight:700,color:"rgba(255,255,255,.85)"}}>{title}</h3>
      <p style={{margin:"0 0 18px",fontSize:12,color:"rgba(255,255,255,.3)"}}>{sub}</p>
      {children}
    </div>
  );

  return(
    <div style={{flex:1,overflowY:"auto",padding:"32px 36px"}}>
      {/* Toast */}
      {toast&&(
        <div style={{position:"fixed",top:20,right:24,padding:"12px 20px",borderRadius:12,fontWeight:600,fontSize:13,zIndex:9999,
          background:toast.ok?"rgba(16,185,129,.15)":"rgba(239,68,68,.15)",
          border:`1px solid ${toast.ok?"rgba(16,185,129,.4)":"rgba(239,68,68,.4)"}`,
          color:toast.ok?"#6ee7b7":"#fca5a5",backdropFilter:"blur(12px)"}}>
          {toast.msg}
        </div>
      )}

      <div style={{maxWidth:760,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:28}}>
          <div>
            <h2 style={{margin:0,fontSize:24,fontWeight:800,color:"#fff",letterSpacing:"-0.5px"}}>Behaviour Control</h2>
            <p style={{margin:"4px 0 0",color:"rgba(255,255,255,.35)",fontSize:13}}>Control every aspect of how Arora thinks & responds</p>
          </div>
          <button onClick={save} disabled={saving}
            style={{padding:"10px 22px",borderRadius:12,border:"none",cursor:saving?"wait":"pointer",fontWeight:700,fontSize:13,color:"#fff",transition:"all .2s",
              background:saving?"rgba(139,92,246,.5)":"linear-gradient(135deg,#8b5cf6,#ec4899)",
              boxShadow:saving?"none":"0 4px 20px rgba(139,92,246,.4)"}}>
            {saving?"Saving…":"💾  Save All"}
          </button>
        </div>

        {/* Tone */}
        {sec("🎭  Personality Tone","Choose Arora's base communication style",
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8}}>
            {TONES.map(t=>(
              <button key={t.v} onClick={()=>setS(p=>p?{...p,tone:t.v}:p)}
                style={{padding:"12px 14px",borderRadius:12,border:"1px solid",cursor:"pointer",textAlign:"left",transition:"all .15s",
                  borderColor:s.tone===t.v?"rgba(139,92,246,.55)":"rgba(255,255,255,.07)",
                  background:s.tone===t.v?"rgba(139,92,246,.18)":"rgba(255,255,255,.02)"}}>
                <p style={{margin:0,fontSize:13,fontWeight:600,color:"#fff"}}>{t.l}</p>
                <p style={{margin:"3px 0 0",fontSize:11,color:"rgba(255,255,255,.28)"}}>{t.d}</p>
              </button>
            ))}
          </div>
        )}

        {/* Features */}
        {sec("⚙️  Feature Toggles","Enable or disable individual bot features instantly",
          <div style={{display:"flex",flexDirection:"column",gap:2}}>
            {FEATURES.map(([k,icon,label,desc])=>(
              <div key={k} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"13px 0",borderBottom:"1px solid rgba(255,255,255,.05)"}}>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <span style={{fontSize:20}}>{icon}</span>
                  <div>
                    <p style={{margin:0,fontSize:13,fontWeight:600,color:"#fff"}}>{label}</p>
                    <p style={{margin:0,fontSize:11,color:"rgba(255,255,255,.28)"}}>{desc}</p>
                  </div>
                </div>
                <button onClick={()=>tog(k)} style={{width:48,height:26,borderRadius:13,border:"none",cursor:"pointer",position:"relative",transition:"background .25s",
                  background:s[k]==="true"?"linear-gradient(135deg,#8b5cf6,#ec4899)":"rgba(255,255,255,.1)"}}>
                  <span style={{position:"absolute",top:3,width:20,height:20,borderRadius:"50%",background:"#fff",boxShadow:"0 2px 6px rgba(0,0,0,.4)",transition:"left .25s",
                    left:s[k]==="true"?"calc(100% - 23px)":"3px"}}/>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Response length */}
        {sec("📏  Response Length",`Max tokens per reply — currently ${s.max_tokens} tokens`,
          <>
            <input type="range" min={100} max={800} step={50} value={parseInt(s.max_tokens)||400}
              onChange={e=>setS(p=>p?{...p,max_tokens:e.target.value}:p)}
              style={{width:"100%",accentColor:"#8b5cf6",marginBottom:8}}/>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:"rgba(255,255,255,.25)"}}>
              <span>100 — Short</span><span>400 — Default</span><span>800 — Long</span>
            </div>
          </>
        )}

        {/* System prompt */}
        {sec("🧠  System Prompt","Arora's core personality — controls ALL general chat responses",
          <textarea value={s.system_prompt} onChange={e=>setS(p=>p?{...p,system_prompt:e.target.value}:p)} rows={8}
            style={{width:"100%",boxSizing:"border-box",padding:"14px 16px",borderRadius:12,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.04)",color:"rgba(255,255,255,.85)",fontSize:12.5,fontFamily:"'JetBrains Mono','Fira Code',monospace",lineHeight:1.6,outline:"none",resize:"vertical"}}/>
        )}

        {/* Study prompt */}
        {sec("📚  Study Mode Prompt","Arora's personality specifically for /study command",
          <textarea value={s.study_prompt} onChange={e=>setS(p=>p?{...p,study_prompt:e.target.value}:p)} rows={5}
            style={{width:"100%",boxSizing:"border-box",padding:"14px 16px",borderRadius:12,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.04)",color:"rgba(255,255,255,.85)",fontSize:12.5,fontFamily:"'JetBrains Mono','Fira Code',monospace",lineHeight:1.6,outline:"none",resize:"vertical"}}/>
        )}

        {/* Identity */}
        {sec("🤖  Bot Identity","Change Arora's name or creator reference in prompts",
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            {[["bot_name","Bot Name"],["creator_name","Creator Name"]] .map(([k,label])=>(
              <div key={k}>
                <label style={{display:"block",fontSize:11,fontWeight:600,color:"rgba(255,255,255,.35)",marginBottom:7,textTransform:"uppercase",letterSpacing:"0.8px"}}>{label}</label>
                <input value={(s as any)[k]} onChange={e=>setS(p=>p?{...p,[k]:e.target.value}:p)}
                  style={{width:"100%",boxSizing:"border-box",padding:"11px 14px",borderRadius:10,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.05)",color:"#fff",fontSize:13,outline:"none"}}/>
              </div>
            ))}
          </div>
        )}

        {/* Bottom save */}
        <div style={{display:"flex",justifyContent:"flex-end",paddingBottom:32}}>
          <button onClick={save} disabled={saving}
            style={{padding:"12px 28px",borderRadius:14,border:"none",cursor:saving?"wait":"pointer",fontWeight:700,fontSize:14,color:"#fff",
              background:saving?"rgba(139,92,246,.5)":"linear-gradient(135deg,#8b5cf6,#ec4899)",
              boxShadow:saving?"none":"0 6px 24px rgba(139,92,246,.4)"}}>
            {saving?"Saving…":"💾  Save All Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────── SECURITY ───────────────────────────────────────── */
function Security({token}:{token:string}){
  const [pw,setPw]=useState("");
  const [confirm,setConfirm]=useState("");
  const [saving,setSaving]=useState(false);
  const {t:toast,show:showToast}=useToast();

  const save=async()=>{
    if(pw!==confirm){ showToast("❌ Passwords don't match",false); return; }
    if(pw.length<4){ showToast("❌ Min 4 characters",false); return; }
    setSaving(true);
    try{ await call("/password",{method:"PUT",body:JSON.stringify({newPassword:pw})},token); showToast("✅ Password updated!"); setPw(""); setConfirm(""); }
    catch{ showToast("❌ Failed to update",false); } finally{ setSaving(false); }
  };

  return(
    <div style={{flex:1,overflowY:"auto",padding:"32px 36px"}}>
      {toast&&(
        <div style={{position:"fixed",top:20,right:24,padding:"12px 20px",borderRadius:12,fontWeight:600,fontSize:13,zIndex:9999,
          background:toast.ok?"rgba(16,185,129,.15)":"rgba(239,68,68,.15)",
          border:`1px solid ${toast.ok?"rgba(16,185,129,.4)":"rgba(239,68,68,.4)"}`,
          color:toast.ok?"#6ee7b7":"#fca5a5",backdropFilter:"blur(12px)"}}>
          {toast.msg}
        </div>
      )}
      <div style={{maxWidth:500,margin:"0 auto"}}>
        <h2 style={{margin:"0 0 6px",fontSize:24,fontWeight:800,color:"#fff",letterSpacing:"-0.5px"}}>Security</h2>
        <p style={{margin:"0 0 28px",color:"rgba(255,255,255,.35)",fontSize:13}}>Manage admin panel access</p>

        <div style={{background:"rgba(255,255,255,.03)",border:"1px solid rgba(255,255,255,.07)",borderRadius:20,padding:"28px"}}>
          <h3 style={{margin:"0 0 4px",fontSize:15,fontWeight:700,color:"rgba(255,255,255,.85)"}}>🔐 Change Password</h3>
          <p style={{margin:"0 0 20px",fontSize:12,color:"rgba(255,255,255,.3)"}}>Update the password for this admin panel</p>

          {[["New Password",pw,setPw],["Confirm Password",confirm,setConfirm]].map(([label,val,setter])=>(
            <div key={label as string} style={{marginBottom:14}}>
              <label style={{display:"block",fontSize:11,fontWeight:600,color:"rgba(255,255,255,.35)",marginBottom:7,textTransform:"uppercase",letterSpacing:"0.8px"}}>{label as string}</label>
              <input type="password" value={val as string} onChange={e=>(setter as any)(e.target.value)} placeholder="••••••••"
                style={{width:"100%",boxSizing:"border-box",padding:"12px 15px",borderRadius:11,border:"1px solid rgba(255,255,255,.1)",background:"rgba(255,255,255,.05)",color:"#fff",fontSize:14,outline:"none"}}/>
            </div>
          ))}

          <button onClick={save} disabled={saving||!pw||!confirm}
            style={{width:"100%",padding:"13px",borderRadius:12,border:"none",cursor:saving||!pw||!confirm?"not-allowed":"pointer",fontWeight:700,fontSize:14,color:"#fff",marginTop:4,
              background:saving?"rgba(139,92,246,.5)":"linear-gradient(135deg,#8b5cf6,#ec4899)",
              opacity:!pw||!confirm?.5:1}}>
            {saving?"Updating…":"Update Password"}
          </button>
        </div>

        <div style={{marginTop:20,background:"rgba(255,255,255,.02)",border:"1px solid rgba(255,255,255,.06)",borderRadius:20,padding:"24px 28px"}}>
          <h3 style={{margin:"0 0 10px",fontSize:15,fontWeight:700,color:"rgba(255,255,255,.7)"}}>ℹ️ Session Info</h3>
          <p style={{margin:0,fontSize:13,color:"rgba(255,255,255,.3)",lineHeight:1.6}}>Sessions last <strong style={{color:"rgba(255,255,255,.5)"}}>24 hours</strong>. After that you'll need to log in again. Your token is stored locally in the browser only.</p>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────── APP ROOT ───────────────────────────────────────── */
export default function Admin(){
  const [token,setToken]=useState<string|null>(()=>localStorage.getItem("arora_admin_tk"));
  const [view,setView]=useState<View>("dashboard");
  const [stats,setStats]=useState<Stats|null>(null);

  const loadStats=useCallback(()=>{
    if(token) call("/stats",undefined,token).then(setStats).catch(()=>{});
  },[token]);
  useEffect(()=>{ loadStats(); const t=setInterval(loadStats,20000); return()=>clearInterval(t); },[loadStats]);

  const login=(t:string)=>{ localStorage.setItem("arora_admin_tk",t); setToken(t); };
  const logout=()=>{ localStorage.removeItem("arora_admin_tk"); setToken(null); setStats(null); };

  if(!token) return <Login onLogin={login}/>;

  return(
    <>
      <style>{`
        *{margin:0;padding:0;box-sizing:border-box;}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-track{background:rgba(255,255,255,.03);}
        ::-webkit-scrollbar-thumb{background:rgba(139,92,246,.4);border-radius:3px;}
        @keyframes pulse{0%,100%{opacity:1;}50%{opacity:.5;}}
        input::placeholder{color:rgba(255,255,255,.25);}
        textarea::placeholder{color:rgba(255,255,255,.2);}
        button{font-family:inherit;}
      `}</style>
      <div style={{height:"100vh",display:"flex",flexDirection:"column",overflow:"hidden",fontFamily:"'Inter',system-ui,sans-serif",background:"#06040f",color:"#fff"}}>
        {/* Top bar */}
        <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 24px",height:52,borderBottom:"1px solid rgba(255,255,255,.05)",background:"rgba(255,255,255,.02)",flexShrink:0}}>
          <span style={{fontSize:14,fontWeight:800,background:"linear-gradient(135deg,#a78bfa,#f472b6)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
            Arora Admin Panel
          </span>
          <div style={{display:"flex",alignItems:"center",gap:16}}>
            {stats&&<span style={{fontSize:12,color:"rgba(255,255,255,.25)"}}>{stats.totalUsers} users · {stats.totalMessages} msgs</span>}
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <span style={{width:6,height:6,borderRadius:"50%",background:"#4ade80",boxShadow:"0 0 8px #4ade80",animation:"pulse 2s infinite"}}/>
              <span style={{fontSize:11,color:"rgba(255,255,255,.3)"}}>Live</span>
            </div>
          </div>
        </header>
        {/* Body */}
        <div style={{flex:1,display:"flex",overflow:"hidden"}}>
          <Sidebar view={view} setView={setView} logout={logout} stats={stats}/>
          <main style={{flex:1,display:"flex",overflow:"hidden"}}>
            {view==="dashboard"&&<Dashboard token={token} stats={stats} refresh={loadStats}/>}
            {view==="chats"    &&<AllChats   token={token}/>}
            {view==="behaviour"&&<Behaviour  token={token}/>}
            {view==="security" &&<Security   token={token}/>}
          </main>
        </div>
      </div>
    </>
  );
}
