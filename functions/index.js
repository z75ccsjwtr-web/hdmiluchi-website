// Check only the opaque token. Never forward fan identity or cookies.
export async function onRequest({request,next}){
  const url=new URL(request.url);
  const token=url.searchParams.get('master');
  if(!token||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(token))return next();
  try{
    const res=await fetch('https://byhnvakshgotemwbdwwj.supabase.co/rest/v1/rpc/album_card_spent',{
      method:'POST',headers:{'Content-Type':'application/json',apikey:'sb_publishable_q07zAwXaoNqH7LUFOsN5gA_jG3e28uw'},
      body:JSON.stringify({pass_code:token}),signal:AbortSignal.timeout(3500)
    });
    if(res.ok&&await res.json()===true)return new Response(null,{status:302,headers:{Location:url.origin+'/','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
  }catch{} // The client checks again; redemption is always enforced in Postgres.
  const original=await next();
  const response=new Response(original.body,original);
  response.headers.set('Cache-Control','private, no-store');
  response.headers.set('Referrer-Policy','no-referrer');
  return response;
}