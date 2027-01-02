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
  // A claim is tied to this tab session. A full browser reload drops the local claim token.
  try {
    const navigation = performance.getEntriesByType('navigation')[0];
    if (navigation?.type === 'reload') sessionStorage.removeItem('hdmiluchi-vip-browser');
  } catch {}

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

  let musicBucketName;
 async function musicBucket(){
   if(!musicBucketName){
     const result=await client.rpc('private_music_bucket');
     if(result.error||!result.data)throw Error('Private music is temporarily unavailable.');
     musicBucketName=result.data;
   }
   return musicBucketName;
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

  // Resolve only approved public artwork paths. Never expose private audio paths here.
  const artworkURL = (raw) => {
    if(typeof raw !== 'string' || !raw.trim()) return null;
    try {
      const value=raw.trim();
      const project=new URL(config.url);
      let u=new URL(value,location.href);
      // Older release records may contain the bucket-relative object name rather than a full URL.
      if(!/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(value) && !value.startsWith('assets/')) {
        const path=value.replace(/^cover-artwork\//,'');
        if(path.split('/').some(part=>!part||part==='.'||part==='..')) return null;
        u=new URL('/storage/v1/object/public/cover-artwork/'+path.split('/').map(encodeURIComponent).join('/'),project);
      }
      if(u.username||u.password||!/\.(png|jpe?g|webp)$/i.test(u.pathname))return null;
      if(u.origin===location.origin && u.pathname.startsWith('/assets/'))return u.href;
      if(u.origin===project.origin && u.pathname.startsWith('/storage/v1/object/public/cover-artwork/'))return u.href;
    } catch {}
    return null;
  };
  async function lookupArtwork(tracks) {
    const titles=[...new Set(tracks.map(t=>t.title).filter(t=>typeof t==='string'&&t))];
    if(!titles.length)return [];
    const ids=[...new Set(tracks.map(t=>t.song_id).filter(Boolean))];
    // Prefer stable song IDs, and support older library RPC results that return titles only.
    const results=await Promise.allSettled([
      ids.length?client.from('songs').select('id,title,cover_image_path').in('id',ids):Promise.resolve({data:[]}),
      client.from('songs').select('id,title,cover_image_path').in('title',titles)
    ]);
    const rows=new Map();
    for(const r of results)if(r.status==='fulfilled'&&!r.value.error&&Array.isArray(r.value.data))for(const row of r.value.data)rows.set(String(row.id),row);
    return [...rows.values()];
  }
  function appendArtwork(item,track,covers) {
    const normalize=t=>String(t||'').trim().toLowerCase();
    const matches=covers.filter(c=>normalize(c.title)===normalize(track.title));
    const songId=track.song_id||track.id;
    const exact=covers.find(c=>songId!=null&&String(c.id)===String(songId));
    const match=exact||(!track.song_id&&matches.length===1?matches[0]:null);
    const local={'freaknicc':'assets/freaknicc-cover.png','addicted':'assets/addicted-cover.png'};
    const candidates=[...new Set([track.cover_image_path,match?.cover_image_path,local[normalize(track.title)]].map(artworkURL).filter(Boolean))];
    const art=document.createElement('div');
    art.style.cssText='width:100%;max-width:280px;margin:0 auto 12px;aspect-ratio:1;border-radius:12px;overflow:hidden;background:#101e30;display:grid;place-items:center';
    const fallback=document.createElement('span');
    fallback.textContent=track.title+' — cover unavailable';fallback.style.cssText='padding:16px;text-align:center;color:#a5c7e9';
    art.append(fallback);
    if(candidates.length){
      const img=document.createElement('img');
      img.alt=track.title+' — official cover artwork';
      img.style.cssText='display:block;width:100%;height:100%;object-fit:contain;grid-area:1/1';
      fallback.style.gridArea='1/1';
      let next=0;
      img.onload=()=>{fallback.hidden=true;};
      img.onerror=()=>{if(next<candidates.length)img.src=candidates[next++];else{img.remove();fallback.hidden=false;}};
      img.src=candidates[next++];art.append(img);
    }
    item.append(art);
  }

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
    panel.textContent = uid ? 'Loading your music…' : 'Sign in to access your available music.';
    if (!uid) return;
    setTimeout(async () => {
      try {
        const {data,error} = await client.rpc('get_my_music');
        if (version !== libraryVersion) return;
        if (error) throw error;
        panel.replaceChildren();
        if (!data.length) { panel.textContent = 'Your library is empty. Songs you have been granted access to will appear here.'; return; }
        const covers=await lookupArtwork(data);
        if(version!==libraryVersion)return;
        for (const track of data) {
          const item = document.createElement('div');
          item.style.cssText = 'width:100%;padding:12px 0';
          const title = document.createElement('strong'); title.textContent = track.title;
          const play = document.createElement('button'); play.type='button'; play.className='button button-wide'; play.textContent='PLAY TRACK';
          const audio = document.createElement('audio'); audio.controls=true; audio.setAttribute('aria-label',track.title+' full track'); audio.preload='none'; audio.hidden=true; audio.style.width='100%'; audio.setAttribute('controlsList','nodownload'); audio.setAttribute('disablePictureInPicture','');
          const status = document.createElement('small'); status.setAttribute('role','status');
          play.addEventListener('click', async () => {
            play.disabled=true; status.textContent='Preparing playback…';
            try {
              const {data:link,error} = await client.storage.from(await musicBucket()).createSignedUrl(track.audio_path,600);
              if(version!==libraryVersion)return;
              if(error||!link?.signedUrl)throw Error('Playback unavailable');
              audio.src=link.signedUrl; audio.hidden=false; status.textContent='Press play on the audio player. Reload track if the link expires.';
              play.textContent='RELOAD TRACK';
            } catch { if(version===libraryVersion)status.textContent='Unable to load track. Please try again.'; }
            finally {play.disabled=false;}
          });
          appendArtwork(item,track,covers);
          item.append(title,play,audio,status); panel.append(item);
        }
      } catch { if(version===libraryVersion){panel.textContent='Library temporarily unavailable. Refresh to try again.';libraryUser=undefined;} }
    },0);
  };

  // Existing administrator-authorized VIP listening remains available; no public redemption.
  const vipPanel=document.createElement('section');
  vipPanel.style.cssText='padding:16px;border:1px solid #315273;margin:12px 0';
  vipPanel.hidden=true;
  const vipStatus=document.createElement('p'),vipList=document.createElement('div');
  vipPanel.append(vipStatus,vipList);
  const library=document.querySelector('#fan-library');if(library)library.before(vipPanel);
  let vipCode=new URLSearchParams(location.search).get('vip');
  let masterCode=new URLSearchParams(location.search).get('master');
  const vipChoose=document.createElement('div');
  vipChoose.id='preview-claim-panel';
  vipChoose.className='section';
  vipChoose.hidden=true;
  const catalogStatus=document.getElementById('catalog-status');
  catalogStatus.before(vipChoose);
  let vipChoiceVersion=0;
  let claimViewKey=null, previewSelector=null, claimVerified=false;
  const hasClaim=()=>Boolean(vipCode||masterCode);
  const isAuthFragment=()=>/access_token=|refresh_token=|error=|error_description=|type=recovery/.test(location.hash);
  let pendingCardCheck=!!masterCode;
  const guardClaimRoute=()=>{
    if(!pendingCardCheck&&hasClaim()&&!claimVerified&&!isAuthFragment()&&location.hash!=='#account')location.hash='account';
  };
  window.addEventListener('hashchange',guardClaimRoute);
  if(masterCode){
    const code=masterCode;
    Promise.race([client.rpc('album_card_spent',{pass_code:code}),new Promise(resolve=>setTimeout(()=>resolve({}),4500))]).then(({data})=>{
      if(data===true&&masterCode===code){location.replace('/');return;}
      pendingCardCheck=false;guardClaimRoute();
    }).catch(()=>{pendingCardCheck=false;guardClaimRoute();});
  }else guardClaimRoute();
  function renderPreviewClaimButtons(){
    const root=document.getElementById('catalog-releases');
    if(!root)return;
    for(const card of root.querySelectorAll('[data-claim-song-id]')){
      const id=card.dataset.claimSongId, title=card.querySelector('.song-title').textContent;
      let box=card.querySelector('.preview-claim-actions');
      if(!previewSelector){box?.remove();continue;}
      if(!box){box=document.createElement('div');box.className='preview-claim-actions';box.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:12px';card.querySelector('.sample-box').after(box);}
      box.replaceChildren();
      const button=document.createElement('button');button.type='button';button.className='button';
      const selected=previewSelector.selected.has(id);
      button.textContent=selected?'✓ SELECTED — REMOVE':'SELECT THIS SONG';
      button.setAttribute('aria-pressed',String(selected));
      button.style.cssText=selected?'border-color:#8fcfff;background:#193c62;color:#fff':'';
      button.onclick=()=>{if(previewSelector?.busy)return;previewSelector.toggle(id,title);};
      box.append(button);
      if(previewSelector.selected.size===previewSelector.limit){
        const review=document.createElement('button');review.type='button';review.className='button';review.textContent='REVIEW & ACTIVATE';review.onclick=()=>vipChoose.scrollIntoView({block:'start',behavior:'smooth'});box.append(review);
      }
    }
  }
  document.addEventListener('hdmi-catalog-rendered',renderPreviewClaimButtons);
  async function redeemTracked(mode,code,browser,device,ids){
    const session=await client.auth.getSession();
    if(session.error||!session.data.session?.access_token)throw Error('Please sign in again.');
    const payload={claim_mode:mode,pass_code:code,session_code:browser,device_code:device,selected_songs:ids};
    const response=await fetch('/api/claim',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.data.session.access_token,'apikey':config.publishableKey},body:JSON.stringify(payload),cache:'no-store'});
    if(response.headers.get('X-HDM-Claim-Route')==='1'){
      const result=await response.json();
      return response.ok?{data:result.data,error:null}:{data:null,error:{message:result.error||'Claim unavailable'}};
    }
    // A static-only deployment may not have the new route yet. Preserve redemption.
    if(response.status===404||response.status===405||(response.ok&&response.headers.get('content-type')?.includes('text/html'))){
      return mode==='master'?client.rpc('vip_redeem_master',{pass_code:code,device_code:browser,selected_song:ids[0]||null,device_fingerprint:device}):client.rpc('vip_redeem_bound_pass',{pass_code:code,browser_id:browser,selected_songs:ids,device_fingerprint:device});
    }
    throw Error('Claim service temporarily unavailable. Check your library before trying again.');
  }
  function claimTokens(){
    let browser=sessionStorage.getItem('hdmiluchi-vip-browser');
    if(!browser){browser=crypto.randomUUID();sessionStorage.setItem('hdmiluchi-vip-browser',browser);}
    let device=localStorage.getItem('hdmiluchi-claim-device');
    if(!device){device=crypto.randomUUID();localStorage.setItem('hdmiluchi-claim-device',device);}
    return {browser,device};
  }
  function clearClaimLink(){
    const url=new URL(location.href);
    for(const k of ['master','vip','card'])url.searchParams.delete(k);
    masterCode=null;vipCode=null;history.replaceState(null,'',url);
  }
  const claimRules={
    master:{title:'MASTER PASS — 1 SONG, 2 PLAYS',items:[
      'Choose one currently published, eligible song. Your selection cannot be changed.',
      'You receive two total full-play authorizations, not two extra replays. No permanent library access.',
      'Start your first play within 30 minutes after activating. Refreshing or restarting the browser session loses remaining limited access.',
      'A verified fan account is required. Only one Master redemption per verified account; each link can be used once. Browser/device checks also apply.'
    ]},
    dj:{title:'DJ SPECIAL — 3 SONGS, 1 PLAY EACH',items:[
      'Choose three different currently published, eligible songs. No swaps after activation.',
      'Each selected song has one full-play authorization. None stay in your library.',
      'Redeem the pass within its 10-minute link validity. Start each song within 30 minutes after activating; refreshing loses remaining limited access.',
      'A verified fan account is required. Only one DJ redemption per verified account; each link can be used once. Browser/device checks also apply.'
    ]},
    catalog:{title:'TRACKED FULL CATALOG — PERMANENT ACCESS',items:[
      'Adds all currently published songs you do not already own to your fan library.',
      'Music remains accessible in your library without a play limit until HDmiLuchi revokes the granted access.',
      'Future releases are not automatically included.',
      'A printed album card goes to the first eligible verified fan who activates it. Assigned links require the designated account. One album claim per account and browser. Each link works once.'
    ]}
  };
  function appendClaimRules(parent,kind){
    const panel=document.createElement('div');panel.style.cssText='border:1px solid #315273;border-radius:12px;padding:14px;margin:12px 0;background:#0c1625';
    const title=document.createElement('h3');title.textContent=claimRules[kind].title;title.style.cssText='font-size:17px;color:#8fcfff;margin:0 0 12px';
    const list=document.createElement('ul');list.style.cssText='padding-left:20px;line-height:1.5;margin:0';
    for(const rule of claimRules[kind].items){const li=document.createElement('li');li.textContent=rule;li.style.marginBottom='8px';list.append(li);}
    panel.append(title,list);parent.append(panel);return panel;
  }
  function requireClaimAcknowledgment(form,submit){
    const label=document.createElement('label');label.style.cssText='display:flex;gap:10px;align-items:flex-start;margin:16px 0;color:#dceeff';
    const check=document.createElement('input');check.type='checkbox';check.required=true;check.style.cssText='width:20px;height:20px;flex-shrink:0;margin-top:2px';
    label.append(check,document.createTextNode('I have read and understand these rules. I am ready to activate my claim.'));
    submit.disabled=true;check.addEventListener('change',()=>submit.disabled=!check.checked);
    form.append(label,submit);return check;
  }
  async function showVipChoice(user){
    claimVerified=Boolean(user?.id&&user?.email_confirmed_at);
    const key=[masterCode||'',vipCode||'',user?.id||'signed-out',claimVerified].join(':');
    if(claimViewKey===key){guardClaimRoute();return;}
    claimViewKey=key;
    const v=++vipChoiceVersion;previewSelector=null;vipChoose.replaceChildren();renderPreviewClaimButtons();
    vipChoose.hidden=!vipCode&&!masterCode;
    if(vipChoose.hidden)return;
    const master=!!masterCode;
    const msg=document.createElement('p');msg.setAttribute('role','status');vipChoose.append(msg);
    if(!user||!user.email_confirmed_at){
      vipChoose.hidden=true;
      guardClaimRoute();
      setMessage(user?'Verify your email before accessing claim previews.':'Sign in with your verified fan account to hear the previews and then choose your music.');
      return;
    }
    let kind=master?'master':'dj';
    if(master){
      const result=await client.rpc('vip_master_claim_kind',{pass_code:masterCode});
      if(v!==vipChoiceVersion)return;
      if(result.error){location.hash='releases';msg.textContent='Unable to check claim. Please try again.';claimViewKey=null;return;}
      if(!result.data){location.replace('/');return;}
      if(result.data==='catalog')kind='catalog';
    }
    location.hash='releases';
    msg.textContent=kind==='catalog'?'Preview the releases below, then activate the full catalog when ready.':'Listen to any previews below and select directly from the song cards. Your claim starts only when you activate it.';
    const rules=appendClaimRules(vipChoose,kind);
    const form=document.createElement('form');vipChoose.append(form);
    const submit=document.createElement('button');submit.type='submit';submit.className='button';submit.textContent=kind==='catalog'?'ACTIVATE FULL CATALOG':master?'ACTIVATE TWO PLAYS':'ACTIVATE THREE SINGLE PLAYS';
    const limit=kind==='catalog'?0:master?1:3;
    const selected=new Map();
    const summary=document.createElement('p');summary.setAttribute('aria-live','polite');
    summary.style.cssText='font-weight:700;line-height:1.5;color:#8fcfff;overflow-wrap:anywhere';
    if(limit)form.append(summary);
    const accepted=requireClaimAcknowledgment(form,submit);
    const paint=()=>{if(limit)summary.textContent='Selected '+selected.size+' of '+limit+(selected.size?' — '+[...selected.values()].join(' · '):' — choose from the song previews below');submit.disabled=!accepted.checked||selected.size!==limit||!!previewSelector?.busy;renderPreviewClaimButtons();};
    accepted.addEventListener('change',paint);
    if(limit){
      previewSelector={selected,limit,busy:false,toggle(id,title){
        if(selected.has(id)){selected.delete(id);msg.textContent='Selection updated. Listen to previews before activating.';}
        else if(selected.size>=limit){msg.textContent='Remove a selected song before choosing another.';vipChoose.scrollIntoView({block:'start',behavior:'smooth'});}
        else{selected.set(id,title);msg.textContent=selected.size===limit?'Selection ready. Review the rules and activate when ready.':'Selection updated. Choose '+(limit-selected.size)+' more.';}
        paint();
      }};
    }
    paint();
    form.onsubmit=async e=>{
      e.preventDefault();if(!accepted.checked||submit.disabled||selected.size!==limit)return;
      if(previewSelector)previewSelector.busy=true;
      submit.disabled=true;accepted.disabled=true;
      try{
        const {browser,device}=claimTokens();
        const result=await redeemTracked(master?'master':'dj',master?masterCode:vipCode,browser,device,[...selected.keys()]);
        if(result.error)throw Error(result.error.message);
        clearClaimLink();previewSelector=null;renderPreviewClaimButtons();rules.remove();form.remove();vipChoose.hidden=true;
        libraryUser=undefined;location.hash='library';await refreshLibrary(user);await vipRefresh(user);
      }catch(e){
        if(master&&e.message==='Link unavailable'){location.replace('/');return;}
        msg.textContent=e.message;accepted.disabled=false;if(previewSelector)previewSelector.busy=false;paint();
      }
    };
  }
  let vipVersion=0;
  async function vipRefresh(user){
    const version=++vipVersion;
    vipList.querySelectorAll('audio').forEach(a=>{a.pause();a.removeAttribute('src');a.load();});
    vipList.replaceChildren();
    vipPanel.hidden=!user;
    vipStatus.textContent='VIP access';
    if(!user)return;
    if(!sessionStorage.getItem('hdmiluchi-vip-browser'))return;
    try{
      const r=await client.rpc('vip_my_songs');
      if(version!==vipVersion)return;
      if(r.error)throw Error(r.error.message);
      if(!r.data.length){vipPanel.hidden=true;return;}
      const covers=await lookupArtwork(r.data);
      if(version!==vipVersion)return;
      for(const t of r.data.filter(t=>!t.used)){
        const item=document.createElement('div');
        vipList.append(item);
        const remainingStart=Number.isSafeInteger(Number(t.plays_remaining))?Number(t.plays_remaining):1;
        let remaining=remainingStart;
        const p=document.createElement('p');
        p.textContent=t.title+' — '+remaining+' full play'+(remaining===1?'':'s')+' remaining';
        item.append(p);
        appendArtwork(item,t,covers);
        const b=document.createElement('button');
        b.type='button';
        b.className='button';
        b.textContent='PLAY TRACK ('+remaining+' LEFT)';
        const a=document.createElement('audio');
        a.controls=false;
        a.hidden=true;
        a.preload='none';
        a.style.width='100%';
        const status=document.createElement('p');
        const updateLabel=()=>{
          p.textContent=t.title+' — '+remaining+' full play'+(remaining===1?'':'s')+' remaining';
          b.textContent='PLAY TRACK ('+remaining+' LEFT)';
        };
        b.onclick=async()=>{
          if(version!==vipVersion||remaining<=0)return;
          b.disabled=true;
          status.textContent='Preparing playback…';
          try{
            const browserToken=sessionStorage.getItem('hdmiluchi-vip-browser');if(!browserToken)throw Error('Claim session expired.');const r=await client.functions.invoke('vip-playback',{body:{song_id:t.song_id,browser_id:browserToken}});
            if(version!==vipVersion)return;
            if(r.error||!r.data?.url)throw Error('Playback unavailable');
            a.src=r.data.url;
            a.hidden=false;pause.hidden=false;
            const next=Number(r.data.plays_remaining);
            if(Number.isSafeInteger(next)&&next>=0)remaining=next;
            updateLabel();
            status.textContent=remaining===0?'Final play loaded. This access disappears after playback.':'Press play. You have '+remaining+' full play'+(remaining===1?'':'s')+' left after this one.';
            try{await a.play();}catch{status.textContent='Tap the audio player to start playback.';}
            if(remaining===0){
              b.hidden=true;
              a.addEventListener('ended',()=>item.remove(),{once:true});
            }
          }catch(e){
            if(version===vipVersion)status.textContent='Unable to start playback. Please try again.';
          }finally{
            if(version===vipVersion)b.disabled=remaining<=0||!!a.getAttribute('src');
          }
        };
        item.append(b,pause,a,status);
      }
    }catch(e){if(version===vipVersion)vipStatus.textContent='VIP status unavailable: '+e.message;}
  }
  const showSession = (user) => {
    if (recovering) { forms.hidden=true; sessionPanel.hidden=true; resetForm.hidden=false; resetForm.style.display=''; return; }
    resetForm.hidden=true; resetForm.style.display='none';
    refreshLibrary(user);
    setTimeout(()=>{vipRefresh(user);showVipChoice(user);},0);
    const signedIn = Boolean(user);
    forms.hidden = signedIn;
    sessionPanel.hidden = !signedIn;
    signedInEmail.textContent = signedIn ? user.email : '';
    if (signedIn) setMessage(hasClaim()?'Signed in. Opening your claim previews…':'You are signed in. Visit My Music to access your library.');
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
      setTimeout(()=>{vipRefresh(null);showVipChoice(null);},0);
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