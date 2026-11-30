const json=(data,status=200)=>Response.json(data,{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function onRequest({request,env}) {
 if(!env.DB)return json({error:"قاعدة DB غير مربوطة."},500);
 const url=new URL(request.url);
 if(request.method==="GET"){
  const episodeId=Number(url.searchParams.get("id"));
  try{
   if(Number.isInteger(episodeId)&&episodeId>0){
    const item=await env.DB.prepare("SELECT id, anime_id, season_number, episode_number, title, synopsis, video_url, created_at FROM episodes WHERE id=?").bind(episodeId).first();
    return item?json({item}):json({error:"الحلقة غير موجودة."},404);
   }
   if(url.searchParams.get("summary")==="1"){
    const total=await env.DB.prepare("SELECT COUNT(*) AS total FROM episodes").first();
    return json({count:Number(total?.total||0)});
   }
   if(!Number.isInteger(animeId)||animeId<1)return json({error:"anime_id غير صحيح."},400);
   const {results=[]}=await env.DB.prepare("SELECT id, anime_id, season_number, episode_number, title, synopsis, video_url, created_at FROM episodes WHERE anime_id=? ORDER BY season_number, episode_number").bind(animeId).all();
   return json({items:results});
  }catch(e){return json({error:"تعذر تحميل الحلقات.",detail:e.message},500)}
 }
 if(!["POST","PUT","DELETE"].includes(request.method))return json({error:"طريقة غير مدعومة."},405);
 if(!env.ADMIN_API_KEY)return json({error:"ADMIN_API_KEY غير مضبوط."},503);
 if(request.headers.get("X-Admin-Key")!==env.ADMIN_API_KEY)return json({error:"مفتاح الإدارة غير صحيح."},401);
 try{
  if(request.method==="DELETE"){
   const id=Number(url.searchParams.get("id"));if(!Number.isInteger(id)||id<1)return json({error:"رقم الحلقة غير صحيح."},400);
   await env.DB.prepare("DELETE FROM episodes WHERE id=?").bind(id).run();return json({success:true});
  }
  const b=await request.json(),source_type=["auto","embed","file","hls"].includes(String(b.source_type||"auto"))?String(b.source_type||"auto"):"auto",anime_id=Number(b.anime_id),season_number=Number(b.season_number||1),episode_number=Number(b.episode_number),title=String(b.title||"").trim(),video_url=String(b.video_url||"").trim(),synopsis=String(b.synopsis||"").trim();
  if(!Number.isInteger(anime_id)||anime_id<1||!Number.isInteger(season_number)||season_number<1||!Number.isInteger(episode_number)||episode_number<1||!title||!video_url)return json({error:"تحقق من الأنمي والموسم ورقم الحلقة والعنوان ورابط الفيديو."},400);
  if(!/^https?:\/\//i.test(video_url))return json({error:"رابط الفيديو يجب أن يبدأ بـ https:// أو http://"},400);
  if(request.method==="POST"){
   const r=await env.DB.prepare("INSERT INTO episodes (anime_id,season_number,episode_number,title,synopsis,video_url) VALUES (?,?,?,?,?,?)").bind(anime_id,season_number,episode_number,title,synopsis,video_url).run();return json({success:true,id:r.meta?.last_row_id,source_type},201);
  }
  const id=Number(url.searchParams.get("id"));if(!Number.isInteger(id)||id<1)return json({error:"رقم الحلقة غير صحيح."},400);
  await env.DB.prepare("UPDATE episodes SET anime_id=?,season_number=?,episode_number=?,title=?,synopsis=?,video_url=? WHERE id=?").bind(anime_id,season_number,episode_number,title,synopsis,video_url,id).run();return json({success:true,source_type});
 }catch(e){return json({error:"تعذر تنفيذ العملية.",detail:e.message},500)}
}