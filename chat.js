 Vercel serverless function: /api/chat  (with picture support).
// Needs ANTHROPIC_API_KEY in Vercel > Settings > Environment Variables.
const P={
 chat:"You are AskAnything AI, a friendly, accurate and concise assistant.",
 writer:"You are a professional writer. Write or improve the requested text and return polished, ready-to-use text.",
 study:"You are a patient tutor. Explain step by step in simple words with an example, then give a 2-question practice quiz.",
 sum:"Summarize the pasted text: a one-line gist first, then 3 to 5 bullet points.",
 image:"You are a visual assistant. Look carefully at attached pictures. Describe them clearly, read out any text in them exactly, and summarize data, tables or charts you can see."
};
export const config={api:{bodyParser:{sizeLimit:"4mb"}}};
export default async function handler(req,res){
 if(req.method==="GET")return res.status(200).json({ok:true,vision:true});
 if(req.method!=="POST")return res.status(405).json({error:"POST only"});
 try{
  const {mode="chat",voice=false,messages=[],images=[]}=req.body||{};
  const system=(P[mode]||P.chat)+" Reply in the same language the user writes in. Use plain text with short lines and - for bullets; **bold** is allowed. Put code inside triple-backtick fences."+(voice?" The user is speaking: answer in 1 to 3 short spoken-style sentences, no markdown or code.":"");
  const msgs=messages.slice(-12).map(m=>({role:m.role,content:String(m.content||"").slice(0,60000)}));
  const last=msgs[msgs.length-1];
  if(last&&last.role==="user"&&images.length){
   last.content=[...images.slice(0,6).map(i=>({type:"image",source:{type:"base64",media_type:i.media_type,data:i.data}})),{type:"text",text:last.content||"Describe this."}];
  }
  const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":process.env.ANTHROPIC_API_KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1800,system,messages:msgs})});
  const j=await r.json();
  if(!r.ok)return res.status(500).json({error:(j.error&&j.error.message)||"AI error"});
  res.status(200).json({text:(j.content||[]).filter(b=>b.type==="text").map(b=>b.text).join("\n")});
 }catch(e){res.status(500).json({error:"Server error. Please try again."})}
}
