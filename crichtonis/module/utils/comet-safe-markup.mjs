// Use at HTML text/attribute boundaries. Never interpolate raw CSS or user HTML.
export const escapeMarkup=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function safeMediaPath(value){
 const path=String(value??'').trim();
 if(!path||path.length>4096||/[\u0000-\u001f\u007f\\]/.test(path)||path.startsWith('//'))return '';
 if(/^[a-z][a-z0-9+.-]*:/i.test(path)&&!/^https?:\/\//i.test(path))return '';
 // Accept Foundry Data-relative and HTTP(S) image URLs, not arbitrary code schemes.
 try{const url=new URL(path,'https://foundry.invalid/');if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return '';}catch{return '';}
 return path;
}
export function appearanceBackgroundStyle(value){
 const path=safeMediaPath(value);if(!path)return '';
 const escaped=path.replace(/["'()<>;{}]/g,c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0'));
 return "--cric-sheet-bg-image: url('"+escaped+"')";
}
export const selectedBlockerIds=select=>Array.from(select?.selectedOptions??[],o=>String(o.value??'')).filter(Boolean);
