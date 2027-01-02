const IMAGE='systems/crichtonis/assets/ui/comet-pause.webp';
export function decorateCometPause(app,element){
 const root=element?.querySelector?element:app?.element;
 if(!root?.querySelector||root.querySelector('.comet-pause-art'))return;
 const native=root.querySelector('img');
 if(!native)return;
 const art=document.createElement('span');art.className='comet-pause-art';art.setAttribute('aria-hidden','true');
 const frame=document.createElement('img');frame.src=IMAGE;frame.alt='';frame.className='comet-pause-frame';
 const comet=document.createElement('img');comet.src=IMAGE;comet.alt='';comet.className='comet-pause-rotor';
 // Keep native localized pause caption and pause visibility. Restore original on image failure.
 const fallback=()=>{if(art.isConnected)art.replaceWith(native);};
 frame.addEventListener('error',fallback,{once:true});comet.addEventListener('error',fallback,{once:true});
 art.append(frame,comet);native.replaceWith(art);
}
export function registerCometPauseArt(){Hooks.on('renderGamePause',decorateCometPause);}
