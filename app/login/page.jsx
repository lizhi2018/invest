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
      if(response.status===429) setError('Too many sign-in attempts. Try again shortly.');
      else if(response.status===401) setError('Incorrect username or password.');
      else setError('Unable to sign in. Please try again.');
    }catch{setError('Unable to connect. Please try again.');}
    finally{setBusy(false);}
  }
  return <main className="login-shell">
    <section className="login-card" aria-labelledby="login-title">
      <div className="brand"><span className="logo"><Activity size={21}/></span><b>NOTATE<span> INVEST</span></b></div>
      <h1 id="login-title">Sign in to Notate Invest</h1>
      <form className="login-form" onSubmit={authenticate}>
        <label htmlFor="login-user">Username</label>
        <input id="login-user" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64}/>
        <label htmlFor="login-password">Password</label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" required maxLength={256}/>
        {error&&<p className="login-error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy?<LoaderCircle size={16} className="spin"/>:<LockKeyhole size={16}/>} {busy?'Signing in…':'Sign in'}</button>
      </form>
    </section>
  </main>;
}
