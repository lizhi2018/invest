'use client';
import {useState} from 'react';
import {Activity, LoaderCircle, LockKeyhole} from 'lucide-react';

export default function Login(){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function authenticate(event){
    event.preventDefault();
    if(busy)return;
    const fields=new FormData(event.currentTarget);
    setBusy(true);setError('');
    try{
      const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({username:String(fields.get('username')).trim(),password:fields.get('password')})});
      if(response.ok){window.location.replace('/');return;}
      if(response.status===429) setError('登录尝试过于频繁，请稍后再试。');
      else if(response.status===401) setError('账号或口令不正确。');
      else setError('暂时无法登录，请稍后重试。');
    }catch{setError('暂时无法连接，请稍后重试。');}
    finally{setBusy(false);}
  }
  return <main className="login-shell">
    <section className="login-card" aria-labelledby="login-title">
      <div className="brand"><span className="logo"><Activity size={21}/></span><b>NOTATE<span> INVEST</span></b></div>
      <h1 id="login-title">登录投研工作台</h1>
      <form className="login-form" onSubmit={authenticate}>
        <label htmlFor="login-user">账号</label>
        <input id="login-user" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64}/>
        <label htmlFor="login-password">口令</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={256}/>
        {error&&<p className="login-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy?<LoaderCircle size={16} className="spin"/>:<LockKeyhole size={16}/>} {busy?'正在登录…':'登录'}</button>
      </form>
    </section>
  </main>;
}
