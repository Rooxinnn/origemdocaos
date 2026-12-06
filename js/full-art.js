(function(){'use strict';
const bucket='odc-full-art', api=()=>window.CRISAuth?.client;
const valid=p=>typeof p==='string'&&/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i.test(p);
const revisions=new Map(), pending=new Map();
const enabled=()=>window.ODC_FULL_ART_ENABLED!==false;
function isCurrent(field,token){return revisions.get(field)===token;}
function ensureFields(){for(const id of ['foto','cr_foto']){const base=document.getElementById(id);if(base&&!document.getElementById(id+'_original')){const el=document.createElement('input');el.type='hidden';el.id=id+'_original';base.after(el);}}}
ensureFields();
function begin(field){const token=(revisions.get(field)||0)+1;revisions.set(field,token);return token;}
function acceptable(file){return file && file.size<=20*1024*1024 && /^image\/(png|jpeg|webp)$/.test(file.type);}
// Inspect dimensions before handing untrusted files to an image decoder.
async function preflight(file){
 if(!acceptable(file))throw Error('Use PNG, JPEG ou WebP de até 20 MB');
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);let w=0,h=0;
 const ascii=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
 if(b.length>=24&&v.getUint32(0)===0x89504e47&&ascii(12,4)==='IHDR'){w=v.getUint32(16);h=v.getUint32(20);}
 else if(b.length>=12&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
  for(let i=12;i+8<=b.length;){const n=v.getUint32(i+4,true),j=i+8,t=ascii(i,4);if(j+n>b.length)break;
   if(t==='VP8X'&&n>=10){if(b[j]&2)throw Error('Imagem animada não suportada');w=1+b[j+4]+256*b[j+5]+65536*b[j+6];h=1+b[j+7]+256*b[j+8]+65536*b[j+9];break;}
   if(t==='VP8L'&&n>=5&&b[j]===47){const x=v.getUint32(j+1,true);w=1+(x&16383);h=1+((x>>>14)&16383);break;}
   if(t==='VP8 '&&n>=10&&b[j+3]===157&&b[j+4]===1&&b[j+5]===42){w=v.getUint16(j+6,true)&16383;h=v.getUint16(j+8,true)&16383;break;}i=j+n+(n%2);}
 }else if(b[0]===255&&b[1]===216){for(let i=2;i+4<=b.length;){if(b[i++]!==255)break;while(b[i]===255)i++;const m=b[i++];if(m===218||m===217||i+2>b.length)break;const n=v.getUint16(i);if(n<2||i+n>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&n>=8){h=v.getUint16(i+3);w=v.getUint16(i+5);break;}i+=n;}}
 if(!w||!h||w>8192||h>8192||w*h>16000000)throw Error('Imagem inválida ou acima de 16 megapixels');
}
async function upload(file,current=()=>true){
 if(!enabled()||!current())return "";
 await preflight(file);
 const c=api();if(!c)throw Error('Conexão indisponível');const {data,error}=await c.auth.getUser();if(error||!data?.user)throw Error('Entre na sua conta');
 const url=URL.createObjectURL(file);let blob,canvas;try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth*img.naturalHeight>16000000)throw Error('Imagem acima de 16 megapixels');
 let size=Math.min(1600,Math.max(img.naturalWidth,img.naturalHeight));canvas=document.createElement('canvas');
 while(size>0){const scale=size/Math.max(img.naturalWidth,img.naturalHeight);canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.9,.8,.65,.5]){blob=await new Promise(r=>canvas.toBlob(r,'image/webp',q));if(blob?.type==='image/webp'&&blob.size<=524288)break;}if(blob?.type==='image/webp'&&blob.size<=524288)break;if(size<=256)break;size=Math.max(256,Math.floor(size*.75));}
 if(!blob||blob.type!=='image/webp'||blob.size>524288)throw Error('Não foi possível comprimir a imagem');}finally{URL.revokeObjectURL(url);if(canvas){canvas.width=canvas.height=1;}}
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));const hex=Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');const key=hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20,32);const path=data.user.id+'/'+key+'.webp';if(!current()||!enabled())return "";const res=await c.storage.from(bucket).upload(path,blob,{contentType:'image/webp',upsert:false});if(res.error){if(String(res.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(res.error.message||''))throw res.error;}return path;
}
async function commit(file,field,still,apply,token){const current=()=>still()&&revisions.get(field)===token;const el=document.getElementById(field);if(!el||!current())return;el.value='';apply();if(!enabled())return;pending.set(field,token);try{const path=await upload(file,current);if(!current()||!path)return;el.value=path;el.dispatchEvent(new Event('input',{bubbles:true}));}catch(e){if(current())alert('Retrato mantido. Imagem completa indisponível: '+(e.message||e));}finally{if(pending.get(field)===token)pending.delete(field);}}
async function grant(path){if(!valid(path))return '';try{const r=await api().rpc('odc_art_copy_grant',{p_path:path});return r.error?'':path;}catch{return '';}}
async function get(path,fallback){if(valid(path)){try{const r=await api().storage.from(bucket).download(path);if(!r.error&&r.data)return {blob:r.data,recorte:false};}catch{}}if(!fallback)throw Error('Sem imagem disponível');const r=await fetch(fallback);if(!r.ok)throw Error('Imagem indisponível');return {blob:await r.blob(),recorte:true};}
function attach(host,path,fallback,name){if(!host||!enabled())return;host.querySelector(':scope > .odc-art-tools')?.remove();if(!valid(path)&&!fallback)return;const wrap=document.createElement('div');wrap.className='odc-art-tools';for(const [symbol,label,download] of [['⛶','Visualizar imagem',false],['↓','Baixar imagem',true]]){const b=document.createElement('button');b.type='button';b.textContent=symbol;b.title=b.ariaLabel=label+(valid(path)?' completa':' disponível (recorte antigo)');b.onclick=async e=>{e.stopPropagation();b.disabled=true;try{const {blob,recorte}=await get(path,fallback),url=URL.createObjectURL(blob);if(recorte&&valid(path))alert("Imagem completa indisponível; usando o retrato recortado.");if(download){const a=document.createElement('a');a.href=url;a.download=(String(name||'imagem').replace(/[^\p{L}\p{N} _-]/gu,'_')||'imagem')+'.'+({'image/webp':'webp','image/png':'png','image/jpeg':'jpg','image/gif':'gif'}[blob.type]||'img');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}else{const d=document.createElement('dialog');d.className='odc-art-view';const close=document.createElement('button');close.textContent='Fechar';close.onclick=()=>d.close();const img=document.createElement('img');img.src=url;d.append(close,img);document.body.append(d);d.addEventListener('close',()=>{URL.revokeObjectURL(url);d.remove();},{once:true});d.showModal();}}catch(e){alert('Imagem indisponível: '+(e.message||e));}finally{b.disabled=false;}};wrap.append(b);}host.classList.add("odc-art-host");host.append(wrap);}
window.ODCFullArt={upload,commit,attach,begin,acceptable,preflight,grant,isCurrent,enabled,busy:field=>pending.has(field)};})();
