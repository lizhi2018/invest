'use client';
import {useEffect,useState} from 'react';
import {Activity, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight, Database, LoaderCircle, LogOut, Plus, Send, Sparkles, X} from 'lucide-react';
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import Markdown from 'react-markdown';

const companies={AAPL:'Apple Inc.',TSLA:'Tesla, Inc.',NVDA:'NVIDIA Corporation'};
const defaults=Object.keys(companies);
const watchlistPageSize=6;
const storageKey='notate-invest-watchlist';
const validCode=/^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z]{1,2})?$/;
const questions=['Summarize the latest filing','Analyze operating cash flow','How did revenue and net income perform?'];
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
async function request(path,options){
  const response=await fetch(path,options);
  if(response.status===401){window.location.replace('/login');throw Error('Please sign in again.');}
  const data=await response.json();
  if(!response.ok) throw Error(typeof data.detail==='string'?data.detail:'Request failed. Please try again.');
  return data;
}
export default function Dashboard(){
  const [session,setSession]=useState('checking'),[loggingOut,setLoggingOut]=useState(false),[logoutError,setLogoutError]=useState('');
  const [watchlist,setWatchlist]=useState(null);
  const [pageIndex,setPageIndex]=useState(0);
  const [ticker,setTicker]=useState('AAPL'),[stocks,setStocks]=useState({}),[errors,setErrors]=useState({}),[attempt,setAttempt]=useState(0);
  const [symbol,setSymbol]=useState(''),[adding,setAdding]=useState(false),[watchError,setWatchError]=useState('');
  const [draft,setDraft]=useState(''),[threads,setThreads]=useState({}),[pending,setPending]=useState({});
  const pageCount=Math.max(1,Math.ceil((watchlist??defaults).length/watchlistPageSize));
  const firstIndex=pageIndex*watchlistPageSize;
  const visibleCodes=(watchlist??defaults).slice(firstIndex,firstIndex+watchlistPageSize);
  const offPageTicker=visibleCodes.includes(ticker)?'':ticker;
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
    if(watchlist===null)return;
    try{localStorage.setItem(storageKey,JSON.stringify(watchlist));}catch{}
  },[watchlist]);
  useEffect(()=>{
    if(watchlist===null||session!=='active')return;
    const controller=new AbortController();
    const pageCodes=watchlist.slice(firstIndex,firstIndex+watchlistPageSize);
    if(offPageTicker)pageCodes.push(offPageTicker);
    for(const code of pageCodes){
      request('/api/stock/'+code,{signal:controller.signal}).then(stock=>{
        setStocks(old=>({...old,[code]:stock}));
        setErrors(old=>({...old,[code]:null}));
      })
        .catch(error=>{if(error.name!=='AbortError')setErrors(old=>({...old,[code]:error.message}));});
    }
    return ()=>controller.abort();
  },[watchlist,firstIndex,offPageTicker,attempt,session]);
  const stock=stocks[ticker], messages=threads[ticker]||[];
  const eps=stock?.annual_diluted_eps;
  const marketCapNote=stock&&stock.market_cap==null?'Compatible share count unavailable':null;
  const peNote=stock&&stock.pe_ratio==null
    ? eps==null?'Compatible annual EPS unavailable':'Annual EPS: '+usd.format(eps)
    : null;
  const hasPartialHigh=stock?.available_history_high!=null;
  const highLabel=hasPartialHigh?'Available History High':'52-Week High';
  const high=stock?.week_52_high??stock?.available_history_high;
  const highNote=hasPartialHigh?'Since '+stock.available_history_start:null;
  function select(code){setTicker(code);setDraft('');}
  async function add(event){
    event.preventDefault();
    if(adding||watchlist===null)return;
    const code=symbol.trim().toUpperCase().replace('.','-');
    if(!validCode.test(code)){setWatchError('Enter a U.S. ticker, such as MSFT.');return;}
    const existingIndex=watchlist.indexOf(code);
    if(existingIndex>=0){
      setPageIndex(Math.floor(existingIndex/watchlistPageSize));
      select(code);setSymbol('');setWatchError('');return;
    }
    setAdding(true);setWatchError('');
    try{
      const quote=await request('/api/stock/'+code);
      setStocks(old=>({...old,[code]:quote}));
      setWatchlist(old=>[code,...old]);setPageIndex(0);select(code);setSymbol('');
    }catch(error){setWatchError(error.message);}
    finally{setAdding(false);}
  }
  function remove(code){
    const next=watchlist.filter(item=>item!==code);
    const lastIndex=Math.max(0,Math.ceil(next.length/watchlistPageSize)-1);
    const nextPage=Math.min(pageIndex,lastIndex);
    setWatchlist(next);
    setPageIndex(nextPage);
    if(ticker===code)select(next[nextPage*watchlistPageSize]||'');
  }
  async function logout(){
    if(loggingOut)return;
    setLoggingOut(true);setLogoutError('');
    try{
      const response=await fetch('/api/auth/logout',{method:'POST'});
      if(!response.ok)throw Error();
      window.location.replace('/login');
    }catch{setLogoutError('Unable to sign out. Please try again.');setLoggingOut(false);}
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
  if(session!=='active')return <main className="login-shell"><p role="status">{session==='failed'?'Unable to verify your session. Refresh to try again.':'Checking your session…'}</p></main>;
  return <><header className="top"><div className="brand"><span className="logo"><Activity size={21}/></span><b>NOTATE<span> INVEST</span></b></div><div className="topmeta"><span>Equity Research</span><span className="market"><i/> US EQUITIES</span><button className="logout" type="button" onClick={logout} disabled={loggingOut}><LogOut size={16}/> {loggingOut?'Signing out…':'Sign out'}</button></div></header>
  {logoutError&&<p className="logout-error" role="alert">{logoutError}</p>}
  <main className="desk">
    <aside className="watch"><h2><BarChart3 size={17}/> Watchlist</h2>
    <form className="watch-add" onSubmit={add}><input aria-label="U.S. ticker symbol" placeholder="e.g. MSFT" value={symbol} onChange={e=>{setSymbol(e.target.value.toUpperCase());setWatchError('');}} maxLength={9} autoComplete="off" spellCheck={false}/><button type="submit" aria-label="Add to watchlist" title="Add to watchlist" disabled={adding||!symbol.trim()}>{adding?<LoaderCircle size={16}/>:<Plus size={17}/>}</button></form>
    {watchError&&<p className="watch-error" role="alert">{watchError}</p>}
    <div className="watchlabels"><span>Ticker</span><span>Close / Change</span></div>
    {visibleCodes.map(code=>{const row=stocks[code], name=companies[code]||row?.company_name;return <div className="watch-row" key={code}><button type="button" className={'quote '+(ticker===code?'selected':'')} aria-pressed={ticker===code} onClick={()=>select(code)}>
    <span><strong>{code}</strong>{name&&<small title={name}>{name}</small>}</span><span><strong>{row?usd.format(row.price):'—'}</strong><small className={row?(row.change>=0?'up':'down'):''}>{row?(row.change>=0?'+':'')+row.change.toFixed(2)+'%':'—'}</small></span></button><button type="button" className="watch-remove" aria-label={'Remove '+code} title={'Remove '+code} onClick={()=>remove(code)} disabled={watchlist===null}><X size={14}/></button></div>;})}
    {pageCount>1&&<nav className="watch-pagination" aria-label="Watchlist pagination">
      <button type="button" aria-label="Previous page" disabled={pageIndex===0} onClick={()=>setPageIndex(index=>index-1)}><ChevronLeft size={17}/></button>
      <span aria-live="polite">Page {pageIndex+1} of {pageCount}</span>
      <button type="button" aria-label="Next page" disabled={pageIndex===pageCount-1} onClick={()=>setPageIndex(index=>index+1)}><ChevronRight size={17}/></button>
    </nav>}
    </aside>
    {ticker?<><section className="overview" aria-busy={!stock&&!errors[ticker]}>
      <div className="stockhead"><div><div className="symbol">{ticker} {stock?.exchange&&<span>{stock.exchange}</span>}</div><h1>{companies[ticker]||stock?.company_name||ticker}</h1></div><div className="headline"><strong>{stock?usd.format(stock.price):'—'}</strong><span className={stock?(stock.change>=0?'up':'down'):''}>{stock?(stock.change>=0?'+':'')+stock.change.toFixed(2)+'%':'—'}</span></div></div>
      <div className="metrics">{[['Est. Market Cap',stock?.market_cap,marketCapNote],['P/E · Annual EPS',stock?.pe_ratio,peNote],[highLabel,high,highNote]].map(([label,value,note])=><div className="metric" key={label}><span>{label}</span><strong>{value==null?(note?'N/A':'—'):typeof value==='number'?number.format(value):value}</strong>{note&&<small>{note}</small>}</div>)}</div>
      <section className="chart"><header><div><h2>Closing Price</h2><p>Last 30 calendar days · USD</p></div><span className="pill"><Database size={13}/> {stock?.source||'Daily prices'}</span></header>
      {stock&&<><div className="plot"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stock.history} margin={{top:12,right:8,left:3,bottom:0}}><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#38dfbb" stopOpacity={.28}/><stop offset="100%" stopColor="#38dfbb" stopOpacity={.015}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#273545" strokeDasharray="4 5"/><XAxis dataKey="date" tickFormatter={v=>v.slice(5)} minTickGap={29} tickLine={false} axisLine={false} tick={{fill:'#9daebf',fontSize:12}}/><YAxis domain={['auto','auto']} width={57} tickFormatter={v=>'$'+number.format(v)} tickLine={false} axisLine={false} tick={{fill:'#9daebf',fontSize:12}}/><Tooltip formatter={v=>[usd.format(v),'Close']} contentStyle={{background:'#131f2b',border:'1px solid #35485a',borderRadius:8}}/><Area dataKey="close" type="monotone" stroke="#38dfbb" strokeWidth={2.5} fill="url(#fill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div><footer>{stock.history.at(-1)?.date} close · {stock.mode==='sample'?'Sample data':'End-of-day data'}</footer></>}
      {!stock&&(errors[ticker]?<div className="chartempty"><p>{errors[ticker]}</p><button onClick={()=>{setErrors({});setAttempt(n=>n+1);}}>Try again</button></div>:<div className="skeleton" role="status" aria-label="Loading price chart"/>)}
      </section>
    </section>
    <aside className="copilot"><header><div className="assistant-icon"><Sparkles size={20}/></div><div><h2>Qwen Research Assistant</h2><span>SEC EDGAR filings</span></div><b className="pill">{ticker}</b></header>
      <div className="chat" aria-live="polite">{messages.length===0&&<div className="intro"><h3>Explore {ticker} filings</h3><p>Analyze revenue, net income, and cash flow using SEC filings.</p><div className="suggestions">{questions.map(q=><button key={q} onClick={()=>ask(q)}>{q}<ArrowUpRight size={14}/></button>)}</div></div>}
      {messages.map((m,i)=><div className={'message '+m.role} key={i}>{m.role==='assistant'?<><Markdown>{m.text}</Markdown>{m.source&&<a href={m.source} target="_blank" rel="noreferrer">View SEC filing</a>}</>:m.text}</div>)}
      {pending[ticker]&&<p className="thinking"><LoaderCircle size={16}/> Analyzing the filing…</p>}</div>
      <form onSubmit={e=>{e.preventDefault();ask(draft);}}><textarea aria-label="Enter a research question" placeholder={'Ask about '+ticker} value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500} rows={2}/><button aria-label="Send" title="Send" disabled={!draft.trim()||pending[ticker]}><Send size={17}/></button></form>
    </aside></>:<section className="empty-watch"><h1>Add a stock</h1><p>Enter a U.S. ticker to see its price history and explore its filings.</p></section>}
  </main></>;
}
