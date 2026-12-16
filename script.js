const menuButton = document.querySelector('.menu-toggle');
const nav = document.querySelector('#nav');
menuButton.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
});
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
}));
document.querySelector('#year').textContent = new Date().getFullYear();

(() => {
  const message = document.querySelector('#auth-message');
  const forms = document.querySelector('#account-forms');
  const sessionPanel = document.querySelector('#account-session');
  const signedInEmail = document.querySelector('#signed-in-email');
  const signupForm = document.querySelector('#signup-form');
  const signinForm = document.querySelector('#signin-form');
  const signoutButton = document.querySelector('#signout-button');
  const config = window.HDMI_SUPABASE_CONFIG;

  const setMessage = (text, isError = false) => {
    message.textContent = text;
    message.style.color = isError ? '#ff9b9b' : '#8fcfff';
  };
  const setBusy = (form, busy) => {
    form.querySelector('button[type="submit"]').disabled = busy;
  };

  if (!config || !config.url || !config.publishableKey ||
      config.url.includes('PASTE_') || config.publishableKey.includes('PASTE_')) {
    setMessage('The account forms are installed. The Supabase Project URL and Publishable key still need to be added to config.js.');
    return;
  }
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    setMessage('The account service could not load. Please refresh and try again.', true);
    return;
  }

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });

  // Fan password recovery: use the existing Supabase client and email service.
  const recoveryURL = new URL(location.pathname, location.origin);
  recoveryURL.searchParams.set('reset','1');
  const recoveryRequested = new URLSearchParams(location.search).get('reset') === '1';
  let recovering = false;
  const forgot = document.createElement('button');
  forgot.type = 'button';
  forgot.className = 'button button-wide';
  forgot.textContent = 'FORGOT PASSWORD?';
  signinForm.append(forgot);
  const resetForm = document.createElement('form');
  resetForm.className = 'auth-form';
  resetForm.hidden = true;
  resetForm.style.display = 'none';
  resetForm.innerHTML = '<h3>RESET PASSWORD</h3><label for="new-fan-password">New password</label><input id="new-fan-password" type="password" autocomplete="new-password" minlength="8" required><label for="confirm-fan-password">Confirm new password</label><input id="confirm-fan-password" type="password" autocomplete="new-password" minlength="8" required><button class="button button-wide" type="submit">SAVE NEW PASSWORD</button>';
  sessionPanel.after(resetForm);
  forgot.addEventListener('click', async () => {
    const email = signinForm.elements.email;
    if (!email.reportValidity()) return;
    forgot.disabled = true;
    setMessage('Requesting password recovery…');
    try {
      const {error} = await client.auth.resetPasswordForEmail(email.value.trim(), {redirectTo: recoveryURL.href});
      if (error && error.status === 429) setMessage('Please wait before requesting another reset email.', true);
      else if (error && (!error.status || error.status >= 500)) setMessage('Recovery service unavailable. Please try again later.', true);
      else setMessage('If an account exists for this email, check your inbox and spam folder for a password reset link.');
    } catch { setMessage('Recovery service unavailable. Please try again later.', true); }
    finally { forgot.disabled = false; }
  });
  resetForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!recovering) return;
    const password = resetForm.querySelector('#new-fan-password').value;
    if (password !== resetForm.querySelector('#confirm-fan-password').value) return setMessage('Passwords do not match.', true);
    setBusy(resetForm,true);
    try {
      const {error} = await client.auth.updateUser({password});
      if (error) return setMessage(error.message,true);
      resetForm.reset();
      const result = await client.auth.signOut({scope:'local'});
      recovering = false;
      resetForm.hidden = true;
      resetForm.style.display = 'none';
      history.replaceState(null,'',location.pathname+'#account');
      if (result.error) { showSession((await client.auth.getSession()).data.session?.user || null); setMessage('Password updated. Please sign out and sign in again.'); }
      else { showSession(null); setMessage('Password updated. Sign in with your new password.'); }
    } catch { setMessage('Unable to complete reset. Please try again.',true); }
    finally { setBusy(resetForm,false); }
  });
  if (recoveryRequested) {
    // Preserve the authentication fragment until Supabase has processed it.
    setMessage('Checking your password recovery link…');
  }

  const subscriberCount = document.querySelector('#subscriber-count');
  const subscriberBox = subscriberCount?.parentElement;
  const counterSection = subscriberBox?.parentElement;
  let refreshing = false;
  const readSettings = () => client.from('site_settings').select('subscriber_mode,subscriber_goal,custom_message').eq('id',1).single();
  const refreshSubscribers = async () => {
    if (refreshing || document.hidden || !subscriberBox) return;
    refreshing = true;
    try {
      const {data:s,error} = await readSettings();
      if (error || !s) throw Error('Settings unavailable');
      subscriberBox.style.display = s.subscriber_mode === 'hidden' ? 'none' : '';
      if (counterSection.children[1]) counterSection.children[1].style.display = s.subscriber_mode === 'hidden' ? 'none' : '';
      const label = subscriberBox.querySelector('small');
      if (s.subscriber_mode === 'goal') {
        subscriberCount.textContent = Number(s.subscriber_goal).toLocaleString();
        label.textContent = 'Road to this fan goal';
      } else if (s.subscriber_mode === 'custom') {
        subscriberCount.textContent = s.custom_message;
        label.textContent = 'Announcement';
      } else if (s.subscriber_mode === 'live') {
        const {data,error:countError} = await client.rpc('get_subscriber_count');
        const count = Number(data);
        subscriberCount.textContent = !countError && data !== null && Number.isSafeInteger(count) && count >= 0 ? count.toLocaleString() : '—';
        label.textContent = 'Subscribers';
      }
    } catch {
      subscriberBox.style.display = 'none';
      if (counterSection.children[1]) counterSection.children[1].style.display = 'none';
    } finally { refreshing = false; }
  };
  refreshSubscribers();
  setInterval(refreshSubscribers,60000);
  document.addEventListener('visibilitychange',refreshSubscribers);

  let libraryVersion = 0;
  let libraryUser;
  const refreshLibrary = (user) => {
    const panel = document.querySelector('#fan-library');
    if (!panel) return;
    const uid = user?.id || null;
    if (libraryUser === uid) return;
    libraryUser = uid;
    const version = ++libraryVersion;
    panel.querySelectorAll('audio').forEach(a => { a.pause(); a.removeAttribute('src'); a.load(); });
    panel.textContent = uid ? 'Loading your music…' : 'Sign in to access your purchased music.';
    if (!uid) return;
    setTimeout(async () => {
      try {
        const {data,error} = await client.rpc('get_my_music');
        if (version !== libraryVersion) return;
        if (error) throw error;
        panel.replaceChildren();
        if (!data.length) { panel.textContent = 'Your library is empty. Purchased songs will appear here.'; return; }
        // Artwork is public metadata only; playback authorization remains unchanged.
        let covers=[];
        try {
          const result=await client.from('songs').select('id,title,cover_image_path').in('title',[...new Set(data.map(t=>t.title))]);
          if(!result.error && Array.isArray(result.data))covers=result.data;
        } catch {}
        if(version!==libraryVersion)return;
        for (const track of data) {
          const item = document.createElement('div');
          item.style.cssText = 'width:100%;padding:12px 0';
          const title = document.createElement('strong'); title.textContent = track.title;
          const play = document.createElement('button'); play.type='button'; play.className='button button-wide'; play.textContent='PLAY TRACK';
          const audio = document.createElement('audio'); audio.controls=true; audio.preload='none'; audio.hidden=true; audio.style.width='100%'; audio.setAttribute('controlsList','nodownload'); audio.setAttribute('disablePictureInPicture','');
          const status = document.createElement('small'); status.setAttribute('role','status');
          play.addEventListener('click', async () => {
            play.disabled=true; status.textContent='Preparing playback…';
            try {
              const {data:link,error} = await client.storage.from('purchased-music').createSignedUrl(track.audio_path,600);
              if(version!==libraryVersion)return;
              if(error||!link?.signedUrl)throw Error('Playback unavailable');
              audio.src=link.signedUrl; audio.hidden=false; status.textContent='Press play on the audio player. Reload track if the link expires.';
              play.textContent='RELOAD TRACK';
            } catch { if(version===libraryVersion)status.textContent='Unable to load track. Please try again.'; }
            finally {play.disabled=false;}
          });
          const matches=covers.filter(c=>c.title===track.title);
          const cover=matches.find(c=>c.id===(track.song_id||track.id))||(matches.length===1?matches[0]:null);
          const raw=track.cover_image_path||cover?.cover_image_path;
          if(typeof raw==='string'&&raw.trim()){
            try{
              const u=new URL(raw,location.href), project=new URL(config.url);
              if(!u.username&&!u.password&&/\\.(png|jpe?g|webp)$/i.test(u.pathname)&&
                ((u.origin===location.origin&&u.pathname.startsWith('/assets/'))||
                 (u.origin===project.origin&&u.pathname.startsWith('/storage/v1/object/public/cover-artwork/')))){
                const img=document.createElement('img');
                img.alt=track.title+' — cover artwork';img.loading='lazy';
                img.style.cssText='display:block;width:100%;max-width:240px;aspect-ratio:1;object-fit:cover;border-radius:12px;margin:0 auto 12px';
                img.onerror=()=>img.remove();img.src=u.href;item.append(img);
              }
            }catch{}
          }
          item.append(title,play,audio,status); panel.append(item);
        }
      } catch { if(version===libraryVersion){panel.textContent='Library temporarily unavailable. Refresh to try again.';libraryUser=undefined;} }
    },0);
  };

  const vipCode=new URLSearchParams(location.search).get('vip');
  const vipPanel=document.createElement('section');
  vipPanel.style.cssText='padding:16px;border:1px solid #315273;margin:12px 0';
  vipPanel.hidden=true;
  const vipStatus=document.createElement('p'),vipClaim=document.createElement('button'),vipList=document.createElement('div');
  vipClaim.type='button';vipClaim.className='button';vipClaim.textContent='CLAIM VIP PASS';vipClaim.hidden=true;
  vipPanel.append(vipStatus,vipClaim,vipList);
  const library=document.querySelector('#fan-library');if(library)library.before(vipPanel);
  let vipUser=null,vipVersion=0,vipBusy=false;
  async function vipRefresh(user){const version=++vipVersion;vipUser=user;vipList.querySelectorAll('audio').forEach(a=>{a.pause();a.removeAttribute('src');a.load();});vipList.replaceChildren();vipClaim.hidden=!user||!vipCode;vipPanel.hidden=!user&&!vipCode;vipStatus.textContent=vipCode?(user?'Claim your single-use VIP pass.':'Sign in or register and confirm your email to claim VIP.'): 'VIP access';if(!user)return;try{const r=await client.rpc('vip_my_songs');if(version!==vipVersion)return;if(r.error)throw Error(r.error.message);if(!vipCode&&!r.data.length){vipPanel.hidden=true;return;}for(const t of r.data){const p=document.createElement('p');p.textContent=t.title+' — '+(t.used?'Used':'One VIP listening session');vipList.append(p);if(!t.used){const b=document.createElement('button');b.type='button';b.className='button';b.textContent='START VIP SESSION';const a=document.createElement('audio');a.controls=false;a.hidden=true;a.preload='none';a.loop=false;const status=document.createElement('p');const play=document.createElement('button');play.type='button';play.className='button';play.textContent='PLAY ONCE';play.hidden=true;let timer,finished=false;const finish=(msg)=>{if(finished)return;finished=true;clearTimeout(timer);a.pause();a.removeAttribute('src');a.load();play.hidden=true;status.textContent=msg;};a.addEventListener('ended',()=>finish('VIP session finished.'));a.addEventListener('error',()=>finish('Playback interrupted. Contact support.'));play.onclick=async()=>{if(finished)return;play.disabled=true;try{await a.play();play.hidden=true;status.textContent='Playing your VIP song…';}catch{if(!finished){play.disabled=false;status.textContent='Tap PLAY ONCE to start audio.';}}};b.onclick=async()=>{if(!confirm('Start your single VIP session? Your grant is consumed when authorized.'))return;b.disabled=true;status.textContent='Preparing session…';try{const r=await client.functions.invoke('vip-playback',{body:{song_id:t.song_id}});if(version!==vipVersion)return;if(r.error||!r.data?.url)throw Error('Playback unavailable');a.src=r.data.url;b.hidden=true;play.hidden=false;timer=setTimeout(()=>finish('VIP session expired.'),600000);status.textContent='Tap PLAY ONCE. Session expires in 10 minutes.';}catch(e){if(version===vipVersion){status.textContent='Unable to start. Your grant may have been consumed; contact support.';b.disabled=false;}}};vipList.append(b,play,a,status);}}}catch(e){if(version===vipVersion)vipStatus.textContent='VIP status unavailable: '+e.message;}}
  vipClaim.onclick=async()=>{if(vipBusy||!vipUser||!vipCode)return;vipBusy=true;vipClaim.disabled=true;const user=vipUser;try{let device=localStorage.getItem('hdmi-vip-browser');if(!device){device=crypto.randomUUID();localStorage.setItem('hdmi-vip-browser',device);}const r=await client.rpc('vip_redeem_bound_pass',{pass_code:vipCode,browser_id:device});if(r.error)throw Error(r.error.message);if(vipUser?.id!==user.id)return;await vipRefresh(user);vipClaim.hidden=true;vipStatus.textContent='VIP redeemed. '+r.data+' new song grants. Select a song to start your VIP session.';const u=new URL(location.href);u.searchParams.delete('vip');history.replaceState(null,'',u);}catch(e){if(vipUser?.id===user.id)vipStatus.textContent='VIP claim failed: '+e.message;}finally{vipBusy=false;vipClaim.disabled=false;}};
  // Free song selection uses the server-enforced one-claim RPC.
  let freeUser=null, freeBusy=false, freeClaimed=false, freeVersion=0;
  function updateFreeButtons(){
    document.querySelectorAll('[data-free-song]').forEach(b=>{
      b.disabled=freeBusy||freeClaimed||recovering;
      b.textContent=freeClaimed?'FREE SONG ALREADY CLAIMED':freeUser?'CLAIM YOUR FREE SONG':'SIGN IN TO CLAIM FREE SONG';
    });
  }
  function refreshFreeClaim(user){
    freeUser=user;freeClaimed=false;const version=++freeVersion;updateFreeButtons();
    if(!user)return;
    setTimeout(async()=>{
      try {
        const {data,error}=await client.from('free_song_claims').select('song_id').eq('user_id',user.id).maybeSingle();
        if(version!==freeVersion)return;
        if(!error){freeClaimed=Boolean(data);updateFreeButtons();}
      } catch {}
    },0);
  }
  document.addEventListener('hdmi-catalog-rendered',updateFreeButtons);
  document.addEventListener('click',async event=>{
    const b=event.target.closest('[data-free-song]');
    if(!b||freeBusy||freeClaimed||recovering)return;
    if(!freeUser){location.hash='account';return;}
    if(!confirm('Choose '+b.dataset.songTitle+' as your one free song? This selection is final.'))return;
    const user=freeUser;freeBusy=true;updateFreeButtons();
    const status=document.getElementById('free-song-status');
    if(status)status.textContent='Claiming your song…';
    try{
      const {error}=await client.rpc('claim_free_song',{p_song_id:b.dataset.freeSong});
      if(freeUser?.id!==user.id)return;
      if(error)throw error;
      freeClaimed=true;
      libraryUser=undefined;refreshLibrary(user);
      if(status)status.textContent='Your free song is ready! Open My Music to listen.';
      alert('Your free song has been added. Open My Music to listen.');
    }catch(e){
      if(freeUser?.id===user.id){
        const msg=e.message||'Unable to claim. Please try again.';
        if(/already claimed/i.test(msg))freeClaimed=true;
        if(status)status.textContent=msg;
        alert(msg);
      }
    }finally{freeBusy=false;updateFreeButtons();}
  });

  const showSession = (user) => {
    refreshFreeClaim(recovering?null:user);
    if (recovering) { forms.hidden=true; sessionPanel.hidden=true; resetForm.hidden=false; resetForm.style.display=''; return; }
    resetForm.hidden=true; resetForm.style.display='none';
    refreshLibrary(user);
    setTimeout(()=>vipRefresh(user),0);
    const signedIn = Boolean(user);
    forms.hidden = signedIn;
    sessionPanel.hidden = !signedIn;
    signedInEmail.textContent = signedIn ? user.email : '';
    if (signedIn) setMessage('You are signed in. Visit My Music to access your library.');
  };

  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = signupForm.elements.email.value.trim();
    const password = signupForm.elements.password.value;
    setBusy(signupForm, true);
    setMessage('Creating your fan account…');
    const { data, error } = await client.auth.signUp({
      email, password,
      options: { emailRedirectTo: window.location.href.split('#')[0] }
    });
    setBusy(signupForm, false);
    if (error) return setMessage(error.message, true);
    if (data.session) {
      showSession(data.user);
      setMessage('Your fan account is ready. You are signed in.');
    } else {
      setMessage('Registration received. Check your email for the confirmation link before signing in.');
      signupForm.reset();
    }
  });

  signinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = signinForm.elements.email.value.trim();
    const password = signinForm.elements.password.value;
    setBusy(signinForm, true);
    setMessage('Signing in…');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    setBusy(signinForm, false);
    if (error) return setMessage(error.message, true);
    showSession(data.user);
    setMessage('You are signed in. Visit My Music to access your library.');
    signinForm.reset();
  });

  signoutButton.addEventListener('click', async () => {
    signoutButton.disabled = true;
    const { error } = await client.auth.signOut();
    signoutButton.disabled = false;
    if (error) return setMessage(error.message, true);
    showSession(null);
    setMessage('You have been signed out.');
  });

  client.auth.getSession().then(({ data, error }) => {
    if (error) setMessage(error.message, true);
    else showSession(data.session?.user || null);
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) {
      recovering = true;
      refreshLibrary(null);
      setTimeout(()=>vipRefresh(null),0);
      location.hash = 'account';
      showSession(session.user);
      setMessage('Enter and confirm your new password.');
    } else {
      showSession(session?.user || null);
      if (recoveryRequested && !recovering && event === 'INITIAL_SESSION') {
        location.hash = 'account';
        setMessage('If your recovery link has expired, request a new one using Forgot Password.',true);
      }
    }
  });
})();