// Cloudflare Pages: capture connection metadata only on a successful claim.
const project = "https://byhnvakshgotemwbdwwj.supabase.co";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={"Content-Type":"application/json","Cache-Control":"no-store","X-HDM-Claim-Route":"1"};
const respond=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export async function onRequest({request}){
 if(request.method!=="POST")return respond({error:"POST required"},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return respond({error:"Invalid origin"},403);
 const authorization=request.headers.get("Authorization"), apikey=request.headers.get("apikey");
 if(!authorization?.startsWith("Bearer ")||!apikey)return respond({error:"Sign in required"},401);
 try{
  const raw=await request.text();
  if(raw.length>4096)return respond({error:"Invalid request"},400);
  const b=JSON.parse(raw);
  if(!["master","dj"].includes(b.claim_mode)||![b.pass_code,b.session_code,b.device_code].every(x=>typeof x==="string"&&uuid.test(x))||!Array.isArray(b.selected_songs)||!b.selected_songs.every(x=>typeof x==="string"&&uuid.test(x))||(b.claim_mode==="dj"?b.selected_songs.length!==3:b.selected_songs.length>1))return respond({error:"Invalid claim"},400);
  const cf=request.cf||{};
  const network_data={ip:request.headers.get("CF-Connecting-IP")||null,city:cf.city||null,region:cf.region||null,country:cf.country||null};
  const result=await fetch(project+"/rest/v1/rpc/vip_redeem_tracked",{method:"POST",headers:{"Content-Type":"application/json",Authorization:authorization,apikey},body:JSON.stringify({pass_code:b.pass_code,session_code:b.session_code,device_code:b.device_code,selected_songs:b.selected_songs,claim_mode:b.claim_mode,network_data})});
  const payload=await result.json();
  if(!result.ok)return respond({error:typeof payload?.message==="string"?payload.message:"Claim unavailable"},result.status);
  return respond({data:payload});
 }catch{return respond({error:"Claim service temporarily unavailable"},503);}
}
