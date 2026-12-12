'use client';
import {useEffect,useState} from 'react';
import {Activity, ArrowUpRight, BarChart3, Database, LoaderCircle, LogOut, Plus, Send, Sparkles, X} from 'lucide-react';
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import Markdown from 'react-markdown';

const companies={AAPL:'Apple Inc.',TSLA:'Tesla, Inc.',NVDA:'NVIDIA Corporation'};
const defaults=Object.keys(companies);
const storageKey='notate-invest-watchlist';
const validCode=/^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?$/;
const questions=['总结最新财报','分析经营现金流','营收和净利润表现如何？'];
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
async function request(path,options){
  const response=await fetch(path,options);
  if(response.status===401){window.location.replace('/login');throw Error('请重新登录。');}
  const data=await response.json();
  if(!response.ok) throw Error(typeof data.detail==='string'?data.detail:'请求失败，请稍后重试。');
  return data;
}
export default function Dashboard(){
  const [session,setSession]=useState('checking'),[loggingOut,setLoggingOut]=useState(false),[logoutError,setLogoutError]=useState('');
  const [watchlist,setWatchlist]=useState(null);
  const [ticker,setTicker]=useState('AAPL'),[stocks,setStocks]=useState({}),[errors,setErrors]=useState({}),[attempt,setAttempt]=useState(0);
  const [symbol,setSymbol]=useState(''),[adding,setAdding]=useState(false),[watchError,setWatchError]=useState('');
  const [draft,setDraft]=useState(''),[threads,setThreads]=useState({}),[pending,setPending]=useState({});
  useEffect(()=>{
    const controller=new AbortController();
    function check(){
      setSession('checking');
      fetch('/api/auth/session',{cache:'no-store',signal:controller.signal}).then(response=>{
        if(response.status===401)window.location.replace('/login');
        else setSession(response.ok?'active':'failed');
      }).catch(error=>{if(error.name!=='AbortError')setSession('failed');});
    }
    function restored(event){if(event.persisted)check();}
    check();
    window.addEventListener('pageshow',restored);
    return ()=>{controller.abort();window.removeEventListener('pageshow',restored);};
  },[]);
  useEffect(()=>{
    let codes=defaults;
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(Array.isArray(saved)) codes=[...new Set(saved.filter(code=>typeof code==='string'&&validCode.test(code)))];
    } catch {}
    setWatchlist(codes);setTicker(codes[0]||'');
  },[]);
  useEffect(()=>{
    if(watchlist===null||session!=='active')return;
    try{localStorage.setItem(storageKey,JSON.stringify(watchlist));}catch{}
    const controller=new AbortController();
    for(const code of watchlist){
      request('/api/stock/'+code,{signal:controller.signal}).then(stock=>{
        setStocks(old=>({...old,[code]:stock}));
        setErrors(old=>({...old,[code]:null}));
      })
        .catch(error=>{if(error.name!=='AbortError')setErrors(old=>({...old,[code]:error.message}));});
    }
    return ()=>controller.abort();
  },[watchlist,attempt,session]);
  const stock=stocks[ticker], messages=threads[ticker]||[];
  function select(code){setTicker(code);setDraft('');}
  async function add(event){
    event.preventDefault();
    if(adding||watchlist===null)return;
    const code=symbol.trim().toUpperCase().replace('.','-');
    if(!validCode.test(code)){setWatchError('请输入美股代码，例如 MSFT。');return;}
    if(watchlist.includes(code)){select(code);setSymbol('');setWatchError('');return;}
    setAdding(true);setWatchError('');
    try{
      const quote=await request('/api/stock/'+code);
      setStocks(old=>({...old,[code]:quote}));
      setWatchlist(old=>[...old,code]);select(code);setSymbol('');
    }catch(error){setWatchError(error.message);}
    finally{setAdding(false);}
  }
  function remove(code){
    const next=watchlist.filter(item=>item!==code);
    setWatchlist(next);
    if(ticker===code)select(next[0]||'');
  }
  async function logout(){
    if(loggingOut)return;
    setLoggingOut(true);setLogoutError('');
    try{
      const response=await fetch('/api/auth/logout',{method:'POST'});
      if(!response.ok)throw Error();
      window.location.replace('/login');
    }catch{setLogoutError('退出失败，请重试。');setLoggingOut(false);}
  }
  function append(code,message){setThreads(old=>({...old,[code]:[...(old[code]||[]),message]}));}
  async function ask(question){
    const code=ticker, input=question.trim();
    if(!input||pending[code])return;
    setDraft('');append(code,{role:'user',text:input});setPending(old=>({...old,[code]:true}));
    try{
      const result=await request('/api/ai/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticker:code,question:input})});
      append(code,{role:'assistant',text:result.answer,source:result.source});
    }catch(error){append(code,{role:'error',text:error.message});}
    finally{setPending(old=>({...old,[code]:false}));}
  }
  if(session!=='active')return <main className="login-shell"><p role="status">{session==='failed'?'暂时无法验证登录，请刷新重试。':'正在验证登录…'}</p></main>;
  return <><header className="top"><div className="brand"><span className="logo"><Activity size={21}/></span><b>NOTATE<span> INVEST</span></b></div><div className="topmeta"><span>美股投研</span><span className="market"><i/> US EQUITIES</span><button className="logout" type="button" onClick={logout} disabled={loggingOut}><LogOut size={16}/> {loggingOut?'正在退出…':'退出登录'}</button></div></header>
  {logoutError&&<p className="logout-error" role="alert">{logoutError}</p>}
  <main className="desk">
    <aside className="watch"><h2><BarChart3 size={17}/> 自选股票</h2>
    <form className="watch-add" onSubmit={add}><input aria-label="美股代码" placeholder="如 MSFT" value={symbol} onChange={e=>{setSymbol(e.target.value.toUpperCase());setWatchError('');}} maxLength={9} autoComplete="off" spellCheck={false}/><button type="submit" aria-label="添加自选" title="添加自选" disabled={adding||!symbol.trim()}>{adding?<LoaderCircle size={16}/>:<Plus size={17}/>}</button></form>
    {watchError&&<p className="watch-error" role="alert">{watchError}</p>}
    <div className="watchlabels"><span>股票</span><span>收盘 / 涨跌</span></div>
    {(watchlist??defaults).map(code=>{const row=stocks[code];return <div className="watch-row" key={code}><button type="button" className={'quote '+(ticker===code?'selected':'')} aria-pressed={ticker===code} onClick={()=>select(code)}>
    <span><strong>{code}</strong>{companies[code]&&<small>{companies[code]}</small>}</span><span><strong>{row?usd.format(row.price):'—'}</strong><small className={row?(row.change>=0?'up':'down'):''}>{row?(row.change>=0?'+':'')+row.change.toFixed(2)+'%':'—'}</small></span></button><button type="button" className="watch-remove" aria-label={'移除 '+code} title={'移除 '+code} onClick={()=>remove(code)} disabled={watchlist===null}><X size={14}/></button></div>;})}
    </aside>
    {ticker?<><section className="overview" aria-busy={!stock&&!errors[ticker]}>
      <div className="stockhead"><div><div className="symbol">{ticker} {stock?.exchange&&<span>{stock.exchange}</span>}</div><h1>{companies[ticker]||ticker}</h1></div><div className="headline"><strong>{stock?usd.format(stock.price):'—'}</strong><span className={stock?(stock.change>=0?'up':'down'):''}>{stock?(stock.change>=0?'+':'')+stock.change.toFixed(2)+'%':'—'}</span></div></div>
      <div className="metrics">{[['估算市值',stock?.market_cap],['市盈率 · 年报',stock?.pe_ratio],['52 周高点',stock?.week_52_high]].map(([label,value])=><div className="metric" key={label}><span>{label}</span><strong>{value==null?'—':typeof value==='number'?number.format(value):value}</strong></div>)}</div>
      <section className="chart"><header><div><h2>收盘走势</h2><p>最近 30 个自然日 · USD</p></div><span className="pill"><Database size={13}/> {stock?.source||'日线'}</span></header>
      {stock&&<><div className="plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stock.history} margin={{top:12,right:8,left:3,bottom:0}}><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38dfbb" stopOpacity={.28}/><stop offset="100%" stopColor="#38dfbb" stopOpacity={.015}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#273545" strokeDasharray="4 5"/><XAxis dataKey="date" tickFormatter={v=>v.slice(5)} minTickGap={29} tickLine={false} axisLine={false} tick={{fill:'#9daebf',fontSize:12}}/><YAxis domain={['auto','auto']} width={57} tickFormatter={v=>'$'+number.format(v)} tickLine={false} axisLine={false} tick={{fill:'#9daebf',fontSize:12}}/><Tooltip formatter={v=>[usd.format(v),'收盘价']} contentStyle={{background:'#131f2b',border:'1px solid #35485a',borderRadius:8}}/><Area dataKey="close" type="monotone" stroke="#38dfbb" strokeWidth={2.5} fill="url(#fill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div><footer>{stock.history.at(-1)?.date} 收盘 · {stock.mode==='sample'?'模拟行情':'日终行情'}</footer></>}
      {!stock&&(errors[ticker]?<div className="chartempty"><p>{errors[ticker]}</p><button onClick={()=>{setErrors({});setAttempt(n=>n+1);}}>重试</button></div>:<div className="skeleton" role="status" aria-label="正在加载走势"/>)}
      </section>
    </section>
    <aside className="copilot"><header><div className="assistant-icon"><Sparkles size={20}/></div><div><h2>千问投研助手</h2><span>SEC EDGAR 财报</span></div><b className="pill">{ticker}</b></header>
      <div className="chat" aria-live="polite">{messages.length===0&&<div className="intro"><h3>读懂 {ticker} 的财报</h3><p>从收入、利润和现金流开始，查看基于原始财报的分析。</p><div className="suggestions">{questions.map(q=><button key={q} onClick={()=>ask(q)}>{q}<ArrowUpRight size={14}/></button>)}</div></div>}
      {messages.map((m,i)=><div className={'message '+m.role} key={i}>{m.role==='assistant'?<><Markdown>{m.text}</Markdown>{m.source&&<a href={m.source} target="_blank" rel="noreferrer">查看 SEC 原文</a>}</>:m.text}</div>)}
      {pending[ticker]&&<p className="thinking"><LoaderCircle size={16}/> 正在读取财报…</p>}</div>
      <form onSubmit={e=>{e.preventDefault();ask(draft);}}><textarea aria-label="输入投研问题" placeholder={'关于 '+ticker+' 的问题'} value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500} rows={2}/><button aria-label="发送" title="发送" disabled={!draft.trim()||pending[ticker]}><Send size={17}/></button></form>
    </aside></>:<section className="empty-watch"><h1>添加一只股票</h1><p>输入美股代码，即可查看走势和财报分析。</p></section>}
  </main></>;
}
